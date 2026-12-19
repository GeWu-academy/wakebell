import { normalizeSpeechKey, VOICE_BY_ID, VOICE_BY_TEXT } from '../data/voiceManifest';
import { voicePrintStore } from './voicePrintStore';

/* ==========================================================================
   高拟真中文语音播报引擎
   1. 优先命中本地预合成的神经网络多角色真人语音（青年男声孙子 / 电话滤波男声假警官 / 温润女声讲解员）
   2. 动态自定义文本回退至 Web Speech API，并拉黑 macOS Eloquence 机械搞怪音色
   ========================================================================== */

export type VoiceRole =
  | 'grandson'
  | 'cop'
  | 'narrator'
  | 'shill_lin'
  | 'shill_zhang'
  | 'shill_li'
  | 'shill_wang'
  | 'shill_chen';

export interface SpeakOptions {
  rate?: number;
  pitch?: number;
  /** 指定预置高拟真语音 ID */
  clipId?: string;
  /** 指定角色固定神经声线（确保多轮动态对话前后声音 100% 一致） */
  role?: VoiceRole;
  /** 若实时神经语音不可用，是否允许降级到浏览器系统 TTS（默认 true；角色对线可设 false 避免前后变声） */
  allowWebSpeechFallback?: boolean;
  /** 即使全局语音关闭也强行朗读（用于用户主动点击的「朗读 / 语音条」按钮） */
  force?: boolean;
  onEnd?: () => void;
}

const ROBOTIC_VOICE_BLACKLIST =
  /Eddy|Flo|Reed|Rocko|Sandy|Shelley|Grandma|Grandpa|Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Organ|Trinoids|Whisper|Zarvox|Jester|Superstar|Wobble/i;

class SpeechHelper {
  private enabled = true;
  private voice: SpeechSynthesisVoice | null = null;
  private supported: boolean;
  private voiceBound = false;
  private currentAudio: HTMLAudioElement | null = null;
  private currentOnEnd: (() => void) | null = null;
  private queueId = 0;
  private ttsCache = new Map<string, string>();

  constructor() {
    this.supported =
      typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
    if (this.supported) {
      this.pickVoice();
      if (!this.voiceBound) {
        window.speechSynthesis.addEventListener('voiceschanged', this.handleVoicesChanged);
        this.voiceBound = true;
      }
    }
  }

  private handleVoicesChanged = () => {
    this.pickVoice();
  };

  private pickVoice() {
    try {
      const voices = window.speechSynthesis.getVoices();
      if (!voices || voices.length === 0) return;
      const cleanZh = voices.filter(
        (v) => /^zh/i.test(v.lang) && !ROBOTIC_VOICE_BLACKLIST.test(v.name),
      );
      const zh =
        cleanZh.find((v) => /zh[-_]CN/i.test(v.lang) && /(Natural|Online|Neural|Google|Premium|Enhanced|Xiaoxiao|Yunxi)/i.test(v.name)) ??
        cleanZh.find((v) => /zh[-_]CN/i.test(v.lang) && /(Tingting|Ting-Ting|Yaoyao|Huihui)/i.test(v.name)) ??
        cleanZh.find((v) => /zh[-_]CN/i.test(v.lang)) ??
        cleanZh[0] ??
        null;
      this.voice = zh;
    } catch {
      this.voice = null;
    }
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) this.stop();
  }

  get isEnabled() {
    return this.enabled;
  }

  get isSupported() {
    return true;
  }

  /**
   * 顺序连续播报多条语音（播完第 1 条无缝自动播第 2 条，适合多条微信语音条/群聊托儿连发）
   */
  speakQueue(
    items: { text: string; options?: SpeakOptions; onStart?: () => void; onDone?: () => void }[],
    onAllEnd?: () => void,
  ) {
    if (items.length === 0) {
      onAllEnd?.();
      return;
    }
    this.stop();
    const token = ++this.queueId;

    const runIndex = (idx: number) => {
      if (token !== this.queueId) return;
      if (idx >= items.length) {
        onAllEnd?.();
        return;
      }
      const current = items[idx];
      if (!this.enabled && !current.options?.force) {
        onAllEnd?.();
        return;
      }
      current.onStart?.();
      this.speakInternal(current.text, {
        ...current.options,
        onEnd: () => {
          current.onDone?.();
          if (token === this.queueId) {
            window.setTimeout(() => runIndex(idx + 1), 220);
          }
        },
      });
    };

    runIndex(0);
  }

  /**
   * 播放高拟真语音：优先走本地神经网络真人 MP3，未命中时优雅回退至过滤后的浏览器 TTS
   */
  speak(text: string, options: SpeakOptions = {}) {
    if (!this.enabled && !options.force) return;
    this.stop();
    this.speakInternal(text, options);
  }

  private playAudioUrl(
    url: string,
    onEnd?: () => void,
    onFallback?: () => void,
  ) {
    const audio = new Audio(url);
    audio.preload = 'auto';
    this.currentAudio = audio;

    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      if (this.currentAudio === audio) this.currentAudio = null;
      onEnd?.();
    };

    audio.onended = done;
    audio.onerror = () => {
      if (finished) return;
      finished = true;
      if (this.currentAudio === audio) this.currentAudio = null;
      if (onFallback) onFallback();
      else onEnd?.();
    };

    void audio.play().catch(() => {
      if (finished) return;
      finished = true;
      if (this.currentAudio === audio) this.currentAudio = null;
      // 浏览器自动播放策略（NotAllowedError）也会让 play() 返回的 Promise reject，
      // 但此时不会触发 onerror。必须和 onerror 一样降级到 Web Speech，否则整句被静默跳过。
      if (onFallback) onFallback();
      else onEnd?.();
    });
  }

  private speakInternal(text: string, options: SpeakOptions = {}) {
    const content = text.trim();
    if (!content && !options.clipId) {
      options.onEnd?.();
      return;
    }

    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      if (this.currentOnEnd === done) this.currentOnEnd = null;
      options.onEnd?.();
    };
    this.currentOnEnd = done;

    const relPath =
      (options.clipId ? VOICE_BY_ID[options.clipId] : undefined) ??
      VOICE_BY_TEXT[normalizeSpeechKey(content)];

    const fallbackToWebSpeech = () => {
      if (options.allowWebSpeechFallback === false) {
        done();
        return;
      }
      this.speakWithWebSpeech(content, { ...options, onEnd: done });
    };

    if (relPath && typeof window !== 'undefined') {
      const base = import.meta.env.BASE_URL || './';
      const normalizedBase = base.endsWith('/') ? base : `${base}/`;
      this.playAudioUrl(`${normalizedBase}${relPath}`, done, fallbackToWebSpeech);
      return;
    }

    // 实时同角色神经语音合成（确保动态大模型生成的每一句都与开场语音保持完全一致的真人声线）
    if (import.meta.env.DEV && options.role && typeof window !== 'undefined') {
      const cacheKey = `${options.role}::${content}`;
      const cached = this.ttsCache.get(cacheKey);
      if (cached) {
        this.playAudioUrl(cached, done, fallbackToWebSpeech);
        return;
      }

      const token = this.queueId;
      const endpoint = `/api/tts?role=${encodeURIComponent(options.role)}&text=${encodeURIComponent(content)}`;
      void fetch(endpoint)
        .then(async (res) => {
          if (!res.ok) throw new Error('tts http error');
          const blob = await res.blob();
          const blobUrl = URL.createObjectURL(blob);
          this.ttsCache.set(cacheKey, blobUrl);
          if (token !== this.queueId) return;
          this.playAudioUrl(blobUrl, done, fallbackToWebSpeech);
        })
        .catch(() => {
          if (token !== this.queueId) return;
          fallbackToWebSpeech();
        });
      return;
    }

    fallbackToWebSpeech();
  }

  private speakWithWebSpeech(content: string, options: SpeakOptions) {
    if (!this.supported || !content) {
      options.onEnd?.();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(content);
      utterance.lang = 'zh-CN';
      utterance.rate = options.rate ?? 0.92;
      utterance.pitch = options.pitch ?? 1;
      utterance.volume = 1;
      if (!this.voice) this.pickVoice();
      if (this.voice) utterance.voice = this.voice;
      utterance.onend = () => options.onEnd?.();
      utterance.onerror = () => options.onEnd?.();
      window.speechSynthesis.speak(utterance);
    } catch {
      options.onEnd?.();
    }
  }

  /** 立即打断当前播报（含队列、MP3、自定义声线与系统 TTS） */
  stop() {
    this.queueId += 1;
    const finish = this.currentOnEnd;
    this.currentOnEnd = null;
    voicePrintStore.stopPlayback();
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch {
        /* ignore */
      }
      this.currentAudio = null;
    }
    if (!this.supported) {
      finish?.();
      return;
    }
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }
    finish?.();
  }
}

export const speechHelper = new SpeechHelper();

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => speechHelper.stop());
}
