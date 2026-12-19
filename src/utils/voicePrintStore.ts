import { useSyncExternalStore } from 'react';

/* ==========================================================================
   纯前端声线录入与 Web Audio 拟声滤镜存储引擎（零后端、音频绝不离开本机内存）
   支持：
   1. 麦克风实时录制声线（MediaRecorder）或本地导入音频文件
   2. Web Audio API 实时叠加「微信急促求救滤镜」「境外改号听筒滤镜」「原声直出」
   3. 注入案 01 微信语音条与案 02 假冒来电，亲耳体验“声音像≠本人”
   ========================================================================== */

export type VoiceFxPreset = 'wechat_panic' | 'phone_spoof' | 'raw';

export interface CustomVoiceSample {
  /** Object URL（内存 Blob） */
  url: string;
  /** 录制或导入的时长（秒，四舍五入至少 1 秒） */
  durationSec: number;
  /** 来源说明，如「麦克风实录」或文件名 */
  sourceLabel: string;
  /** 拟声滤镜模式 */
  fx: VoiceFxPreset;
  /** 创建时间戳 */
  createdAt: number;
}

type Listener = () => void;

class VoicePrintStore {
  private sample: CustomVoiceSample | null = null;
  private listeners = new Set<Listener>();
  private activeAudio: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  /** 当前试听建立的 Web Audio 节点图，停止/结束时必须断开，否则反复试听会持续累积节点 */
  private activeNodes: AudioNode[] = [];

  private disconnectNodes() {
    for (const node of this.activeNodes) {
      try {
        node.disconnect();
      } catch {
        /* 已断开则忽略 */
      }
    }
    this.activeNodes = [];
  }

  getSnapshot = (): CustomVoiceSample | null => this.sample;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private emit() {
    this.listeners.forEach((fn) => fn());
  }

  setSample(next: CustomVoiceSample | null) {
    if (this.sample && this.sample.url !== next?.url) {
      try {
        URL.revokeObjectURL(this.sample.url);
      } catch {
        /* ignore */
      }
    }
    this.sample = next;
    this.emit();
  }

  updateFx(fx: VoiceFxPreset) {
    if (!this.sample) return;
    this.sample = { ...this.sample, fx };
    this.emit();
  }

  clear() {
    this.stopPlayback();
    this.setSample(null);
  }

  stopPlayback() {
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch {
        /* ignore */
      }
      this.activeAudio = null;
    }
    this.disconnectNodes();
  }

  /**
   * 播放当前录入的声线，并通过 Web Audio API 实时施加拟声通信滤镜
   */
  playSample(overrideFx?: VoiceFxPreset, onEnd?: () => void): boolean {
    if (!this.sample) return false;
    this.stopPlayback();

    const fx = overrideFx ?? this.sample.fx;
    const audio = new Audio(this.sample.url);
    audio.preload = 'auto';

    // 微信求救模式略微加快 6% 模拟急促喘息感（保留音高或微升，听感极其逼真）
    if (fx === 'wechat_panic') {
      audio.playbackRate = 1.06;
    } else if (fx === 'phone_spoof') {
      audio.playbackRate = 1.02;
    } else {
      audio.playbackRate = 1.0;
    }

    try {
      const Ctor =
        window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctor && fx !== 'raw') {
        if (!this.audioCtx) this.audioCtx = new Ctor();
        if (this.audioCtx.state === 'suspended') {
          void this.audioCtx.resume().catch(() => undefined);
        }
        const ctx = this.audioCtx;
        const source = ctx.createMediaElementSource(audio);
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = fx === 'phone_spoof' ? 340 : 170;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = fx === 'phone_spoof' ? 3100 : 4400;

        const gain = ctx.createGain();
        gain.gain.value = fx === 'phone_spoof' ? 1.35 : 1.18;

        source.connect(hp);
        hp.connect(lp);
        lp.connect(gain);
        gain.connect(ctx.destination);
        this.activeNodes = [source, hp, lp, gain];
      }
    } catch {
      /* 若浏览器限制 MediaElementSource，自动退回原生 HTMLAudioElement 直接播放 */
    }

    this.activeAudio = audio;
    const finish = () => {
      if (this.activeAudio === audio) this.activeAudio = null;
      // 播放自然结束也要断开节点图：MediaElementSource 持有对 audio 元素的引用，
      // 只要还连着 destination 就不会被 GC，反复试听会让节点与已播完的 audio 持续累积。
      this.disconnectNodes();
      onEnd?.();
    };
    audio.onended = finish;
    audio.onerror = finish;
    void audio.play().catch(finish);
    return true;
  }
}

export const voicePrintStore = new VoicePrintStore();

export function useVoicePrint(): CustomVoiceSample | null {
  return useSyncExternalStore(voicePrintStore.subscribe, voicePrintStore.getSnapshot, voicePrintStore.getSnapshot);
}

/** 测量 Blob 音频真实秒数 */
export function measureAudioBlobDuration(blob: Blob, fallbackSec = 6): Promise<number> {
  return new Promise((resolve) => {
    const tempUrl = URL.createObjectURL(blob);
    const audio = new Audio();
    let settled = false;
    const done = (sec: number) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(tempUrl);
      resolve(Math.max(1, Math.min(60, Math.round(sec || fallbackSec))));
    };
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        done(audio.duration);
      } else {
        done(fallbackSec);
      }
    };
    audio.onerror = () => done(fallbackSec);
    window.setTimeout(() => done(fallbackSec), 1800);
    audio.src = tempUrl;
  });
}
