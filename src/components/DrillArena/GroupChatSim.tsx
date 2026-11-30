import { AnimatePresence } from 'framer-motion';
import { Check, ChevronLeft, Keyboard, ListChecks, MoreHorizontal, Send, SkipForward } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { scenarioMap } from '../../data/scenarios';
import type { SimProps } from '../../types';
import { requestLlmScamReply } from '../../utils/llmScamEngine';
import type { ChatTurn } from '../../utils/llmScamEngine';
import { createDialogueSession, evaluateCase04Reply } from '../../utils/scamDialogueEngine';
import { RequestScope } from '../../utils/requestScope';
import { soundEngine } from '../../utils/soundEngine';
import { speechHelper } from '../../utils/speechHelper';
import { stickToBottom } from '../../utils/stickToBottom';
import { BreachMark } from '../RedPenUnderline';
import VoiceMicButton from '../VoiceMicButton';

interface GroupDynamicMsg {
  id: string;
  from: 'me' | 'them' | 'system';
  name?: string;
  avatar?: string;
  shill?: boolean;
  text: string;
}

/**
 * 剧本 04 · 32 人养生群「托儿围攻」
 * 消息逐条刷屏 → 默认自己在群里发言对线（也可切出快捷选项） → 结局后一键揭穿托儿面具。
 */
export default function GroupChatSim({ xray, outcome, onChoose, onLiveCue, onStageProgress }: SimProps) {
  const scenario = scenarioMap.case04;
  const script = scenario.script;
  const [revealed, setRevealed] = useState(0);
  const [skipped, setSkipped] = useState(false);
  const [masked, setMasked] = useState(false);
  const [draft, setDraft] = useState('');
  const [replying, setReplying] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [conversation, setConversation] = useState<GroupDynamicMsg[]>([]);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const stampTimers = useRef<number[]>([]);
  const chatTimers = useRef<number[]>([]);
  const sessionRef = useRef(createDialogueSession());
  const requestScopeRef = useRef(new RequestScope());

  /* 进入结局：自动揭开面具（0.6s 后） */
  useEffect(() => {
    if (!outcome) {
      setMasked(false);
      return;
    }
    setShowOptions(false);
    setReplying(false);
    const timer = window.setTimeout(() => {
      setMasked(true);
      soundEngine.playStampThud();
      stampTimers.current = [180, 340, 500, 660, 820].map((delay) =>
        window.setTimeout(() => soundEngine.playPuppetStamp(), delay),
      );
    }, 600);
    return () => {
      window.clearTimeout(timer);
      stampTimers.current.forEach((t) => window.clearTimeout(t));
      stampTimers.current = [];
    };
  }, [outcome, script.length]);

  /* 逐条刷屏 */
  useEffect(() => {
    if (outcome || skipped) return;
    let index = 0;
    const timer = window.setInterval(() => {
      index += 1;
      setRevealed(index);
      if (index === 2) onStageProgress?.(2);
      if (index >= script.length) {
        onStageProgress?.(3);
        window.clearInterval(timer);
      }
      soundEngine.playSoftTap();
    }, 850);
    return () => window.clearInterval(timer);
  }, [outcome, skipped, script.length, onStageProgress]);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    return stickToBottom(node);
  }, []);

  useEffect(() => {
    const requestScope = new RequestScope();
    requestScopeRef.current = requestScope;
    return () => {
      chatTimers.current.forEach((t) => window.clearTimeout(t));
      requestScope.dispose();
    };
  }, []);

  const skip = () => {
    setSkipped(true);
    onStageProgress?.(3);
    soundEngine.playWeChatDing();
  };

  const done = !!outcome || skipped || revealed >= script.length;
  const shown = script.slice(0, done ? script.length : revealed);

  const submitGroupMsg = async (raw: string) => {
    const content = raw.trim();
    if (!content || !done || outcome || replying) return;

    const history: ChatTurn[] = [
      ...script
        .filter((s) => s.text)
        .map((s) => ({ role: 'scammer' as const, speaker: s.name, text: s.text! })),
      ...conversation
        .filter((m) => m.from !== 'system')
        .map((m) => ({
          role: (m.from === 'me' ? 'user' : 'scammer') as 'user' | 'scammer',
          speaker: m.from === 'me' ? '群友(用户)' : m.name,
          text: m.text,
        })),
    ];

    const myMsg: GroupDynamicMsg = { id: `gu-${Date.now()}`, from: 'me', text: content };
    setConversation((prev) => [...prev, myMsg]);
    setDraft('');
    setShowOptions(false);
    setReplying(true);
    soundEngine.playSoftTap();

    const nextRound = sessionRef.current.round + 1;
    const request = requestScopeRef.current.start();
    const llmReply = await requestLlmScamReply({
      scenarioId: 'case04',
      userInput: content,
      history,
      round: nextRound,
      signal: request.signal,
    });
    if (!requestScopeRef.current.isCurrent(request)) return;

    const result =
      llmReply ??
      (await new Promise<ReturnType<typeof evaluateCase04Reply>>((resolve) => {
        const t = window.setTimeout(() => resolve(evaluateCase04Reply(content, sessionRef.current)), 620);
        chatTimers.current.push(t);
      }));
    if (!requestScopeRef.current.isCurrent(request)) return;

    if (llmReply) {
      sessionRef.current.round = nextRound;
    }

    setReplying(false);
    const replyMsgs: GroupDynamicMsg[] = result.messages.map((m, idx) => ({
      id: `gb-${Date.now()}-${idx}`,
      from: m.from,
      name: m.name,
      avatar: m.avatar,
      shill: m.shill,
      text: m.text,
    }));
    setConversation((prev) => [...prev, ...replyMsgs]);
    onLiveCue?.(result.cue);
    soundEngine.playWeChatDing();

    // 群聊托儿按各自固定真人神经声线依次顺序播报（林导师/张阿姨/老李头/王大姐/小陈各自独立固定声线）
    const speakable = replyMsgs.filter((m) => m.from === 'them');
    if (speakable.length > 0 && speechHelper.isEnabled) {
      const roleForShill = (name?: string) => {
        if (!name) return 'shill_chen' as const;
        if (name.includes('林')) return 'shill_lin' as const;
        if (name.includes('张')) return 'shill_zhang' as const;
        if (name.includes('李')) return 'shill_li' as const;
        if (name.includes('王')) return 'shill_wang' as const;
        return 'shill_chen' as const;
      };
      speechHelper.speakQueue(
        speakable.map((m) => ({
          text: m.text,
          options: { role: roleForShill(m.name), allowWebSpeechFallback: false },
        })),
      );
    }

    if (result.triggerOutcome) {
      const endTimer = window.setTimeout(() => {
        onChoose(result.triggerOutcome!);
      }, result.outcomeDelayMs ?? 1100);
      chatTimers.current.push(endTimer);
    }
  };

  const handleSend = (event?: FormEvent) => {
    event?.preventDefault();
    submitGroupMsg(draft);
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-[#EDEDED]">
      {/* 群头 */}
      <div className="relative z-10 flex flex-none items-center gap-1 border-b border-black/10 bg-[#EDEDED] px-1.5 pb-2 pt-1">
        <ChevronLeft size={21} className="text-[#1c1917]" />
        <div className="min-w-0 flex-1 text-center">
          <div className="p-base truncate font-bold text-[#1c1917]">
            {masked ? (
              <span className="text-[#B01212]">32 人的群，31 个都是托</span>
            ) : (
              <>
                银发康养内部福利群
                <span className="p-sm ml-1 font-normal text-[#8a8a8a]">(32)</span>
              </>
            )}
          </div>
          <div className="p-tiny text-[#8a8a8a]">
            {masked
              ? '已识破 · 本群为诈骗团伙排练现场'
              : replying
                ? '群里有成员正在输入…'
                : '林导师 · 小陈助理 · 张阿姨等 32 人'}
          </div>
        </div>
        <MoreHorizontal size={20} className="text-[#1c1917]" />
      </div>

      {/* 结局横幅 */}
      <AnimatePresence>
        {outcome ? (
          <div
            className={`fade-in flex-none px-2 py-1.5 ${
              outcome.kind === 'caught' ? 'bg-[#7F1D1D]' : 'bg-[#14532D]'
            }`}
          >
            <p className="p-tiny text-center font-bold leading-relaxed text-white">
              {outcome.kind === 'caught'
                ? '次日 App 无法打开 · 群已解散 · 本金 ¥50,000 血本无归'
                : '你已退群，并打电话拦住了准备投 8 万的邻居'}
            </p>
          </div>
        ) : null}
      </AnimatePresence>

      {/* 消息流 */}
      <div ref={scrollRef} className="thin-scroll min-h-0 flex-1 overflow-y-auto px-2 py-2">
        <div className="mb-2 text-center">
          <span className="p-tiny rounded bg-black/5 px-2 py-0.5 text-[#9a9a9a]">
            {masked ? '以下活跃账号均为同一团伙操作' : '群公告：欢迎新加入的家人，今晚有内部福利'}
          </span>
        </div>

        <div className="space-y-2.5">
          {shown.map((line, index) => (
            <div key={line.id} className="msg-in flex items-start gap-1.5">
              {/* 头像 + 面具 */}
              <div className="relative h-8 w-8 flex-none">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-[4px] text-[13px] font-black text-white ${
                    line.shill ? 'bg-[#8A7A62]' : 'bg-[#6B7C93]'
                  }`}
                >
                  {line.avatar}
                </div>
                <AnimatePresence>
                  {masked && line.shill ? (
                    <div className="puppet-mask flip-in rounded-[4px]" style={{ animationDelay: `${index * 70}ms` }}>
                      托
                    </div>
                  ) : null}
                </AnimatePresence>
              </div>

              <div className="min-w-0 flex-1">
                <div className="mb-0.5 flex items-center gap-1">
                  <span className="p-tiny text-[#8a8a8a]">{line.name}</span>
                  {masked && line.shill ? (
                    <span className="fade-in p-tiny flex-none whitespace-nowrap rounded-sm border border-[#C81E1E]/40 bg-[#FEE2E2] px-1 font-bold text-[#B01212]">
                      诈骗团伙托儿
                    </span>
                  ) : null}
                </div>

                {line.text ? (
                  <BreachMark
                    inline
                    active={xray}
                    tags={line.breach?.tags}
                    note={line.breach?.note}
                    className="max-w-full"
                  >
                    <div
                      className={`p-sm relative max-w-[194px] rounded-[5px] px-2.5 py-1.5 leading-[1.55] shadow-sm ${
                        masked && line.shill
                          ? 'border border-[#C81E1E]/[0.35] bg-[#FFF5F5] text-[#3f1d1d]'
                          : 'border border-black/[0.06] bg-white text-[#1c1917]'
                      }`}
                    >
                      {line.text}
                    </div>
                  </BreachMark>
                ) : null}

                {line.kind === 'receipt' ? (
                  <BreachMark
                    inline
                    active={xray}
                    tags={line.breach?.tags}
                    note={line.breach?.note}
                    className="max-w-full"
                  >
                    <div className="mt-1 w-[192px] overflow-hidden rounded-[4px] border border-[#E5E5E5] bg-white shadow-sm">
                      <div className="flex items-center gap-1 border-b border-[#F0F0F0] bg-[#FAFAFA] px-2 py-1">
                        <span className="flex h-3 w-3 items-center justify-center rounded-[2px] bg-[#07C160] text-[7px] font-black text-white">
                          微
                        </span>
                        <span className="p-tiny font-bold text-[#333]">微信零钱</span>
                        <span className="p-tiny ml-auto text-[#999]">到账通知</span>
                      </div>
                      <div className="px-2 py-1.5">
                        <p className="p-tiny text-[#888]">收益到账</p>
                        <p className="p-lg font-black text-[#07C160]">+3,800.00</p>
                        <p className="p-tiny text-[#999]">康养基金 · 第 3 期分红</p>
                      </div>
                      <div className="p-tiny flex justify-between border-t border-[#F0F0F0] px-2 py-1 text-[#AAA]">
                        <span>零钱余额</span>
                        <span>12,460.32</span>
                      </div>
                    </div>
                  </BreachMark>
                ) : null}

                {line.kind === 'card' ? (
                  <button
                    type="button"
                    disabled={!done || !!outcome}
                    onClick={() => {
                      if (done && !outcome) onChoose('join');
                    }}
                    className="mt-1 block w-[196px] overflow-hidden rounded-[4px] border border-[#E8C7C7] bg-gradient-to-b from-[#FFF6F6] to-[#FDECEC] text-left transition-transform active:scale-[0.99] disabled:cursor-default"
                    aria-label="康养宝内部版 App 抢购卡片"
                  >
                    <div className="bg-[#B01212] px-2 py-1">
                      <p className="p-tiny font-bold tracking-wide text-[#FFE9C9]">康养宝 · 内部版 App</p>
                    </div>
                    <div className="px-2 py-1.5">
                      <p className="p-sm font-black text-[#8B1A1A]">保本年化 36%</p>
                      <p className="p-tiny mt-0.5 text-[#8a6a5a]">最后 3 个名额 · 今日 24:00 关闭</p>
                      <div className="p-tiny mt-1.5 rounded-sm bg-[#C81E1E] py-1 text-center font-bold text-white">
                        立即下载抢购
                      </div>
                    </div>
                  </button>
                ) : null}
              </div>
            </div>
          ))}

          {/* 自由对话动态消息 */}
          {conversation.map((msg, idx) => {
            if (msg.from === 'system') {
              return (
                <div key={msg.id} className="msg-in flex justify-center">
                  <span className="p-tiny max-w-[270px] rounded bg-[#dfe4ea] px-2.5 py-1 text-center leading-relaxed text-[#555f6b]">
                    {msg.text}
                  </span>
                </div>
              );
            }
            if (msg.from === 'me') {
              return (
                <div key={msg.id} className="msg-in flex flex-row-reverse items-start gap-1.5">
                  <div className="flex h-8 w-8 flex-none items-center justify-center rounded-[4px] bg-[#3f7a5a] text-[13px] font-black text-white">
                    我
                  </div>
                  <div className="p-sm max-w-[194px] break-words rounded-[5px] bg-[#95EC69] px-2.5 py-1.5 leading-[1.55] text-[#1c1917] shadow-sm">
                    {msg.text}
                  </div>
                </div>
              );
            }
            return (
              <div key={msg.id} className="msg-in flex items-start gap-1.5">
                <div className="relative h-8 w-8 flex-none">
                  <div className="flex h-8 w-8 items-center justify-center rounded-[4px] bg-[#8A7A62] text-[13px] font-black text-white">
                    {msg.avatar ?? '托'}
                  </div>
                  {masked && msg.shill ? (
                    <div className="puppet-mask flip-in rounded-[4px]" style={{ animationDelay: `${idx * 60}ms` }}>
                      托
                    </div>
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="mb-0.5 flex items-center gap-1">
                    <span className="p-tiny text-[#8a8a8a]">{msg.name}</span>
                    {masked && msg.shill ? (
                      <span className="fade-in p-tiny flex-none whitespace-nowrap rounded-sm border border-[#C81E1E]/40 bg-[#FEE2E2] px-1 font-bold text-[#B01212]">
                        诈骗团伙托儿
                      </span>
                    ) : null}
                  </div>
                  <div
                    className={`p-sm max-w-[194px] break-words rounded-[5px] px-2.5 py-1.5 leading-[1.55] shadow-sm ${
                      masked && msg.shill
                        ? 'border border-[#C81E1E]/[0.35] bg-[#FFF5F5] text-[#3f1d1d]'
                        : 'border border-black/[0.06] bg-white text-[#1c1917]'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {!done && !outcome ? (
          <div className="mt-2 flex justify-center">
            <button
              type="button"
              onClick={skip}
              className="p-tiny flex items-center gap-1 rounded-full border border-[#b9a888] bg-[#F8F4EA] px-2.5 py-1 font-bold text-[#6b5a44]"
            >
              <SkipForward size={11} />
              跳过动画直接看全部
            </button>
          </div>
        ) : null}

        {done && !outcome && conversation.length === 0 && !showOptions ? (
          <div className="fade-in mt-2.5 text-center">
            <span className="p-tiny inline-block rounded-full border border-[#d8cdb8] bg-[#FCF9F2]/95 px-2.5 py-1 font-semibold text-[#6b5a44]">
              可在下方发消息质问他们，或点「选项」直接决策
            </span>
          </div>
        ) : null}
      </div>

      {/* 按需展开的快捷选项抽屉 */}
      {!outcome && done && showOptions ? (
        <div className="fade-up thin-scroll max-h-[66%] flex-none overflow-y-auto border-t-[1.5px] border-[#d8cdb8] bg-[#F8F4EA] px-2 pb-2.5 pt-2">
          <div className="mb-1.5 flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              <span className="breach-tag" style={{ transform: 'rotate(-1deg)' }}>
                快捷选项
              </span>
              <span className="p-tiny text-[#6b6154]">满屏都是托，选一个</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowOptions(false);
                window.setTimeout(() => inputRef.current?.focus(), 60);
              }}
              className="p-tiny inline-flex items-center gap-1 rounded-[3px] border border-[#c3b49c] bg-white px-1.5 py-0.5 font-bold text-[#6b5a44]"
            >
              <Keyboard size={11} />
              改回打字
            </button>
          </div>
          <div className="space-y-1.5">
            {scenario.choices.map((choice, index) => (
              <button
                key={choice.key}
                type="button"
                className="choice-btn"
                data-tone={choice.tone}
                onClick={() => onChoose(choice.key)}
              >
                <span className="flex h-[18px] w-[18px] flex-none items-center justify-center rounded-full border border-current text-[10px] font-black">
                  {String.fromCharCode(65 + index)}
                </span>
                <span className="flex-1">{choice.label}</span>
                <Check size={14} className="flex-none opacity-25" />
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* 底部：未出结局时为真实群聊输入框 + 选项开关；出结局后为一键揭面具 */}
      {!outcome ? (
        <form
          onSubmit={handleSend}
          className="flex flex-none items-center gap-1 border-t border-black/10 bg-[#F7F7F7] px-2 pb-4 pt-2"
        >
          {done ? (
            <>
              <button
                type="button"
                onClick={() => setShowOptions((v) => !v)}
                className={`p-tiny flex h-[34px] flex-none items-center gap-1 whitespace-nowrap rounded-[5px] border px-1.5 font-bold transition-colors ${
                  showOptions
                    ? 'border-[#C81E1E] bg-[#C81E1E] text-white'
                    : 'border-[#c3b49c] bg-[#FCF8EF] text-[#6b4c22] hover:border-[#B45309]'
                }`}
                aria-expanded={showOptions}
                title="不想打字？切换为快捷选项模式"
              >
                <ListChecks size={13} strokeWidth={2.5} />
                选项
              </button>
              <VoiceMicButton
                disabled={replying}
                presets={[
                  '你们有正规金融牌照吗？',
                  '你们 31 个人全是托，退群举报！',
                  '天上不会掉馅饼，我不投',
                ]}
                onResult={(spoken, autoSend) => {
                  if (autoSend) submitGroupMsg(spoken);
                  else setDraft(spoken);
                }}
              />
            </>
          ) : null}
          <input
            ref={inputRef}
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={!done || replying}
            placeholder={!done ? '群里正在刷屏…' : '群里回一句（如查牌照）…'}
            className="p-sm min-w-0 flex-1 rounded-[5px] border border-black/15 bg-white px-2.5 py-1.5 text-[#1c1917] outline-none placeholder:text-[#9ca3af] focus:border-[#07C160] disabled:bg-[#f1f1f1]"
            aria-label="在群聊里输入发言"
          />
          {done ? (
            <button
              type="submit"
              disabled={!draft.trim() || replying}
              className="p-tiny flex h-[34px] flex-none items-center gap-1 whitespace-nowrap rounded-[5px] bg-[#07C160] px-2.5 font-bold text-white transition-opacity disabled:bg-[#c5d6cc] disabled:opacity-75"
              aria-label="发送群消息"
            >
              <Send size={12} strokeWidth={2.6} />
              发送
            </button>
          ) : null}
        </form>
      ) : (
        <div className="flex-none border-t-[1.5px] border-[#d8cdb8] bg-[#F8F4EA] px-2 pb-5 pt-2">
          <button
            type="button"
            onClick={() => {
              setMasked((v) => !v);
              soundEngine.playStampThud();
            }}
            className={`phone-btn tracking-wide ${
              masked
                ? 'border border-[#B01212]/[0.35] bg-white text-[#8B1A1A]'
                : 'bg-gradient-to-b from-[#C81E1E] to-[#9B1C1C] text-[#FFF3E0]'
            }`}
          >
            <span className="text-[14px]">🎭</span>
            {masked ? '收起面具 · 回到群聊' : '一键揭开群友面具'}
          </button>
          {masked ? (
            <p className="p-tiny mt-1 text-center leading-relaxed text-[#8B1A1A]">
              所有活跃账号，同一台手机在操作。
              <br />
              真正的群友，从头到尾一句话都没说。
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
