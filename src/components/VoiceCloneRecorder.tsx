import { AnimatePresence, motion } from 'framer-motion';
import { Check, Mic, Play, Square, Trash2, Upload, Volume2, Waves, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { soundEngine } from '../utils/soundEngine';
import {
  measureAudioBlobDuration,
  useVoicePrint,
  voicePrintStore,
} from '../utils/voicePrintStore';
import type { VoiceFxPreset } from '../utils/voicePrintStore';

interface VoiceCloneRecorderProps {
  open: boolean;
  onClose: () => void;
  /** 注入成功后可选回调 */
  onInjected?: () => void;
}

const SCRIPT_PROMPTS = [
  {
    id: 'grandson',
    label: '剧本一 · 假孙子求救台词',
    text: '“奶奶！我刚开车不小心把人撞了，手机也摔坏了，借朋友手机加的你！千万别告诉我爸妈，快先帮我转两万块！”',
  },
  {
    id: 'daily',
    label: '日常家常 · 自由发挥台词',
    text: '“妈，是我呀！刚才借同事手机给您发条语音，我有件急事想请您帮个忙，您先别跟我爸说！”',
  },
  {
    id: 'cop',
    label: '剧本二 · 假警官施压台词',
    text: '“喂！我是市公安局刑侦支队，你名下银行卡涉嫌特大洗钱案，请马上开启屏幕共享配合清查！”',
  },
];

const FX_OPTIONS: { key: VoiceFxPreset; name: string; desc: string }[] = [
  { key: 'wechat_panic', name: '微信急促语音滤镜', desc: '微提语速 + 手机麦克风频响（最像真微信）' },
  { key: 'phone_spoof', name: '境外改号电话滤镜', desc: '340–3100Hz 窄带听筒质感（适合来电）' },
  { key: 'raw', name: '清晰原声直出', desc: '保留麦克风原始录音声线' },
];

/**
 * 声线录入与 AI 拟声实景注入舱：
 * 让子女或评委当场录入/导入一段真实声音，一键注入进演练手机的微信语音条与来电中，
 * 让长辈亲耳听见“连亲人的声音都能被放进诈骗剧本里，唯独家庭暗号骗不了”。
 */
export default function VoiceCloneRecorder({ open, onClose, onInjected }: VoiceCloneRecorderProps) {
  const sample = useVoicePrint();
  const [promptIdx, setPromptIdx] = useState(0);
  const [fx, setFx] = useState<VoiceFxPreset>(sample?.fx ?? 'wechat_panic');
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number>(0);
  const secTimerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recordingSessionRef = useRef(0);
  const discardRecordingRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    if (sample?.fx) setFx(sample.fx);
  }, [sample?.fx]);

  const cleanupRecording = () => {
    recordingSessionRef.current += 1;
    discardRecordingRef.current = true;
    window.cancelAnimationFrame(rafRef.current);
    if (secTimerRef.current) {
      window.clearInterval(secTimerRef.current);
      secTimerRef.current = null;
    }
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder) {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          /* ignore */
        }
      }
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    chunksRef.current = [];
    setRecording(false);
  };

  useEffect(() => {
    if (!open) {
      cleanupRecording();
      voicePrintStore.stopPlayback();
      setPlaying(false);
    }
    return () => {
      cleanupRecording();
      voicePrintStore.stopPlayback();
    };
  }, [open]);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;

      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), a[href], select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.offsetParent !== null);
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (!dialog.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [open]);

  const drawIdleWave = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const bars = 38;
    const gap = 4;
    const barW = (canvas.width - (bars - 1) * gap) / bars;
    for (let i = 0; i < bars; i += 1) {
      const h = sample ? 8 + Math.sin(i * 0.65) * 6 + ((i * 7) % 9) : 5;
      const x = i * (barW + gap);
      const y = (canvas.height - h) / 2;
      ctx.fillStyle = sample ? 'rgba(21, 128, 61, 0.65)' : 'rgba(168, 152, 126, 0.45)';
      ctx.fillRect(x, y, barW, h);
    }
  };

  useEffect(() => {
    if (open && !recording) {
      drawIdleWave();
    }
  });

  const startRecording = async () => {
    const session = ++recordingSessionRef.current;
    discardRecordingRef.current = false;
    setErrMsg(null);
    voicePrintStore.stopPlayback();
    setPlaying(false);

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrMsg('当前浏览器环境不支持直接麦克风录音，请点击右侧「导入音频文件」上传一段语音体验。');
      return;
    }

    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      const activeStream = stream;
      if (session !== recordingSessionRef.current) {
        activeStream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = activeStream;
      chunksRef.current = [];

      // 实时声纹频谱可视化
      const Ctor =
        window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      const audioCtx = Ctor ? new Ctor() : null;
      audioCtxRef.current = audioCtx;
      const analyser = audioCtx ? audioCtx.createAnalyser() : null;
      if (audioCtx && analyser) {
        analyser.fftSize = 128;
        const src = audioCtx.createMediaStreamSource(activeStream);
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const renderWave = () => {
          const canvas = canvasRef.current;
          if (!canvas) return;
          const c = canvas.getContext('2d');
          if (!c) return;
          analyser.getByteFrequencyData(data);
          c.clearRect(0, 0, canvas.width, canvas.height);
          const bars = 38;
          const gap = 4;
          const barW = (canvas.width - (bars - 1) * gap) / bars;
          for (let i = 0; i < bars; i += 1) {
            const val = data[i % data.length] / 255;
            const h = Math.max(5, val * (canvas.height - 8));
            const x = i * (barW + gap);
            const y = (canvas.height - h) / 2;
            c.fillStyle = '#C81E1E';
            c.fillRect(x, y, barW, h);
          }
          rafRef.current = window.requestAnimationFrame(renderWave);
        };
        rafRef.current = window.requestAnimationFrame(renderWave);
      }

      const recorder = new MediaRecorder(activeStream);
      recorderRef.current = recorder;
      startTimeRef.current = Date.now();
      setRecordSec(0);
      setRecording(true);
      soundEngine.playSoftTap();

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        if (session !== recordingSessionRef.current || discardRecordingRef.current) return;
        window.cancelAnimationFrame(rafRef.current);
        if (audioCtxRef.current) {
          void audioCtxRef.current.close().catch(() => undefined);
          audioCtxRef.current = null;
        }
        activeStream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        recorderRef.current = null;

        const elapsed = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 200) {
          setErrMsg('录音时长太短，请按住或点击录满 2 秒以上再试。');
          return;
        }
        const durationSec = await measureAudioBlobDuration(blob, elapsed);
        if (session !== recordingSessionRef.current || discardRecordingRef.current) return;
        const url = URL.createObjectURL(blob);
        voicePrintStore.setSample({
          url,
          durationSec,
          sourceLabel: '麦克风实录声线',
          fx,
          createdAt: Date.now(),
        });
        soundEngine.playSuccessChime();
      };

      recorder.start(200);
      secTimerRef.current = window.setInterval(() => {
        const s = Math.floor((Date.now() - startTimeRef.current) / 1000);
        setRecordSec(s);
        if (s >= 25) {
          stopRecording();
        }
      }, 250);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      if (streamRef.current === stream) streamRef.current = null;
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => undefined);
        audioCtxRef.current = null;
      }
      recorderRef.current = null;
      if (session === recordingSessionRef.current) {
        setRecording(false);
        setErrMsg('未能获取麦克风权限（请在浏览器地址栏允许麦克风），或者直接点击「导入音频文件」体验！');
      }
    }
  };

  const stopRecording = () => {
    if (secTimerRef.current) {
      window.clearInterval(secTimerRef.current);
      secTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrMsg(null);
    const durationSec = await measureAudioBlobDuration(file, 8);
    const url = URL.createObjectURL(file);
    voicePrintStore.setSample({
      url,
      durationSec,
      sourceLabel: file.name.slice(0, 18),
      fx,
      createdAt: Date.now(),
    });
    soundEngine.playSuccessChime();
  };

  const togglePreview = () => {
    if (!sample) return;
    if (playing) {
      voicePrintStore.stopPlayback();
      setPlaying(false);
      return;
    }
    setPlaying(true);
    voicePrintStore.playSample(fx, () => setPlaying(false));
  };

  const handleConfirmInject = () => {
    voicePrintStore.updateFx(fx);
    voicePrintStore.stopPlayback();
    soundEngine.playStampThud();
    onInjected?.();
    onClose();
  };

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="声线录入与 AI 拟声实景注入舱"
        >
          <motion.div
            ref={dialogRef}
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22 }}
            className="paper-sheet serrated relative max-h-[92vh] w-full max-w-[540px] overflow-y-auto px-4 pb-4 pt-5 sm:px-5"
          >
            {/* 头部 */}
            <div className="flex items-start justify-between gap-2 border-b border-[#d6cbb8] pb-2.5">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-[2px] bg-[#C81E1E] px-1.5 py-0.5 font-mono text-[10px] font-black tracking-wider text-white">
                    VOICEPRINT LAB
                  </span>
                  <span className="t-xs font-bold text-[#8a7a62]">100% 浏览器内存运行 · 绝不上传云端</span>
                </div>
                <h3 className="t-h2 mt-1 text-[#1c1917]">声线录入 · 亲耳听见「AI 拟声陷阱」</h3>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={onClose}
                className="rounded-[3px] border border-[#c9b99f] bg-[#FBF6EA] p-1.5 text-[#57534E] hover:text-[#1c1917]"
                aria-label="关闭声线录入舱"
              >
                <X size={16} />
              </button>
            </div>

            <p className="t-xs mt-2.5 leading-relaxed text-[#57534E]">
              现实中骗子只需从短视频或日常电话里截取几秒晚辈原声，就能克隆出求救语音。现在录一段<strong className="text-[#8B1A1A]">你自己的声音</strong>注入到演练手机里，让家里长辈亲耳体验“为什么声音再像也必须问暗号”！
            </p>

            {/* 提词器 */}
            <div className="mt-3 rounded-[3px] border border-[#d6cbb8] bg-[#FFFDF7] p-2.5">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
                <span className="t-xs font-black text-[#7C2D12]">参考提词卡（照着念，或随便说几句都可以）：</span>
                <div className="flex gap-1">
                  {SCRIPT_PROMPTS.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setPromptIdx(idx)}
                      className={`rounded-[2px] border px-1.5 py-0.5 text-[11px] font-bold ${
                        promptIdx === idx
                          ? 'border-[#C81E1E] bg-[#FEF2F2] text-[#991B1B]'
                          : 'border-[#d6cbb8] bg-[#FBF6EA] text-[#6b5a44]'
                      }`}
                    >
                      台词 {idx + 1}
                    </button>
                  ))}
                </div>
              </div>
              <p className="t-sm font-song font-bold leading-relaxed text-[#1c1917]">
                {SCRIPT_PROMPTS[promptIdx].text}
              </p>
            </div>

            {/* 实时声纹画布 + 录音控制 */}
            <div className="mt-3 rounded-[3px] border border-[#cbbda4] bg-[#F6EFE0] p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="t-xs flex items-center gap-1.5 font-bold text-[#4a3f2f]">
                  <Waves size={14} className={recording ? 'text-[#C81E1E] blink' : 'text-[#8a7a62]'} />
                  {recording
                    ? `正在采集声纹… ${recordSec}s / 25s`
                    : sample
                      ? `已就绪：${sample.sourceLabel}（${sample.durationSec}″）`
                      : '等待采集声线样本'}
                </span>
                {sample && !recording ? (
                  <button
                    type="button"
                    onClick={() => {
                      voicePrintStore.clear();
                      setPlaying(false);
                    }}
                    className="t-xs inline-flex items-center gap-1 text-[#8B1A1A] hover:underline"
                  >
                    <Trash2 size={12} />
                    清除恢复默认男声
                  </button>
                ) : null}
              </div>

              <canvas
                ref={canvasRef}
                width={460}
                height={52}
                className="h-[52px] w-full rounded-[2px] border border-[#dfd3be] bg-[#FFFDF8]"
              />

              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                {!recording ? (
                  <button
                    type="button"
                    onClick={startRecording}
                    className="btn btn-cinnabar flex-1 px-3 py-2 text-[14px]"
                    style={{ minHeight: 42 }}
                  >
                    <Mic size={16} strokeWidth={2.6} />
                    {sample ? '重新麦克风录入' : '点击开始录制我的声线'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="btn flex-1 border-[#991B1B] bg-[#7F1D1D] px-3 py-2 text-[14px] text-white"
                    style={{ minHeight: 42 }}
                  >
                    <Square size={14} fill="currentColor" />
                    录好了，点击完成（{recordSec}″）
                  </button>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={recording}
                  onClick={() => fileInputRef.current?.click()}
                  className="btn btn-ghost flex-none px-3 py-2 text-[13px]"
                  style={{ minHeight: 42 }}
                >
                  <Upload size={14} strokeWidth={2.5} />
                  导入音频文件
                </button>
              </div>

              {errMsg ? (
                <p className="t-xs mt-2 rounded-[2px] border border-[#C81E1E]/35 bg-[#FEF2F2] px-2.5 py-1.5 font-semibold text-[#991B1B]">
                  {errMsg}
                </p>
              ) : null}
            </div>

            {/* 拟声通信滤镜选择 */}
            <div className="mt-3">
              <p className="t-xs mb-1.5 font-black text-[#3f3a33]">
                拟声场景滤镜（Web Audio 实时声学渲染）{recording ? ' · 录音中不可切换' : ''}：
              </p>
              <div className="grid gap-1.5 sm:grid-cols-3">
                {FX_OPTIONS.map((opt) => {
                  const active = fx === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={recording}
                      aria-pressed={active}
                      onClick={() => {
                        setFx(opt.key);
                        voicePrintStore.updateFx(opt.key);
                      }}
                      className={`rounded-[3px] border p-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                        active
                          ? 'border-[#C81E1E] bg-[#FEF2F2]'
                          : 'border-[#d6cbb8] bg-[#FFFDF8] hover:border-[#b9a17f]'
                      }`}
                    >
                      <p className="t-xs font-black text-[#2c221b]">{opt.name}</p>
                      <p className="mt-0.5 text-[11px] leading-snug text-[#7a6a52]">{opt.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 底部试听与注入确认 */}
            <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-[#d6cbb8] pt-3">
              {sample ? (
                <button
                  type="button"
                  onClick={togglePreview}
                  className={`btn px-3.5 text-[13.5px] ${playing ? 'btn-amber' : 'btn-ghost'}`}
                  style={{ minHeight: 40 }}
                >
                  {playing ? <Volume2 size={15} className="blink" /> : <Play size={15} />}
                  {playing ? '正在试听…点击停止' : '试听滤镜后效果'}
                </button>
              ) : null}

              <button
                type="button"
                disabled={!sample || recording}
                onClick={handleConfirmInject}
                className="btn btn-pine px-4 text-[14px]"
                style={{ minHeight: 40 }}
              >
                <Check size={16} strokeWidth={2.8} />
                注入到演练手机语音中
              </button>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
