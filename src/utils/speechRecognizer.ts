/* ==========================================================================
   浏览器原生中文语音识别封装（Web Speech API SpeechRecognition）
   - 支持真麦克风实时语音转文字（适老化核心交互）
   - 自动检测不支持或权限受限环境，通过 onUnsupported 回调平滑切到模拟原声快捷条，绝不报错
   ========================================================================== */

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
  length: number;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

type WindowWithSpeech = Window & {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
};

export interface ListenCallbacks {
  onTranscript: (text: string, isFinal: boolean) => void;
  onEnd: () => void;
  onFallbackNeeded: (reason: string) => void;
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as WindowWithSpeech;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function startChineseVoiceListen(callbacks: ListenCallbacks): { stop: () => void } | null {
  if (typeof window === 'undefined') {
    callbacks.onFallbackNeeded('unavailable');
    return null;
  }
  const w = window as WindowWithSpeech;
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Ctor) {
    callbacks.onFallbackNeeded('unsupported');
    return null;
  }

  try {
    const rec = new Ctor();
    rec.lang = 'zh-CN';
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    let hasError = false;

    rec.onresult = (event) => {
      let combined = '';
      let isFinal = false;
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        if (res && res[0]) {
          combined += res[0].transcript;
          if (res.isFinal) isFinal = true;
        }
      }
      if (combined.trim()) {
        callbacks.onTranscript(combined.trim(), isFinal);
      }
    };

    rec.onerror = (event) => {
      hasError = true;
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed' || event.error === 'audio-capture') {
        callbacks.onFallbackNeeded(event.error);
      }
      callbacks.onEnd();
    };

    rec.onend = () => {
      if (!hasError) callbacks.onEnd();
    };

    rec.start();
    return {
      stop: () => {
        try {
          rec.stop();
        } catch {
          /* ignore */
        }
      },
    };
  } catch {
    callbacks.onFallbackNeeded('init-failed');
    return null;
  }
}
