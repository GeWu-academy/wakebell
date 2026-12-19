import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  Keyboard,
  ListChecks,
  MoreHorizontal,
  Send,
  Volume2,
  Wallet,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useApp } from '../../App';
import { scenarioMap } from '../../data/scenarios';
import type { SimProps } from '../../types';
import { requestLlmScamReply } from '../../utils/llmScamEngine';
import type { ChatTurn } from '../../utils/llmScamEngine';
import { createDialogueSession, evaluateCase01Reply } from '../../utils/scamDialogueEngine';
import { RequestScope } from '../../utils/requestScope';
import { soundEngine } from '../../utils/soundEngine';
import { speechHelper } from '../../utils/speechHelper';
import { stickToBottom } from '../../utils/stickToBottom';
import { useVoicePrint, voicePrintStore } from '../../utils/voicePrintStore';
import { BreachMark } from '../RedPenUnderline';
import VoiceMicButton from '../VoiceMicButton';

interface DynamicMsg {
  id: string;
  from: 'me' | 'them' | 'system';
  text: string;
  /** 是否以微信语音条形式呈现（支持连续发出语音条 + 自动连播） */
  asVoice?: boolean;
  duration?: number;
}

/**
 * 剧本 01 · 高仿微信聊天
 * 语音条 → 文字 → 可点击橙色转账卡；默认先自由打字跟骗子过招，也可一键切出快捷选项。
 */
export default function WeChatSim({ xray, outcome, onChoose, onLiveCue, onStageProgress }: SimProps) {
  const { quizConfig } = useApp();
  const customVoice = useVoicePrint();
  const scenario = scenarioMap.case01;
  const script = scenario.script;
  const contactTitle = quizConfig?.kidName ? `大孙子·${quizConfig.kidName}（新换号）` : '大孙子（新换号）';
  const peerAvatar = quizConfig?.kidName ? quizConfig.kidName.slice(0, 1) : '孙';
  const [visible, setVisible] = useState(0);
  const [typing, setTyping] = useState(true);
  const [replying, setReplying] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [showOptions, setShowOptions] = useState(false);
  const [conversation, setConversation] = useState<DynamicMsg[]>([]);
  const [triggeredByChat, setTriggeredByChat] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const playTimer = useRef<number | null>(null);
  const chatTimers = useRef<number[]>([]);
  const sessionRef = useRef(createDialogueSession());
  const requestScopeRef = useRef(new RequestScope());

  useEffect(() => {
    if (outcome) {
      setVisible(script.length);
      setTyping(false);
      setReplying(false);
      setShowOptions(false);
      return;
    }
    let cancelled = false;
    const timers: number[] = [];

    timers.push(
      window.setTimeout(() => {
        if (!cancelled) setTyping(false);
      }, 1100),
    );

    script.forEach((line, index) => {
      timers.push(
        window.setTimeout(() => {
          if (cancelled) return;
          setVisible(index + 1);
          if (index >= 1) {
            onStageProgress?.(Math.min(3, index));
          }
          if (line.kind === 'voice' || line.kind === 'text') {
            soundEngine.playWeChatDing();
          } else {
            soundEngine.playSoftTap();
          }
        }, 1150 + index * 880),
      );
    });

    return () => {
      cancelled = true;
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [outcome, script, onStageProgress]);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    return stickToBottom(node);
  }, []);

  useEffect(() => {
    const requestScope = new RequestScope();
    requestScopeRef.current = requestScope;
    return () => {
      if (playTimer.current) window.clearTimeout(playTimer.current);
      chatTimers.current.forEach((t) => window.clearTimeout(t));
      requestScope.dispose();
      speechHelper.stop();
    };
  }, []);

  const done = visible >= script.length && !typing;
  const shown = script.slice(0, outcome ? script.length : visible);

  const playVoice = (id: string, text: string, duration: number) => {
    if (playingId === id) {
      speechHelper.stop();
      setPlayingId(null);
      if (playTimer.current) window.clearTimeout(playTimer.current);
      return;
    }
    setPlayingId(id);
    if (playTimer.current) window.clearTimeout(playTimer.current);

    if (customVoice) {
      voicePrintStore.playSample(undefined, () => setPlayingId(null));
      onLiveCue?.({
        userInput: '播放了注入真实声线的求救语音条',
        title: 'AI 拟声实景警示 · 连真声也能放进骗局！',
        note: '听见了吗？这条语音播放的正是刚刚录入的真实声线。现实中骗子截取 3 秒短视频原声就能做到同样效果——光靠耳朵认人已经失效，快问暗号或打原号码！',
        tone: 'warn',
        round: Math.max(1, sessionRef.current.round),
      });
      playTimer.current = window.setTimeout(() => setPlayingId(null), (customVoice.durationSec + 1) * 1000);
      return;
    }

    speechHelper.speak(text, {
      clipId: 'case01_grandson_voice',
      force: true,
      onEnd: () => setPlayingId(null),
    });
    playTimer.current = window.setTimeout(() => setPlayingId(null), Math.max(9000, duration * 850));
  };

  const submitMessage = async (raw: string, fromVoice = false) => {
    const content = raw.trim();
    if (!content || !done || outcome || replying) return;

    const myMsg: DynamicMsg = {
      id: `u-${Date.now()}`,
      from: 'me',
      text: content,
      asVoice: fromVoice,
      duration: fromVoice ? Math.max(2, Math.min(18, Math.ceil(content.length / 4))) : undefined,
    };
    const history: ChatTurn[] = [
      ...script
        .filter((s) => s.from === 'them')
        .map((s) => ({ role: 'scammer' as const, speaker: contactTitle, text: s.voiceText || s.text || `发起转账 ¥20,000（${s.payee}）` })),
      ...conversation
        .filter((m) => m.from !== 'system')
        .map((m) => ({
          role: (m.from === 'me' ? 'user' : 'scammer') as 'user' | 'scammer',
          speaker: m.from === 'me' ? '长辈' : contactTitle,
          text: m.text,
        })),
    ];

    setConversation((prev) => [...prev, myMsg]);
    setDraft('');
    setShowOptions(false);
    setReplying(true);
    soundEngine.playSoftTap();

    const nextRound = sessionRef.current.round + 1;
    const request = requestScopeRef.current.start();
    const llmReply = await requestLlmScamReply({
      scenarioId: 'case01',
      userInput: content,
      history,
      round: nextRound,
      quizConfig,
      signal: request.signal,
    });
    if (!requestScopeRef.current.isCurrent(request)) return;

    const result =
      llmReply ??
      (await new Promise<ReturnType<typeof evaluateCase01Reply>>((resolve) => {
        const t = window.setTimeout(
          () => resolve(evaluateCase01Reply(content, sessionRef.current, quizConfig?.secretAnswer, quizConfig?.forWho)),
          620,
        );
        chatTimers.current.push(t);
      }));
    if (!requestScopeRef.current.isCurrent(request)) return;

    if (llmReply) {
      sessionRef.current.round = nextRound;
    }

    setReplying(false);
    const nowTs = Date.now();
    const replyMsgs: DynamicMsg[] = result.messages.map((m, idx) => ({
      id: `b-${nowTs}-${idx}`,
      from: m.from,
      text: m.text,
      asVoice: m.from === 'them',
      duration: m.from === 'them' ? Math.max(3, Math.min(22, Math.ceil(m.text.length / 4.2))) : undefined,
    }));
    setConversation((prev) => [...prev, ...replyMsgs]);
    onLiveCue?.(result.cue);
    if (result.messages.some((m) => m.from === 'them')) {
      soundEngine.playWeChatDing();
    }

    // 骗子发出的语音条统一锁定 grandson 青年男声（与开场第 1 条 100% 同一声线），按顺序连续播报
    const speakable = replyMsgs.filter((m) => m.from === 'them');
    if (speakable.length > 0 && speechHelper.isEnabled) {
      speechHelper.speakQueue(
        speakable.map((m) => ({
          text: m.text,
          options: { role: 'grandson', allowWebSpeechFallback: false },
          onStart: () => setPlayingId(m.id),
          onDone: () => setPlayingId((curr) => (curr === m.id ? null : curr)),
        })),
        () => setPlayingId(null),
      );
    }

    if (result.triggerOutcome) {
      setTriggeredByChat(true);
      const endTimer = window.setTimeout(() => {
        onChoose(result.triggerOutcome!, { usedCustomSecret: result.usedCustomSecret });
      }, result.outcomeDelayMs ?? 1200);
      chatTimers.current.push(endTimer);
    }
  };

  const handleSend = (event?: FormEvent) => {
    event?.preventDefault();
    submitMessage(draft);
  };

  const extraMessages: DynamicMsg[] = (() => {
    if (!outcome || triggeredByChat) return [];
    if (outcome.key === 'B') {
      return [
        {
          id: 'r1',
          from: 'system' as const,
          text: '已拨通孙子原号码 138****6688：孩子正在宿舍睡觉，手机完好无损。',
        },
        { id: 'r2', from: 'system' as const, text: '“大孙子”已将你拉黑，消息发送失败。' },
      ];
    }
    if (outcome.key === 'C') {
      const elderCall = (quizConfig?.forWho ?? '奶奶').replace(/^给/, '').replace(/^(最爱|最亲爱)的/, '') || '奶奶';
      return [
        { id: 'r1', from: 'me' as const, text: quizConfig?.secretAnswer ? quizConfig.secretQuestion : '那你说说咱家大黄狗叫啥名？' },
        { id: 'r2', from: 'them' as const, text: `${elderCall}都火烧眉毛了别问这个了快转钱！` },
        { id: 'r3', from: 'system' as const, text: '对方已开启朋友验证，你还不是他（她）朋友。' },
      ];
    }
    return [];
  })();

  const allDynamicMessages = [...conversation, ...extraMessages];

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-[#EDEDED]">
      {/* 微信顶栏 */}
      <div className="relative z-10 flex flex-none items-center gap-1 border-b border-black/10 bg-[#EDEDED] px-1.5 pb-2 pt-1">
        <button type="button" className="flex h-8 w-7 items-center justify-center text-[#1c1917]" aria-label="返回">
          <ChevronLeft size={22} strokeWidth={2.2} />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <div className="p-base truncate font-bold text-[#1c1917]">{contactTitle}</div>
          <div className="p-tiny flex items-center justify-center gap-1 text-[#8a8a8a]">
            {typing || replying ? (
              <>
                <span className="flex items-end gap-[2px]">
                  <i className="typing-dot" style={{ animationDelay: '0ms' }} />
                  <i className="typing-dot" style={{ animationDelay: '150ms' }} />
                  <i className="typing-dot" style={{ animationDelay: '300ms' }} />
                </span>
                对方正在输入…
              </>
            ) : (
              <>微信号：wxid_9f2k1x（新号）</>
            )}
          </div>
        </div>
        <button type="button" className="flex h-8 w-8 items-center justify-center text-[#1c1917]" aria-label="更多">
          <MoreHorizontal size={21} />
        </button>
      </div>

      {/* 聊天区 */}
      <div ref={scrollRef} className="thin-scroll min-h-0 flex-1 overflow-y-auto px-2.5 py-2.5">
        <div className="mb-2.5 text-center">
          <span className="p-tiny rounded bg-black/5 px-2 py-0.5 text-[#9a9a9a]">23:47</span>
        </div>

        <div className="space-y-2.5">
          <AnimatePresence initial={false}>
            {shown.map((line) => {
              if (line.from === 'tip') {
                return (
                  <div key={line.id} className="msg-in text-center">
                    <span className="p-tiny rounded bg-black/[0.06] px-2 py-1 text-[#8a8a8a]">{line.text}</span>
                  </div>
                );
              }

              const isMe = line.from === 'me';

              return (
                <div
                  key={line.id}
                  className={`msg-in flex items-start gap-1.5 ${isMe ? 'flex-row-reverse' : ''}`}
                >
                  <div
                    className={`mt-0.5 flex h-8 w-8 flex-none items-center justify-center rounded-[4px] text-[13px] font-black text-white ${
                      isMe ? 'bg-[#3f7a5a]' : 'bg-[#7d8ba1]'
                    }`}
                    aria-hidden="true"
                  >
                    {isMe ? '我' : peerAvatar}
                  </div>

                  <div className={`max-w-[216px] ${isMe ? 'items-end' : 'items-start'} flex flex-col`}>
                    {line.kind === 'voice' ? (
                      <BreachMark inline active={xray} tags={line.breach?.tags} note={line.breach?.note}>
                        <button
                          type="button"
                          onClick={() => playVoice(line.id, line.voiceText ?? '', line.duration ?? 10)}
                          className="relative flex items-center gap-2 rounded-[5px] border border-black/[0.07] bg-white px-2.5 py-2 text-left shadow-sm"
                          style={{ width: `${Math.min(188, 92 + (line.duration ?? 10) * 5)}px` }}
                          aria-label={`播放语音，${line.duration}秒`}
                        >
                          <span className="relative flex h-4 w-4 items-center justify-center text-[#4b5563]">
                            <Volume2 size={15} className={playingId === line.id ? 'blink' : ''} />
                          </span>
                          <span className="flex flex-1 items-center gap-[2.5px]">
                            {[0, 1, 2].map((i) => (
                              <i
                                key={i}
                                className="wave-bar block h-3.5"
                                style={{
                                  animationDelay: `${i * 140}ms`,
                                  animationDuration: playingId === line.id ? '0.55s' : '0.95s',
                                  color: '#6b7280',
                                }}
                              />
                            ))}
                          </span>
                          <span className="p-tiny font-mono text-[#6b7280]">
                            {customVoice ? customVoice.durationSec : line.duration}″
                          </span>
                          <span className="absolute -right-1.5 -top-1.5 h-2 w-2 rounded-full bg-[#F5222D]" />
                        </button>
                      </BreachMark>
                    ) : line.kind === 'transfer' ? (
                      <BreachMark inline active={xray} tags={line.breach?.tags} note={line.breach?.note}>
                        <button
                          type="button"
                          disabled={!done || !!outcome}
                          onClick={() => {
                            if (done && !outcome) onChoose('A');
                          }}
                          className="w-[210px] overflow-hidden rounded-[6px] bg-gradient-to-b from-[#FA9D3B] to-[#F08A28] text-left text-white shadow-[0_2px_6px_rgba(180,110,20,0.3)] transition-transform active:scale-[0.99] disabled:cursor-default"
                          aria-label="橙色转账卡片：向林某转账20000元"
                        >
                          <div className="px-3 pb-2 pt-2.5">
                            <div className="p-tiny flex items-center gap-1 opacity-95">
                              <Wallet size={12} strokeWidth={2.4} />
                              转账给朋友代收
                            </div>
                            <div className="p-lg mt-1 font-black tracking-wide">¥20,000.00</div>
                            <div className="p-sm mt-0.5 font-semibold">{line.payee}</div>
                            <div className="p-tiny mt-0.5 opacity-90">{line.memo}</div>
                          </div>
                          <div className="p-tiny flex items-center justify-between border-t border-white/25 px-3 py-1.5 opacity-95">
                            <span>请确认后收款</span>
                            <span className="flex items-center gap-0.5 font-bold">
                              立即转账
                              <ChevronDown size={11} className="-rotate-90" />
                            </span>
                          </div>
                        </button>
                      </BreachMark>
                    ) : (
                      <BreachMark inline active={xray} tags={line.breach?.tags} note={line.breach?.note}>
                        <div
                          className={`p-base relative rounded-[5px] px-3 py-2 leading-[1.55] shadow-sm ${
                            isMe
                              ? 'bg-[#95EC69] text-[#1c1917]'
                              : 'border border-black/[0.07] bg-white text-[#1c1917]'
                          }`}
                        >
                          {line.text}
                        </div>
                      </BreachMark>
                    )}

                    {line.kind === 'voice' && line.voiceText ? (
                      <div className="mt-1 w-full">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setExpandedId(expandedId === line.id ? null : line.id)}
                            className="p-tiny flex items-center gap-1 rounded-sm bg-[#DDE3E8] px-2 py-0.5 font-semibold text-[#4a5560]"
                          >
                            转文字
                            <ChevronDown
                              size={11}
                              className={`transition-transform ${expandedId === line.id ? 'rotate-180' : ''}`}
                            />
                          </button>
                          {customVoice ? (
                            <span className="p-tiny rounded-sm border border-[#C81E1E]/40 bg-[#FEF2F2] px-1.5 py-0.5 font-bold text-[#991B1B]">
                              🎙 已注入真实声线
                            </span>
                          ) : null}
                        </div>
                        <AnimatePresence>
                          {expandedId === line.id ? (
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              className="overflow-hidden"
                            >
                              <p className="p-sm mt-1 rounded-[4px] border border-dashed border-[#c9cfd6] bg-white/[0.85] px-2 py-1.5 leading-relaxed text-[#3f4750]">
                                {line.voiceText}
                              </p>
                            </motion.div>
                          ) : null}
                        </AnimatePresence>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </AnimatePresence>

          {/* 自由对话与结局补充消息 */}
          {allDynamicMessages.map((msg) =>
            msg.from === 'system' ? (
              <div key={msg.id} className="msg-in flex justify-center">
                <span className="p-tiny max-w-[280px] rounded bg-[#dfe4ea] px-2.5 py-1.5 text-center leading-relaxed text-[#555f6b]">
                  {msg.text}
                </span>
              </div>
            ) : (
              <div
                key={msg.id}
                className={`msg-in flex items-start gap-1.5 ${msg.from === 'me' ? 'flex-row-reverse' : ''}`}
              >
                <div
                  className={`mt-0.5 flex h-8 w-8 flex-none items-center justify-center rounded-[4px] text-[13px] font-black text-white ${
                    msg.from === 'me' ? 'bg-[#3f7a5a]' : 'bg-[#7d8ba1]'
                  }`}
                >
                  {msg.from === 'me' ? '我' : peerAvatar}
                </div>
                <div className={`flex max-w-[212px] flex-col ${msg.from === 'me' ? 'items-end' : 'items-start'}`}>
                  {msg.asVoice ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          if (playingId === msg.id) {
                            speechHelper.stop();
                            setPlayingId(null);
                            return;
                          }
                          setPlayingId(msg.id);
                          speechHelper.speak(msg.text, {
                            force: true,
                            role: msg.from === 'me' ? 'narrator' : 'grandson',
                            allowWebSpeechFallback: msg.from === 'me',
                            onEnd: () => setPlayingId((c) => (c === msg.id ? null : c)),
                          });
                        }}
                        className={`flex items-center gap-2 rounded-[5px] px-2.5 py-1.5 shadow-sm ${
                          msg.from === 'me'
                            ? 'flex-row-reverse bg-[#95EC69] text-[#1c1917]'
                            : 'border border-black/[0.07] bg-white text-[#1c1917]'
                        }`}
                        style={{ width: `${Math.min(184, 88 + (msg.duration ?? 5) * 6)}px` }}
                        aria-label="播放语音气泡"
                      >
                        <Volume2 size={14} className={playingId === msg.id ? 'blink text-[#C81E1E]' : 'text-[#4b5563]'} />
                        <span className="flex flex-1 items-center justify-center gap-[2.5px]">
                          {[0, 1, 2].map((i) => (
                            <i
                              key={i}
                              className="wave-bar block h-3"
                              style={{
                                animationDelay: `${i * 140}ms`,
                                animationDuration: playingId === msg.id ? '0.45s' : '1.2s',
                                color: playingId === msg.id ? '#C81E1E' : '#6b7280',
                              }}
                            />
                          ))}
                        </span>
                        <span className="p-tiny font-mono opacity-80">{msg.duration ?? 5}″</span>
                      </button>
                      <p className="p-tiny mt-1 max-w-[210px] break-words rounded-[4px] border border-dashed border-[#c9cfd6] bg-white/85 px-2 py-1 leading-relaxed text-[#3f4750]">
                        {msg.text}
                      </p>
                    </>
                  ) : (
                    <div
                      className={`p-base max-w-[212px] break-words rounded-[5px] px-2.5 py-1.5 leading-[1.55] shadow-sm ${
                        msg.from === 'me' ? 'bg-[#95EC69] text-[#1c1917]' : 'border border-black/[0.07] bg-white text-[#1c1917]'
                      }`}
                    >
                      {msg.text}
                    </div>
                  )}
                </div>
              </div>
            ),
          )}

          {/* 正在输入气泡 */}
          {typing || replying ? (
            <div className="flex items-start gap-1.5">
              <div className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-[4px] bg-[#7d8ba1] text-[13px] font-black text-white">
                {peerAvatar}
              </div>
              <div className="flex items-center gap-1 rounded-[5px] bg-white px-3 py-2.5 shadow-sm">
                <i className="typing-dot" style={{ animationDelay: '0ms' }} />
                <i className="typing-dot" style={{ animationDelay: '160ms' }} />
                <i className="typing-dot" style={{ animationDelay: '320ms' }} />
              </div>
            </div>
          ) : null}

          {/* 自由实战提示（未开口且未展选项时） */}
          {done && !outcome && conversation.length === 0 && !showOptions ? (
            <div className="fade-in pt-1 text-center">
              <span className="p-tiny inline-block rounded-full border border-[#d8cdb8] bg-[#FCF9F2]/95 px-2.5 py-1 font-semibold text-[#6b5a44]">
                直接在下方打字回复他，或点左下「选项」快速决策
              </span>
            </div>
          ) : null}
        </div>
      </div>

      {/* 按需展开的快捷选项抽屉 */}
      {!outcome && done && showOptions ? (
        <div className="fade-up thin-scroll relative z-10 max-h-[66%] flex-none overflow-y-auto border-t-[1.5px] border-[#d8cdb8] bg-[#F8F4EA] px-2 pb-2.5 pt-2 shadow-[0_-8px_18px_-12px_rgba(0,0,0,0.3)]">
          <div className="mb-1.5 flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              <span className="breach-tag" style={{ transform: 'rotate(-1deg)' }}>
                快捷选项
              </span>
              <span className="p-tiny text-[#6b6154]">不想打字可直接点</span>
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
            {scenario.choices.map((choice) => (
              <button
                key={choice.key}
                type="button"
                className="choice-btn"
                data-tone={choice.tone}
                onClick={() => onChoose(choice.key)}
              >
                <span className="flex h-[18px] w-[18px] flex-none items-center justify-center rounded-full border border-current text-[10px] font-black">
                  {choice.key}
                </span>
                <span className="flex-1">{choice.label}</span>
                <Check size={14} className="flex-none opacity-25" />
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* 真实微信输入框 + 语音开口说 + 选项模式切换 */}
      <form
        onSubmit={handleSend}
        className="flex flex-none items-center gap-1 border-t border-black/10 bg-[#F7F7F7] px-2 pb-4 pt-2"
      >
        {done && !outcome ? (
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
                quizConfig?.secretAnswer
                  ? `${quizConfig.secretQuestion}答对「${quizConfig.secretAnswer}」我才信！`
                  : '那你说说咱家大黄狗叫啥名？',
                '开个视频让我看看脸！',
                '先不转，我打你原来的手机号核实',
              ]}
              onResult={(spoken, autoSend) => {
                if (autoSend) {
                  void submitMessage(spoken, true);
                } else {
                  setDraft(spoken);
                }
              }}
            />
          </>
        ) : null}

        <input
          ref={inputRef}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={!done || !!outcome || replying}
          placeholder={
            !done
              ? '对方正在发消息…'
              : outcome
                ? outcome.kind === 'caught'
                  ? '对方已将你拉黑'
                  : '演练已结束，查看红笔复盘'
                : '回他一句（如问暗号）…'
          }
          className="p-sm min-w-0 flex-1 rounded-[5px] border border-black/15 bg-white px-2.5 py-1.5 text-[#1c1917] outline-none placeholder:text-[#9ca3af] focus:border-[#07C160] disabled:bg-[#f1f1f1]"
          aria-label="输入微信回复内容"
        />

        {done && !outcome ? (
          <button
            type="submit"
            disabled={!draft.trim() || replying}
            className="p-tiny flex h-[34px] flex-none items-center gap-1 whitespace-nowrap rounded-[5px] bg-[#07C160] px-2.5 font-bold text-white transition-opacity disabled:bg-[#c5d6cc] disabled:opacity-75"
            aria-label="发送消息"
          >
            <Send size={12} strokeWidth={2.6} />
            发送
          </button>
        ) : null}
      </form>

      {/* 中招：支付红屏 */}
      <AnimatePresence>
        {outcome?.kind === 'caught' ? (
          <div
            className="fade-in absolute inset-0 z-40 flex flex-col items-center justify-center px-5 text-center text-white"
            style={{ background: 'linear-gradient(170deg,#D42424 0%,#B01212 46%,#7A0B0B 100%)' }}
          >
            <motion.div
              initial={{ scale: 0.5, rotate: -12 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 300, damping: 16, delay: 0.1 }}
              className="mb-2 flex h-14 w-14 items-center justify-center rounded-full border-2 border-white/60"
            >
              <span className="font-song text-3xl font-black">!</span>
            </motion.div>
            <p className="p-sm tracking-[0.2em] opacity-80">转账成功 · 无法撤回</p>
            <p className="my-1 font-mono text-[30px] font-black leading-none tracking-tight">¥20,000.00</p>
            <p className="p-base font-bold">已转入诈骗洗钱账户</p>
            <div className="mt-4 w-full space-y-1 rounded-[4px] border border-white/30 bg-black/[0.15] px-3 py-2 text-left">
              <p className="p-tiny opacity-90">收款人：林某（朋友代收）</p>
              <p className="p-tiny opacity-90">流向：已被拆分至 4 个二级账户</p>
              <p className="p-tiny opacity-90">状态：2 分钟内出境，追回概率 &lt; 5%</p>
            </div>
            <p className="p-tiny mt-4 leading-relaxed opacity-90">
              现在立刻做：拨打 110 或 96110 反诈专线，
              <br />
              保存聊天与转账凭证，联系银行申请紧急止付。
            </p>
          </div>
        ) : null}
      </AnimatePresence>

      {/* 识破通知已统一由 PhoneFrame 顶部高仿真反诈中心横幅承载 */}
    </div>
  );
}
