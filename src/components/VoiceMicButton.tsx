import { Mic, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../utils/soundEngine';
import { startChineseVoiceListen } from '../utils/speechRecognizer';

interface VoiceMicButtonProps {
  /** 识别或点选预设语音后的回调（可直接填入输入框或立即发送） */
  onResult: (text: string, autoSend?: boolean) => void;
  /** 无麦克风/未授权或长辈想一键模拟说话时的原声预设词条 */
  presets: string[];
  disabled?: boolean;
  /** 深色模式（案 02 通话界面用） */
  dark?: boolean;
  /** 按钮文案（照妖镜可传长文案，手机内默认紧凑图标） */
  label?: string;
}

/**
 * 适老化「🎙 语音输入」按钮：
 * - 优先启动浏览器原生中文语音识别（实时波形闪烁）；
 * - 若设备无麦克风、权限被拒或评委想快速测试，自动弹出「模拟长辈语音包」一键发声。
 */
export default function VoiceMicButton({
  onResult,
  presets,
  disabled = false,
  dark = false,
  label,
}: VoiceMicButtonProps) {
  const [listening, setListening] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [fallbackHint, setFallbackHint] = useState(false);
  const sessionRef = useRef<{ stop: () => void } | null>(null);
  const latestTranscript = useRef('');
  const stoppedByUser = useRef(false);

  useEffect(
    () => () => {
      sessionRef.current?.stop();
    },
    [],
  );

  const toggleListen = () => {
    if (disabled) return;

    if (listening) {
      stoppedByUser.current = true;
      sessionRef.current?.stop();
      setListening(false);
      return;
    }

    if (showPicker) {
      setShowPicker(false);
      return;
    }

    soundEngine.playSoftTap();
    latestTranscript.current = '';
    stoppedByUser.current = false;
    const handle = startChineseVoiceListen({
      onTranscript: (text, isFinal) => {
        latestTranscript.current = text;
        onResult(text, isFinal);
        if (isFinal) {
          setListening(false);
        }
      },
      onEnd: () => {
        setListening(false);
        // 用户主动点按停止不算「没听到声音」，不要弹出模拟语音面板
        if (stoppedByUser.current) {
          stoppedByUser.current = false;
          return;
        }
        // 若用户点了麦克风但环境没有收到任何声音，贴心弹出模拟语音条方便评委一键体验
        if (!latestTranscript.current) {
          setShowPicker(true);
        }
      },
      onFallbackNeeded: () => {
        setListening(false);
        setFallbackHint(true);
        setShowPicker(true);
      },
    });

    if (handle) {
      sessionRef.current = handle;
      setListening(true);
    }
  };

  return (
    <div className="relative flex-none">
      <button
        type="button"
        disabled={disabled}
        onClick={toggleListen}
        className={`flex items-center justify-center gap-1 whitespace-nowrap rounded-[5px] border font-bold transition-all disabled:opacity-40 ${
          label ? 't-xs px-2.5 py-1.5' : 'p-tiny h-[34px] px-2'
        } ${
          listening
            ? 'border-[#C81E1E] bg-[#C81E1E] text-white shadow-[0_0_0_3px_rgba(200,30,30,0.25)]'
            : dark
              ? 'border-white/25 bg-white/10 text-white/90 hover:bg-white/20'
              : 'border-[#c3b49c] bg-[#FFFDF7] text-[#8B1A1A] hover:border-[#C81E1E]/60'
        }`}
        aria-label={listening ? '正在听您说话，点击停止' : '语音说话输入'}
        title="点击直接开口说话（无麦克风时可体验模拟长辈语音）"
      >
        <Mic size={13} strokeWidth={2.6} className={listening ? 'blink' : ''} />
        {label ? <span>{listening ? '正在听您说…' : label}</span> : listening ? <span>听音中</span> : null}
      </button>

      {showPicker ? (
        <div
          className={`fade-up absolute bottom-[calc(100%+6px)] left-0 z-50 w-[236px] rounded-[5px] border p-2 shadow-xl ${
            dark
              ? 'border-white/20 bg-[#1B222C] text-white'
              : 'border-[#c9b99f] bg-[#FFFDF7] text-[#1c1917]'
          }`}
        >
          <div className="mb-1 flex items-center justify-between gap-1">
            <span className="p-tiny flex items-center gap-1 font-black text-[#C81E1E]">
              <Sparkles size={11} />
              {fallbackHint ? '模拟长辈开口说一句' : '点一句模拟语音直接发'}
            </span>
            <button
              type="button"
              onClick={() => setShowPicker(false)}
              className="rounded p-0.5 opacity-60 hover:opacity-100"
              aria-label="关闭语音快捷面板"
            >
              <X size={12} />
            </button>
          </div>
          <div className="space-y-1">
            {presets.map((line) => (
              <button
                key={line}
                type="button"
                onClick={() => {
                  soundEngine.playSoftTap();
                  setShowPicker(false);
                  onResult(line, true);
                }}
                className={`p-tiny block w-full rounded-[3px] border px-2 py-1 text-left font-semibold leading-snug transition-colors ${
                  dark
                    ? 'border-white/15 bg-white/10 text-white/90 hover:bg-white/20'
                    : 'border-[#dfd3be] bg-[#FBF6EA] text-[#3f3a33] hover:border-[#C81E1E]/50 hover:bg-[#FEF2F2]'
                }`}
              >
                🎙 “{line}”
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
