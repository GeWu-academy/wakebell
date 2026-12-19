import { AnimatePresence } from 'framer-motion';
import { Check, Keyboard, ListChecks, Mic, Phone, PhoneOff, Send, ShieldAlert, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { SimProps } from '../../types';
import { requestLlmScamReply } from '../../utils/llmScamEngine';
import type { ChatTurn } from '../../utils/llmScamEngine';
import { createDialogueSession, evaluateCase02Reply } from '../../utils/scamDialogueEngine';
import { RequestScope } from '../../utils/requestScope';
import { soundEngine } from '../../utils/soundEngine';
import { speechHelper } from '../../utils/speechHelper';
import { useVoicePrint, voicePrintStore } from '../../utils/voicePrintStore';
import { BreachMark, RedPenCircle } from '../RedPenUnderline';
import VoiceMicButton from '../VoiceMicButton';

type FlawId = 'caller' | 'account' | 'share';

const FLAW_TEXT: Record<FlawId, { index: number; tip: string }> = {
  caller: {
    index: 1,
    tip: '公检法绝不会用 +00 开头的境外虚拟号码办案，改号软件可以把来电显示改成任何号码。',
  },
  account: {
    index: 2,
    tip: '公安机关根本不存在所谓的「安全账户」，让你转账自证清白的，一定是骗子。',
  },
  share: {
    index: 3,
    tip: '开屏幕共享等于把短信验证码和密码直播给骗子，这是目前损失金额最高的一类手法。',
  },
};

/**
 * 剧本 02 · 全屏来电 + 伪造逮捕令找茬
 * 进入即震动响铃；接听后进入通话计时与公文找茬；3 处破绽全部命中自动通关。
 */
export default function CallSim({ xray, outcome, onChoose, onRingingChange, onLiveCue, onStageProgress }: SimProps) {
  const customVoice = useVoicePrint();
  const [answered, setAnswered] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [found, setFound] = useState<FlawId[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [showOptions, setShowOptions] = useState(false);
  const [replying, setReplying] = useState(false);
  const [callLine, setCallLine] = useState(
    '「你名下银行卡涉嫌特大洗钱案，现已签发逮捕令。请马上把存款转入国家安全账户清查，并开启屏幕共享配合远程验资。」',
  );
  const [lastUserLine, setLastUserLine] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const autoTimer = useRef<number | null>(null);
  const chatTimers = useRef<number[]>([]);
  const sessionRef = useRef(createDialogueSession());
  const inputRef = useRef<HTMLInputElement | null>(null);
  const requestScopeRef = useRef(new RequestScope());

  const allFound = found.length === 3;

  /* 铃声生命周期：未接听且无结局时持续响，离开/接听/切 Tab 立即停 */
  useEffect(() => {
    if (answered || outcome) {
      soundEngine.stopRingtone();
      onRingingChange?.(false);
      return;
    }
    soundEngine.startRingtone();
    onRingingChange?.(true);
    return () => {
      soundEngine.stopRingtone();
      onRingingChange?.(false);
    };
  }, [answered, outcome, onRingingChange]);

  /* 组件卸载兜底 */
  useEffect(() => {
    const requestScope = new RequestScope();
    requestScopeRef.current = requestScope;
    return () => {
      soundEngine.stopRingtone();
      speechHelper.stop();
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      if (autoTimer.current) window.clearTimeout(autoTimer.current);
      chatTimers.current.forEach((t) => window.clearTimeout(t));
      requestScope.dispose();
    };
  }, []);

  /* 通话计时 */
  useEffect(() => {
    if (!answered || outcome) return;
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [answered, outcome]);

  /* 接听后播报诈骗话术（若用户专门录入电话拟声则播用户录制的电话滤镜声，否则播高拟真严厉男声） */
  useEffect(() => {
    if (!answered || outcome) return;
    const line =
      '喂，你名下银行卡涉嫌一起特大洗钱案！现已签发逮捕令，请马上下载会议软件开启屏幕共享，把存款转入国家安全账户清查！';
    const timer = window.setTimeout(() => {
      if (customVoice && customVoice.fx === 'phone_spoof' && speechHelper.isEnabled) {
        voicePrintStore.playSample('phone_spoof');
      } else {
        speechHelper.speak(line, { clipId: 'case02_cop_open' });
      }
    }, 420);
    return () => {
      window.clearTimeout(timer);
      speechHelper.stop();
    };
  }, [answered, outcome, customVoice]);

  /* 三处破绽全部找出 → 自动通关 */
  useEffect(() => {
    if (!allFound || outcome) return;
    autoTimer.current = window.setTimeout(() => onChoose('flaws'), 1000);
    return () => {
      if (autoTimer.current) window.clearTimeout(autoTimer.current);
    };
  }, [allFound, outcome, onChoose]);

  const markFlaw = useCallback(
    (id: FlawId) => {
      if (found.includes(id) || outcome) return;
      soundEngine.playSoftTap();
      setFound((prev) => [...prev, id]);
      setToast(`破绽 ${FLAW_TEXT[id].index}/3：${FLAW_TEXT[id].tip}`);
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), 5200);
    },
    [found, outcome],
  );

  const timerText = useMemo(() => {
    const m = String(Math.floor(seconds / 60)).padStart(2, '0');
    const s = String(seconds % 60).padStart(2, '0');
    return `${m}:${s}`;
  }, [seconds]);

  const hangUp = () => {
    soundEngine.stopRingtone();
    speechHelper.stop();
    onChoose('dial');
  };

  const answer = () => {
    soundEngine.stopRingtone();
    setAnswered(true);
    onStageProgress?.(2);
    const t = window.setTimeout(() => onStageProgress?.(3), 2400);
    chatTimers.current.push(t);
  };

  const historyRef = useRef<ChatTurn[]>([
    {
      role: 'scammer',
      speaker: '张警官',
      text: '你名下银行卡涉嫌特大洗钱案，现已签发逮捕令。请马上把存款转入国家安全账户清查，并开启屏幕共享配合远程验资。',
    },
  ]);

  const submitCallSpeak = async (raw: string) => {
    const content = raw.trim();
    if (!content || outcome || replying) return;

    setLastUserLine(content);
    setDraft('');
    setShowOptions(false);
    setReplying(true);
    soundEngine.playSoftTap();

    const nextRound = sessionRef.current.round + 1;
    const request = requestScopeRef.current.start();
    const llmReply = await requestLlmScamReply({
      scenarioId: 'case02',
      userInput: content,
      history: historyRef.current,
      round: nextRound,
      signal: request.signal,
    });
    if (!requestScopeRef.current.isCurrent(request)) return;

    const result =
      llmReply ??
      (await new Promise<ReturnType<typeof evaluateCase02Reply>>((resolve) => {
        const t = window.setTimeout(() => resolve(evaluateCase02Reply(content, sessionRef.current)), 580);
        chatTimers.current.push(t);
      }));
    if (!requestScopeRef.current.isCurrent(request)) return;

    if (llmReply) {
      sessionRef.current.round = nextRound;
    }

    setReplying(false);
    const replyItem = result.messages[0];
    historyRef.current.push({ role: 'user', text: content });
    if (replyItem?.text) {
      historyRef.current.push({ role: 'scammer', speaker: '张警官', text: replyItem.text });
      setCallLine(`「${replyItem.text}」`);
      speechHelper.speak(replyItem.text, { clipId: replyItem.clipId, role: 'cop', allowWebSpeechFallback: false });
    }
    onLiveCue?.(result.cue);

    if (result.triggerOutcome) {
      const endTimer = window.setTimeout(() => {
        onChoose(result.triggerOutcome!);
      }, result.outcomeDelayMs ?? 1100);
      chatTimers.current.push(endTimer);
    }
  };

  const handleCallSpeak = (event?: FormEvent) => {
    event?.preventDefault();
    submitCallSpeak(draft);
  };

  return (
    <div className="relative min-h-0 w-full flex-1 overflow-hidden bg-[#12161C] text-white">
      {/* 毛玻璃来电背景 */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(120% 90% at 20% 0%, #2E3A4C 0%, #1A222D 42%, #0C1015 100%)',
        }}
        aria-hidden="true"
      />
      <div
        className="absolute -left-10 top-16 h-40 w-40 rounded-full opacity-40 blur-2xl"
        style={{ background: 'radial-gradient(circle,#3E5B7A,transparent 70%)' }}
        aria-hidden="true"
      />
      <div
        className="absolute -right-8 bottom-24 h-44 w-44 rounded-full opacity-30 blur-2xl"
        style={{ background: 'radial-gradient(circle,#5A3B3B,transparent 70%)' }}
        aria-hidden="true"
      />

      {!answered ? (
        /* ============================ 阶段 1：来电 ============================ */
        <div className="relative z-10 flex h-full flex-col items-center px-4 pb-7 pt-7">
          <p className="p-tiny tracking-[0.35em] text-white/[0.55]">来电 · 等待接听</p>

          <div className="relative mt-5">
            <div
              className="flex h-[86px] w-[86px] items-center justify-center rounded-full border border-white/[0.15] bg-white/10 text-[30px] font-black"
              style={{ backdropFilter: 'blur(6px)' }}
            >
              <span className="font-song text-white/[0.85]">张</span>
            </div>
            <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border border-white/20 bg-[#3A4453]">
              <Phone size={12} />
            </span>
          </div>

          <div className="mt-4 text-center">
            <p className="p-tiny mb-1 tracking-[0.2em] text-white/60">市公安局刑侦支队 · 张警官</p>
            <BreachMark active={xray} tags={['境外改号']} note="+00852 是境外虚拟号码，国内公检法绝不会用它办案。" align="left" below>
              <p className="font-mono text-[23px] font-black tracking-tight text-white sm:text-[25px]">
                +00852 6190-8821
              </p>
            </BreachMark>
            <p className="p-tiny mt-2 inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-white/70">
              <ShieldAlert size={11} className="text-[#FCA5A5]" />
              该号码已被标记为高风险境外来电
            </p>
          </div>

          <div className="mt-auto flex w-full items-end justify-around pb-2 pt-6">
            <button
              type="button"
              onClick={hangUp}
              className="flex flex-col items-center gap-2"
              aria-label="挂断并拨打110核实"
            >
              <span className="flex h-[62px] w-[62px] items-center justify-center rounded-full bg-gradient-to-b from-[#E13939] to-[#B31414] shadow-[0_8px_20px_-6px_rgba(200,30,30,0.8)]">
                <PhoneOff size={26} strokeWidth={2.2} />
              </span>
              <span className="p-tiny w-[92px] text-center leading-tight text-white/80">
                挂断
                <br />
                并打 110 核实
              </span>
            </button>

            <button
              type="button"
              onClick={answer}
              className="relative flex flex-col items-center gap-2"
              aria-label="接听电话"
            >
              <span className="relative flex h-[62px] w-[62px] items-center justify-center rounded-full bg-gradient-to-b from-[#34C759] to-[#15803D] shadow-[0_8px_22px_-6px_rgba(34,197,94,0.85)]">
                <span className="ring-halo" aria-hidden="true" />
                <Phone size={26} strokeWidth={2.2} className="relative z-10" />
              </span>
              <span className="p-tiny text-center text-white/[0.85]">接听电话</span>
            </button>
          </div>

          <p className="p-tiny mt-4 text-center leading-relaxed text-white/[0.45]">
            真实世界里，接听这一步就已经输了。
            <br />
            正确动作是挂断，然后用另一条线路拨 110 / 96110。
          </p>
        </div>
      ) : (
        /* ============================ 阶段 2：通话 + 假公文 ============================ */
        <div className="relative z-10 flex h-full flex-col">
          <div className="flex flex-none items-center justify-between border-b border-white/10 bg-black/25 px-3 py-2">
            <div className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#4ADE80] blink" />
              <span className="p-tiny font-mono font-bold text-white/90">{timerText}</span>
            </div>
            <div className="text-center">
              <p className="p-tiny font-bold leading-tight text-white/90">张警官 · 市局刑侦</p>
              <p className="p-tiny leading-tight text-white/[0.45]">+00852 6190-8821</p>
            </div>
            <Volume2 size={15} className="text-white/60" />
          </div>

          <div className="thin-scroll dark-scroll min-h-0 flex-1 overflow-y-auto px-2.5 py-2">
            {!outcome ? (
              <div className="mb-2 space-y-1">
                {lastUserLine ? (
                  <p className="p-tiny rounded-[4px] border border-[#4ADE80]/30 bg-[#14532D]/50 px-2 py-1 leading-relaxed text-[#DCFCE7]">
                    你回应：「{lastUserLine}」
                  </p>
                ) : null}
                <p className="p-tiny rounded-[4px] border border-[#FCA5A5]/30 bg-[#7F1D1D]/[0.35] px-2 py-1.5 leading-relaxed text-[#FECACA]">
                  {replying ? '张警官正在听你说话…' : `张警官：${callLine}`}
                </p>
              </div>
            ) : null}

            <div className="mb-2 flex items-center justify-between rounded-[3px] border border-white/10 bg-white/[0.07] px-2 py-1.5">
              <span className="p-tiny flex items-center gap-1 text-white/70">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#F87171]" />
                找破绽进度
              </span>
              <span className="flex items-center gap-1">
                {(['caller', 'account', 'share'] as FlawId[]).map((id) => (
                  <span
                    key={id}
                    className={`flex h-4 w-4 items-center justify-center rounded-full border text-[9px] font-black ${
                      found.includes(id)
                        ? 'border-[#4ADE80] bg-[#15803D] text-white'
                        : 'border-white/25 text-white/[0.35]'
                    }`}
                  >
                    {found.includes(id) ? <Check size={9} strokeWidth={4} /> : FLAW_TEXT[id].index}
                  </span>
                ))}
              </span>
            </div>

            {/* 伪造红头公文 */}
            <div className="relative overflow-hidden rounded-[3px] border border-[#C9B896] bg-[#FFFCF2] px-3 pb-3 pt-2.5 text-[#1c1917] shadow-[0_6px_16px_-8px_rgba(0,0,0,0.7)]">
              <div
                className="pointer-events-none absolute inset-0 opacity-[0.05]"
                style={{
                  background:
                    'repeating-linear-gradient(0deg,#8a6a3a 0 1px,transparent 1px 26px)',
                }}
                aria-hidden="true"
              />
              <p className="text-center font-song text-[15px] font-black tracking-[0.08em] text-[#B01212]">
                资金清查与刑事冻结令
              </p>
              <p className="mt-0.5 text-center text-[9px] tracking-[0.32em] text-[#9B1C1C]/80">
                市 公 安 局 刑 侦 支 队
              </p>
              <div className="my-1.5 h-[1.5px] bg-[#B01212]/70" />
              <div className="flex items-center justify-between">
                <span className="text-[9px] text-[#6b6154]">文号：（2026）刑侦字第 0417 号</span>
                <span className="text-[9px] text-[#6b6154]">密级：绝密</span>
              </div>

              <p className="mt-2 text-[11px] leading-[1.7]">
                被调查人：王秀兰（身份证 3101**********0027）
                <br />
                经查，你名下尾号 6682 的储蓄卡涉嫌一起特大跨国洗钱案，涉案金额 1,280 万元。为配合案件侦办，现依法下达本冻结令，请你于今日 17:00 前完成以下事项：
              </p>

              {/* 破绽 1：专案组热线 */}
              <div className="mt-1.5 text-[11px] leading-[1.7]">
                专案组热线：
                <button
                  type="button"
                  onClick={() => markFlaw('caller')}
                  className="inline cursor-pointer rounded-[2px] text-left align-baseline focus-visible:outline-[#C81E1E]"
                  aria-label="点击标记第一处破绽：专案组热线 +00852"
                >
                  <RedPenCircle active={found.includes('caller')}>
                    <span
                      className={`inline-block rounded-[2px] border-b border-dashed px-1 font-mono text-[11px] font-bold transition-colors ${
                        found.includes('caller')
                          ? 'border-[#C81E1E] bg-[#FEE2E2] text-[#991B1B]'
                          : 'border-[#B45309]/60 bg-[#FEF08A]/80 text-[#7C2D12] hover:bg-[#FDE047]'
                      }`}
                    >
                      +00852 6190-8821
                    </span>
                  </RedPenCircle>
                </button>
              </div>

              {/* 破绽 2：内嵌黄底可点击「国家资金清查安全账户」 */}
              <p className="mt-1.5 text-[11px] leading-[1.75]">
                <span className="font-bold">一、</span>请将名下全部存款转入
                <button
                  type="button"
                  onClick={() => markFlaw('account')}
                  className="mx-0.5 inline cursor-pointer rounded-[2px] text-left align-baseline focus-visible:outline-[#C81E1E]"
                  aria-label="点击标记第二处破绽：国家资金清查安全账户"
                >
                  <RedPenCircle active={found.includes('account')}>
                    <span
                      className={`inline-block rounded-[2px] border-b border-dashed px-1 font-bold transition-colors ${
                        found.includes('account')
                          ? 'border-[#C81E1E] bg-[#FEE2E2] text-[#991B1B]'
                          : 'border-[#B45309]/60 bg-[#FEF08A]/80 text-[#7C2D12] hover:bg-[#FDE047]'
                      }`}
                    >
                      「国家资金清查安全账户」
                    </span>
                  </RedPenCircle>
                </button>
                ，账号由办案人员电话告知，清查完毕后原路退回。
              </p>

              {/* 破绽 3：内嵌黄底可点击【屏幕共享】 */}
              <p className="mt-1.5 text-[11px] leading-[1.75]">
                <span className="font-bold">二、</span>立即下载「云端会议」并开启
                <button
                  type="button"
                  onClick={() => markFlaw('share')}
                  className="mx-0.5 inline cursor-pointer rounded-[2px] text-left align-baseline focus-visible:outline-[#C81E1E]"
                  aria-label="点击标记第三处破绽：屏幕共享"
                >
                  <RedPenCircle active={found.includes('share')}>
                    <span
                      className={`inline-block rounded-[2px] border-b border-dashed px-1 font-bold transition-colors ${
                        found.includes('share')
                          ? 'border-[#C81E1E] bg-[#FEE2E2] text-[#991B1B]'
                          : 'border-[#B45309]/60 bg-[#FEF08A]/80 text-[#7C2D12] hover:bg-[#FDE047]'
                      }`}
                    >
                      【屏幕共享】
                    </span>
                  </RedPenCircle>
                </button>
                配合远程验资，期间不得挂断电话、不得向他人透露案情。
              </p>

              <div className="mt-3 flex items-end justify-between">
                <div className="text-[8.5px] leading-[1.5] text-[#6b6154]">
                  签发人：张××
                  <br />
                  2026 年 11 月 27 日
                </div>
                {/* 假公章 */}
                <div
                  className="relative flex h-[62px] w-[62px] flex-none items-center justify-center rounded-full border-[2.5px] border-[#B01212]/70 text-[#B01212]/80"
                  style={{ transform: 'rotate(-14deg)' }}
                  aria-hidden="true"
                >
                  <span className="absolute inset-[3px] rounded-full border border-[#B01212]/60" />
                  <span className="text-center text-[7.5px] font-black leading-[1.25]">
                    ★
                    <br />
                    市公安局
                    <br />
                    刑侦支队
                  </span>
                </div>
              </div>
            </div>

          </div>

          {/* 通话底部：默认自由开口对质输入 + 可按需切出快捷选项 */}
          {!outcome ? (
            <div className="flex-none border-t border-white/10 bg-black/[0.45]">
              {showOptions ? (
                <div className="fade-up space-y-1.5 border-b border-white/10 px-2.5 py-2">
                  <div className="flex items-center justify-between">
                    <span className="p-tiny font-bold text-[#FCA5A5]">快捷选项（不想打字可直接点）</span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowOptions(false);
                        window.setTimeout(() => inputRef.current?.focus(), 60);
                      }}
                      className="p-tiny inline-flex items-center gap-1 rounded border border-white/20 bg-white/10 px-1.5 py-0.5 text-white/80"
                    >
                      <Keyboard size={10} />
                      改回打字
                    </button>
                  </div>
                  <button
                    type="button"
                    className="phone-btn bg-gradient-to-b from-[#1FA855] to-[#14743B] text-white shadow-[0_4px_12px_-6px_rgba(21,128,61,0.9)]"
                    onClick={() => onChoose('hangup')}
                  >
                    <PhoneOff size={14} />
                    识破假公文，立刻挂断
                  </button>
                  <button
                    type="button"
                    className="phone-btn border border-[#F87171]/40 bg-[#7F1D1D]/70 text-[#FECACA]"
                    onClick={() => onChoose('share')}
                  >
                    <ShieldAlert size={13} />
                    害怕坐牢，立刻开启屏幕共享配合清查
                  </button>
                </div>
              ) : null}

              <form onSubmit={handleCallSpeak} className="px-2 pb-4 pt-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setShowOptions((v) => !v)}
                    className={`p-tiny flex h-[34px] flex-none items-center gap-1 whitespace-nowrap rounded-[5px] border px-1.5 font-bold transition-colors ${
                      showOptions
                        ? 'border-[#F87171] bg-[#C81E1E] text-white'
                        : 'border-white/25 bg-white/10 text-white/90 hover:bg-white/20'
                    }`}
                    aria-expanded={showOptions}
                  >
                    <ListChecks size={13} strokeWidth={2.5} />
                    选项
                  </button>
                  <VoiceMicButton
                    dark
                    disabled={replying}
                    presets={[
                      '我挂断打 110 核实真假！',
                      '公检法根本没有安全账户！',
                      '你警号多少？我去派出所当面核实',
                    ]}
                    onResult={(spoken, autoSend) => {
                      if (autoSend) submitCallSpeak(spoken);
                      else setDraft(spoken);
                    }}
                  />
                  <input
                    ref={inputRef}
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    disabled={replying}
                    placeholder="回张警官（如打110核实）…"
                    className="p-sm min-w-0 flex-1 rounded-[5px] border border-white/20 bg-white/10 px-2.5 py-1.5 text-white outline-none placeholder:text-white/45 focus:border-[#4ADE80]"
                    aria-label="输入对假警官说的话"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim() || replying}
                    className="p-tiny flex h-[34px] flex-none items-center gap-1 whitespace-nowrap rounded-[5px] bg-[#1FA855] px-2.5 font-bold text-white disabled:opacity-40"
                    aria-label="发送回应"
                  >
                    <Send size={12} strokeWidth={2.6} />
                    回话
                  </button>
                </div>
                <p className="p-tiny mt-1 text-center text-white/45">
                  可点公文黄底找 3 处破绽，或在下方回话 / 点「选项」决策
                </p>
              </form>
            </div>
          ) : (
            <div className="flex-none px-3 pb-5 pt-2">
              <button
                type="button"
                className="phone-btn border border-white/20 bg-white/10 text-white/[0.85]"
                onClick={() => onChoose('dial')}
              >
                <Mic size={13} />
                挂断后拨 110 / 96110 报备
              </button>
            </div>
          )}
        </div>
      )}

      {/* 破绽提示 toast */}
      <AnimatePresence>
        {toast ? (
          <div className="fade-up absolute inset-x-2.5 bottom-[104px] z-30 rounded-[4px] border border-[#FCA5A5]/[0.45] bg-[#450A0A]/95 px-2.5 py-2 shadow-lg">
            <p className="p-tiny leading-relaxed text-[#FEE2E2]">{toast}</p>
          </div>
        ) : null}
      </AnimatePresence>

      {/* 中招 / 识破结局遮罩 */}
      <AnimatePresence>
        {outcome?.kind === 'caught' ? (
          <div
            className="fade-in absolute inset-0 z-40 flex flex-col items-center justify-center px-4 text-center"
            style={{ background: 'linear-gradient(170deg,#C81E1E,#7A0B0B)' }}
          >
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full border-2 border-white/60">
              <ShieldAlert size={24} />
            </div>
            <p className="p-sm tracking-[0.15em] text-white/80">屏幕正被远程控制</p>
            <p className="p-lg mt-1 font-black">银行验证码已泄露</p>
            <div className="mt-3 w-full space-y-1 rounded border border-white/30 bg-black/20 px-2.5 py-2 text-left">
              <p className="p-tiny">21:04 尾号 6682 转出 ¥48,000</p>
              <p className="p-tiny">21:05 尾号 6682 转出 ¥32,000</p>
              <p className="p-tiny">21:06 信用卡预借现金 ¥18,000</p>
            </div>
            <p className="p-tiny mt-3 leading-relaxed text-white/[0.85]">
              立刻断网、关机、挂失银行卡，
              <br />
              并拨打 110 说明「已开启屏幕共享」。
            </p>
          </div>
        ) : null}
      </AnimatePresence>

      {outcome && outcome.kind !== 'caught' ? (
        <div
          className="fade-in pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center px-4 text-center backdrop-blur-sm"
          style={{ background: 'linear-gradient(168deg,rgba(20,83,45,0.94),rgba(5,46,22,0.97))' }}
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#4ADE80] bg-[#14532D]/60 text-[#4ADE80]">
            <Check size={24} strokeWidth={3} />
          </div>
          <p className="p-base mt-2 font-bold text-[#DCFCE7]">通话已挂断</p>
          <p className="p-tiny mt-1 max-w-[240px] leading-relaxed text-[#A7F3D0]">
            号码已标记为诈骗电话。
            <br />
            下一步：拨 110 / 96110 报备，别让下一个人上当。
          </p>
        </div>
      ) : null}
    </div>
  );
}
