/* ==========================================================================
   零素材音效引擎 · Web Audio API 实时合成
   严禁外链 MP3；所有声音由振荡器 + 指数包络即时生成，柔和、不刺耳。
   包含完整的生命周期清理，避免定时器与音频节点泄漏。
   ========================================================================== */

type WindowWithWebkitAudio = Window & { webkitAudioContext?: typeof AudioContext };

class SoundEngine {
  private ctx: AudioContext | null = null;
  private ringTimer: number | null = null;
  private ringGain: GainNode | null = null;
  private disposed = false;

  /** 惰性初始化单实例 AudioContext，并处理自动播放策略 */
  private ensure(): AudioContext | null {
    if (this.disposed) return null;
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext ?? (window as WindowWithWebkitAudio).webkitAudioContext;
        if (!Ctor) return null;
        this.ctx = new Ctor();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  /** 单个音符：起音 12ms、指数衰减，绝无爆音 */
  private tone(options: {
    freq: number;
    delay?: number;
    duration: number;
    gain?: number;
    type?: OscillatorType;
    endFreq?: number;
    destination?: AudioNode;
    onEnd?: () => void;
  }): OscillatorNode | null {
    const ctx = this.ensure();
    if (!ctx) return null;
    const { freq, delay = 0, duration, gain = 0.12, type = 'sine', endFreq, destination } = options;
    try {
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), t0);
      if (endFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
      }
      amp.gain.setValueAtTime(0.0001, t0);
      amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.012);
      amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(amp);
      amp.connect(destination ?? ctx.destination);
      osc.start(t0);
      osc.stop(t0 + duration + 0.03);
      osc.onended = () => {
        try {
          osc.disconnect();
          amp.disconnect();
        } catch {
          /* 已断开则忽略 */
        }
        options.onEnd?.();
      };
      return osc;
    } catch {
      return null;
    }
  }

  /** 微信消息提示：清脆双音 880 → 1320Hz，0.18s */
  playWeChatDing() {
    this.tone({ freq: 880, duration: 0.09, gain: 0.12, type: 'sine' });
    this.tone({ freq: 1320, delay: 0.075, duration: 0.1, gain: 0.1, type: 'sine' });
  }

  /** 微信轻微「嗒」声，用于气泡出现 */
  playSoftTap() {
    this.tone({ freq: 620, duration: 0.05, gain: 0.05, type: 'triangle', endFreq: 520 });
  }

  /** 一键揭开面具的连续盖章声 */
  playPuppetStamp(offset = 0) {
    this.tone({
      freq: 260,
      delay: offset,
      duration: 0.13,
      gain: 0.16,
      type: 'triangle',
      endFreq: 90,
    });
  }

  /** 印章砸落：三角波 140Hz 在 0.14s 内急降 42Hz，厚重落纸感 */
  playStampThud() {
    this.tone({ freq: 140, duration: 0.14, gain: 0.28, type: 'triangle', endFreq: 42 });
    this.tone({ freq: 340, delay: 0.005, duration: 0.05, gain: 0.06, type: 'sine', endFreq: 180 });
  }

  /** 警报：两声短促下坠音 620 → 480Hz */
  playAlertBeep() {
    this.tone({ freq: 620, duration: 0.12, gain: 0.15, type: 'square', endFreq: 540 });
    this.tone({ freq: 620, delay: 0.18, duration: 0.12, gain: 0.15, type: 'square', endFreq: 480 });
  }

  /** 成功：温暖大三和弦上行琶音 523 → 659 → 784Hz */
  playSuccessChime() {
    this.tone({ freq: 523.25, duration: 0.3, gain: 0.1, type: 'sine' });
    this.tone({ freq: 659.25, delay: 0.09, duration: 0.3, gain: 0.095, type: 'sine' });
    this.tone({ freq: 783.99, delay: 0.18, duration: 0.32, gain: 0.1, type: 'sine' });
    this.tone({ freq: 1046.5, delay: 0.27, duration: 0.2, gain: 0.05, type: 'sine' });
  }

  /** 翻页 / 纸张摩擦：极短的低通噪声 */
  playPaperFlip() {
    const ctx = this.ensure();
    if (!ctx) return;
    try {
      const duration = 0.14;
      const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duration), ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) {
        const falloff = 1 - i / data.length;
        data[i] = (Math.random() * 2 - 1) * falloff * falloff * 0.5;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1800;
      filter.Q.value = 0.9;
      const amp = ctx.createGain();
      amp.gain.value = 0.07;
      src.connect(filter);
      filter.connect(amp);
      amp.connect(ctx.destination);
      src.start();
      src.onended = () => {
        try {
          src.disconnect();
          filter.disconnect();
          amp.disconnect();
        } catch {
          /* ignore */
        }
      };
    } catch {
      /* 静默失败，声音永远不该阻塞交互 */
    }
  }

  /** 一个完整铃声周期：响 0.4s → 停 0.2s → 响 0.4s → 停 1.2s */
  private ringCycle() {
    const ctx = this.ensure();
    if (!ctx) return;
    if (!this.ringGain) {
      try {
        this.ringGain = ctx.createGain();
        this.ringGain.gain.value = 1;
        this.ringGain.connect(ctx.destination);
      } catch {
        return;
      }
    }
    const out = this.ringGain;
    const dualTone = (startDelay: number) => {
      this.tone({ freq: 440, delay: startDelay, duration: 0.4, gain: 0.055, type: 'sine', destination: out });
      this.tone({ freq: 480, delay: startDelay, duration: 0.4, gain: 0.05, type: 'sine', destination: out });
      this.tone({ freq: 220, delay: startDelay, duration: 0.4, gain: 0.03, type: 'sine', destination: out });
    };
    dualTone(0);
    dualTone(0.6);
  }

  startRingtone() {
    this.stopRingtone();
    const ctx = this.ensure();
    if (!ctx) return;
    this.ringCycle();
    this.ringTimer = window.setInterval(() => {
      this.ringCycle();
    }, 2200);
  }

  /** 立即掐断铃声：先把总增益拉到 0，再断开节点，绝不留残响 */
  stopRingtone() {
    if (this.ringTimer !== null) {
      window.clearInterval(this.ringTimer);
      this.ringTimer = null;
    }
    const gain = this.ringGain;
    this.ringGain = null;
    if (!gain || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0.0001, now + 0.02);
      window.setTimeout(() => {
        try {
          gain.disconnect();
        } catch {
          /* ignore */
        }
      }, 60);
    } catch {
      /* ignore */
    }
  }

  get ringing(): boolean {
    return this.ringTimer !== null;
  }

  /** 组件卸载 / 页面离开时调用，彻底释放资源 */
  dispose() {
    this.stopRingtone();
    this.disposed = true;
    try {
      void this.ctx?.close();
    } catch {
      /* ignore */
    }
    this.ctx = null;
  }
}

export const soundEngine = new SoundEngine();

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    soundEngine.stopRingtone();
  });
}
