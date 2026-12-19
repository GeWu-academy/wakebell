import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, ChevronLeft, Keyboard, ListChecks, Lock, Search, Send, ShieldCheck, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { dissectUrl } from '../../data/scamRules';
import { scenarioMap } from '../../data/scenarios';
import type { SimProps, UrlSegment } from '../../types';
import { requestLlmScamReply } from '../../utils/llmScamEngine';
import type { ChatTurn } from '../../utils/llmScamEngine';
import { createDialogueSession, evaluateCase03Reply } from '../../utils/scamDialogueEngine';
import { RequestScope } from '../../utils/requestScope';
import { soundEngine } from '../../utils/soundEngine';
import { stickToBottom } from '../../utils/stickToBottom';
import { BreachMark, RedPenCircle } from '../RedPenUnderline';
import VoiceMicButton from '../VoiceMicButton';

const PHISH_URL = 'http://yibao-gov-cn.xyz/fix';

const RISK_BG: Record<UrlSegment['risk'], string> = {
  safe: 'bg-[#DCFCE7] text-[#14532D] border-[#86EFAC]',
  warning: 'bg-[#FEF3C7] text-[#78350F] border-[#FCD34D]',
  critical: 'bg-[#FEE2E2] text-[#7F1D1D] border-[#FCA5A5]',
};

interface SmsMsg {
  id: string;
  from: 'me' | 'them' | 'system';
  text: string;
}

/**
 * 剧本 03 · 短信 + 内置钓鱼浏览器
 * 默认先可自由回复短信或直接点蓝链进入钓鱼页，也可一键展开快捷选项。
 */
export default function SmsBrowserSim({ xray, outcome, onChoose, onLiveCue, onStageProgress }: SimProps) {
  const scenario = scenarioMap.case03;
  const [stage, setStage] = useState<'sms' | 'browser'>('sms');
  const [showDissect, setShowDissect] = useState(false);
  const [draft, setDraft] = useState('');
  const [showOptions, setShowOptions] = useState(false);
  const [replying, setReplying] = useState(false);
  const [smsReplies, setSmsReplies] = useState<SmsMsg[]>([]);
  const [codeSent, setCodeSent] = useState(false);

  const smsScrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const sessionRef = useRef(createDialogueSession());
  const requestScopeRef = useRef(new RequestScope());

  const report = useMemo(() => dissectUrl(PHISH_URL), []);

  useEffect(() => {
    const node = smsScrollRef.current;
    if (!node) return;
    return stickToBottom(node);
  }, [stage]);

  useEffect(() => {
    const requestScope = new RequestScope();
    requestScopeRef.current = requestScope;
    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      requestScope.dispose();
    };
  }, []);

  const openBrowser = () => {
    soundEngine.playPaperFlip();
    setShowOptions(false);
    setStage('browser');
    onStageProgress?.(2);
  };

  const submitSms = async (raw: string) => {
    const content = raw.trim();
    if (!content || outcome || replying) return;

    const history: ChatTurn[] = [
      { role: 'scammer', speaker: '1069医保短信', text: scenario.extra?.smsBody ?? '' },
      ...smsReplies
        .filter((m) => m.from !== 'system')
        .map((m) => ({
          role: (m.from === 'me' ? 'user' : 'scammer') as 'user' | 'scammer',
          text: m.text,
        })),
    ];

    setSmsReplies((prev) => [...prev, { id: `su-${Date.now()}`, from: 'me', text: content }]);
    setDraft('');
    setShowOptions(false);
    setReplying(true);
    soundEngine.playSoftTap();

    const nextRound = sessionRef.current.round + 1;
    const request = requestScopeRef.current.start();
    const llmReply = await requestLlmScamReply({
      scenarioId: 'case03',
      userInput: content,
      history,
      round: nextRound,
      signal: request.signal,
    });
    if (!requestScopeRef.current.isCurrent(request)) return;

    const result =
      llmReply ??
      (await new Promise<ReturnType<typeof evaluateCase03Reply>>((resolve) => {
        const t = window.setTimeout(() => resolve(evaluateCase03Reply(content, sessionRef.current)), 580);
        timersRef.current.push(t);
      }));
    if (!requestScopeRef.current.isCurrent(request)) return;

    if (llmReply) {
      sessionRef.current.round = nextRound;
    }

    setReplying(false);
    setSmsReplies((prev) => [
      ...prev,
      ...result.messages.map((m, i) => ({ id: `sb-${Date.now()}-${i}`, from: m.from, text: m.text })),
    ]);
    onLiveCue?.(result.cue);
    soundEngine.playWeChatDing();

    if (result.triggerOutcome) {
      const endTimer = window.setTimeout(() => {
        onChoose(result.triggerOutcome!);
      }, result.outcomeDelayMs ?? 1000);
      timersRef.current.push(endTimer);
    }
  };

  const handleSmsSend = (event?: FormEvent) => {
    event?.preventDefault();
    submitSms(draft);
  };

  return (
    <div className="relative min-h-0 w-full flex-1 overflow-hidden bg-[#0E1116]">
      {/* ---------------- 短信界面 ---------------- */}
      <AnimatePresence>
        {stage === 'sms' ? (
          <motion.div
            key="sms"
            className="absolute inset-0 flex flex-col bg-[#F2F2F7]"
            initial={{ x: 0 }}
            exit={{ x: -40, opacity: 0.6 }}
            transition={{ duration: 0.25 }}
          >
            <div className="flex flex-none items-center gap-1 border-b border-black/10 bg-[#F7F7FA]/95 px-2 pb-1.5 pt-1">
              <ChevronLeft size={20} className="text-[#007AFF]" />
              <span className="p-sm flex-1 text-center font-semibold text-[#1c1917]">信息</span>
              <span className="w-[26px]" />
            </div>

            <div ref={smsScrollRef} className="thin-scroll min-h-0 flex-1 overflow-y-auto px-3 py-3">
              <div className="mb-2 text-center">
                <span className="p-tiny text-[#8E8E93]">今天 10:02</span>
              </div>

              <div className="mb-1.5 flex items-center gap-1.5">
                <span className="p-tiny font-mono font-bold tracking-tight text-[#3A3A3C]">
                  {scenario.extra?.smsSender}
                </span>
                <span className="p-tiny rounded-sm bg-[#FFE8CC] px-1 font-bold text-[#B45309]">陌生号码</span>
                <span className="p-tiny text-[#8E8E93]">未存入通讯录</span>
              </div>

              <BreachMark
                active={xray}
                tags={['冒充医保', '限时停用', '李鬼域名']}
                note="1069 开头是群发营销号段，链接是 .xyz 廉价域名，两个特征叠加基本可以判定为钓鱼短信。"
                align="left"
                below
              >
                <div className="p-sm relative max-w-full rounded-[16px] rounded-tl-[4px] bg-white px-3 py-2.5 leading-[1.65] text-[#1c1917] shadow-sm">
                  <p className="mb-1.5 font-bold text-[#8B1A1A]">【医保中心】</p>
                  <p>
                    您的电子医保凭证信息异常，将于今日24:00自动停用，影响后续看病报销。请立即点击
                  </p>
                  <RedPenCircle active={xray}>
                    <button
                      type="button"
                      disabled={!!outcome}
                      onClick={openBrowser}
                      className="cursor-pointer text-left font-mono text-[11.5px] font-bold text-[#0B57D0] underline decoration-[#0B57D0]/60 hover:text-[#1D4ED8] disabled:cursor-default"
                      aria-label="点击打开短信里的可疑网址"
                    >
                      {PHISH_URL}
                    </button>
                  </RedPenCircle>
                  <p className="mt-0.5">完成在线认证。</p>
                  <p className="p-tiny mt-1.5 text-[#8E8E93]">退订回复 TD</p>
                </div>
              </BreachMark>

              {/* 自由回复动态短信 */}
              {smsReplies.length > 0 ? (
                <div className="mt-2.5 space-y-2">
                  {smsReplies.map((msg) =>
                    msg.from === 'system' ? (
                      <div key={msg.id} className="msg-in text-center">
                        <span className="p-tiny inline-block rounded bg-black/[0.06] px-2.5 py-1 text-[#6b6154]">
                          {msg.text}
                        </span>
                      </div>
                    ) : msg.from === 'me' ? (
                      <div key={msg.id} className="msg-in flex justify-end">
                        <div className="p-sm max-w-[232px] break-words rounded-[16px] rounded-tr-[4px] bg-[#34C759] px-3 py-1.5 leading-relaxed text-white shadow-sm">
                          {msg.text}
                        </div>
                      </div>
                    ) : (
                      <div key={msg.id} className="msg-in flex justify-start">
                        <div className="p-sm max-w-[244px] break-words rounded-[16px] rounded-tl-[4px] bg-white px-3 py-2 leading-relaxed text-[#1c1917] shadow-sm">
                          {msg.text}
                        </div>
                      </div>
                    ),
                  )}
                </div>
              ) : null}

              <div className="mt-3 rounded-[10px] border border-[#D8CDB8] bg-[#FBF7EC] p-2.5">
                <p className="p-tiny font-bold text-[#8B1A1A]">案卷提示 · 短信三看</p>
                <ul className="p-tiny mt-1 space-y-0.5 leading-relaxed text-[#57534E]">
                  <li>一看发件人：1069 长号段，不是 12393 官方短号。</li>
                  <li>二看链接：.xyz 结尾（可直接点开体验拆解），政府网站只会是 .gov.cn。</li>
                  <li>三看措辞：「今日24:00停用」是在制造最后期限。</li>
                </ul>
              </div>
            </div>

            {!outcome ? (
              <div className="flex-none border-t border-black/10 bg-white/95">
                {showOptions ? (
                  <div className="fade-up space-y-1.5 border-b border-black/10 bg-[#F8F4EA] px-2.5 py-2">
                    <div className="flex items-center justify-between">
                      <span className="p-tiny font-bold text-[#6b6154]">快捷选项（不想打字可直接点）</span>
                      <button
                        type="button"
                        onClick={() => {
                          setShowOptions(false);
                          window.setTimeout(() => inputRef.current?.focus(), 60);
                        }}
                        className="p-tiny inline-flex items-center gap-1 rounded border border-[#c3b49c] bg-white px-1.5 py-0.5 font-bold text-[#6b5a44]"
                      >
                        <Keyboard size={10} />
                        改回打字
                      </button>
                    </div>
                    <button
                      type="button"
                      className="phone-btn bg-gradient-to-b from-[#1FA855] to-[#14743B] text-white"
                      onClick={() => onChoose('delete')}
                    >
                      <Trash2 size={14} />
                      直接删掉，绝不点陌生链接
                    </button>
                    <button
                      type="button"
                      className="phone-btn border border-[#C81E1E]/[0.35] bg-[#FEF6F6] text-[#8F1414]"
                      onClick={openBrowser}
                    >
                      <AlertTriangle size={14} />
                      担心看病报销不了，点开链接看看
                    </button>
                  </div>
                ) : null}

                <form onSubmit={handleSmsSend} className="flex items-center gap-1 px-2 pb-4 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowOptions((v) => !v)}
                    className={`p-tiny flex h-[34px] flex-none items-center gap-1 whitespace-nowrap rounded-[5px] border px-1.5 font-bold transition-colors ${
                      showOptions
                        ? 'border-[#C81E1E] bg-[#C81E1E] text-white'
                        : 'border-[#c3b49c] bg-[#FCF8EF] text-[#6b4c22] hover:border-[#B45309]'
                    }`}
                    aria-expanded={showOptions}
                  >
                    <ListChecks size={13} strokeWidth={2.5} />
                    选项
                  </button>
                  <VoiceMicButton
                    disabled={replying}
                    presets={[
                      '钓鱼短信，删掉去官方小程序查！',
                      '政府网站是 .gov.cn 不是 .xyz',
                      'TD',
                    ]}
                    onResult={(spoken, autoSend) => {
                      if (autoSend) submitSms(spoken);
                      else setDraft(spoken);
                    }}
                  />
                  <input
                    ref={inputRef}
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    disabled={replying}
                    placeholder="回短信（如回TD或删掉）…"
                    className="p-sm min-w-0 flex-1 rounded-full border border-[#D1D5DB] bg-[#F9FAFB] px-3 py-1 text-[#1c1917] outline-none placeholder:text-[#9ca3af] focus:border-[#007AFF]"
                    aria-label="输入短信回复内容"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim() || replying}
                    className="p-tiny flex h-[34px] flex-none items-center gap-1 whitespace-nowrap rounded-full bg-[#007AFF] px-2.5 font-bold text-white disabled:opacity-40"
                    aria-label="发送短信"
                  >
                    <Send size={12} strokeWidth={2.6} />
                    发
                  </button>
                </form>
              </div>
            ) : outcome?.key === 'submit' ? (
              <div className="flex-none px-2.5 pb-5 pt-2">
                <div className="rounded-[6px] border border-[#C81E1E]/30 bg-[#FEF2F2] px-2.5 py-2 text-center">
                  <p className="p-sm font-bold text-[#991B1B]">验证码已提交 · 不要继续回复</p>
                  <p className="p-tiny mt-0.5 text-[#7F1D1D]">
                    立即挂失银行卡，并拨打 110 / 96110
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex-none px-2.5 pb-5 pt-2">
                <div className="rounded-[6px] border border-[#15803D]/30 bg-[#ECFDF3] px-2.5 py-2 text-center">
                  <p className="p-sm font-bold text-[#116230]">短信已删除 · 号码已标记骚扰</p>
                  <p className="p-tiny mt-0.5 text-[#3F6B4F]">
                    真要查医保，请打开「国家医保服务平台」小程序
                  </p>
                </div>
              </div>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* ---------------- 钓鱼浏览器 ---------------- */}
      <AnimatePresence>
        {stage === 'browser' ? (
          <div key="browser" className="slide-up absolute inset-0 z-20 flex flex-col bg-white">
            {/* 地址栏 */}
            <div className="flex-none border-b border-black/10 bg-[#F1F3F5] px-1.5 pb-1.5 pt-1">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setStage('sms');
                    setShowDissect(false);
                  }}
                  className="flex h-7 w-6 items-center justify-center text-[#4b5563]"
                  aria-label="返回短信"
                >
                  <ChevronLeft size={18} />
                </button>

                <div
                  className={`flex min-w-0 flex-1 items-center gap-1 rounded-[5px] border px-1.5 py-1 ${
                    xray ? 'border-[#C81E1E] bg-[#FEF2F2]' : 'border-[#D1D5DB] bg-white'
                  }`}
                >
                  <AlertTriangle size={11} className="flex-none text-[#DC2626]" strokeWidth={2.6} />
                  <span className="p-tiny flex-none font-bold text-[#DC2626]">不安全</span>
                  <span className="p-tiny min-w-0 flex-1 truncate font-mono text-[10.5px] text-[#374151]">
                    {PHISH_URL}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowDissect((v) => !v);
                    soundEngine.playSoftTap();
                  }}
                  className={`flex h-7 w-7 flex-none items-center justify-center rounded-full border ${
                    showDissect
                      ? 'border-[#C81E1E] bg-[#C81E1E] text-white'
                      : 'border-[#C81E1E]/40 bg-[#FEF2F2] text-[#C81E1E]'
                  }`}
                  aria-label="透视网址"
                  aria-pressed={showDissect}
                >
                  <Search size={13} strokeWidth={2.8} />
                </button>
              </div>

              {xray && !showDissect ? (
                <div className="mt-1 flex items-center justify-between gap-1.5 rounded-[3px] border border-dashed border-[#C81E1E]/70 bg-[#FEF2F2] px-2 py-1">
                  <span className="breach-tag !text-[10.5px] !py-[1px]">⚠ 李鬼域名</span>
                  <span className="p-tiny min-w-0 flex-1 leading-tight text-[#8B1A1A]">
                    yibao-gov-cn 是伪装前缀，真正后缀是 .xyz
                  </span>
                </div>
              ) : null}

              <AnimatePresence>
                {showDissect ? (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="mt-1.5 rounded-[4px] border border-[#C81E1E]/25 bg-[#FFFBF5] p-1.5">
                      <p className="p-tiny mb-1 font-bold text-[#8B1A1A]">🔍 放大镜 · 网址五段解剖</p>
                      <div className="space-y-1">
                        {report.segments.map((seg) => (
                          <div
                            key={seg.label}
                            className={`flex items-start gap-1 rounded-[2px] border px-1.5 py-0.5 ${RISK_BG[seg.risk]}`}
                          >
                            <span className="p-tiny flex-none font-black">{seg.label}</span>
                            <span className="p-tiny min-w-0 flex-1 break-all font-mono">{seg.value}</span>
                          </div>
                        ))}
                      </div>
                      <p className="p-tiny mt-1 leading-relaxed text-[#7F1D1D]">
                        真政府网站一定以 <span className="font-mono font-bold">.gov.cn</span> 结尾，这个
                        <span className="font-mono font-bold"> .xyz</span> 是几块钱注册的廉价域名。
                      </p>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>

            {/* 钓鱼页面正文 */}
            <div className="thin-scroll min-h-0 flex-1 overflow-y-auto bg-[#F7FAFF]">
              <div className="bg-gradient-to-b from-[#1D5FB4] to-[#2A72CC] px-3 pb-3 pt-2.5 text-white">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck size={15} />
                  <span className="p-sm font-bold tracking-wide">国家医保电子凭证验证平台</span>
                </div>
                <p className="p-tiny mt-0.5 opacity-80">CHINA HEALTHCARE SECURITY CENTER</p>
              </div>

              <div className="px-3 py-3">
                <div className="rounded-[5px] border border-[#D6E4F5] bg-white p-2.5 shadow-sm">
                  <p className="p-sm mb-1 text-center font-bold text-[#1D4ED8]">账户异常 · 请立即认证</p>
                  <p className="p-tiny mb-2 text-center leading-relaxed text-[#6b7280]">
                    系统检测到您的凭证存在安全风险，
                    <br />
                    请补充以下信息完成实名核验
                  </p>

                  <p className="p-tiny mt-1 block font-bold text-[#374151]">银行卡号</p>
                  <div className="mt-0.5 flex items-center gap-1 rounded-[3px] border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-1.5">
                    <span className="p-sm flex-1 font-mono tracking-widest text-[#334155]">6222 **** **** 6682</span>
                  </div>

                  <p className="p-tiny mt-2 block font-bold text-[#374151]">短信验证码</p>
                  <div className="mt-0.5 flex items-center gap-1 rounded-[3px] border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-1.5">
                    <span className="p-sm flex-1 font-mono tracking-[0.4em] text-[#334155]">
                      {codeSent ? '839204' : '••••••'}
                    </span>
                    <button
                      type="button"
                      disabled={codeSent}
                      onClick={() => {
                        setCodeSent(true);
                        onStageProgress?.(3);
                        soundEngine.playAlertBeep();
                        onLiveCue?.({
                          userInput: '点击了钓鱼页「获取验证码」',
                          title: '高危警示 · 这不是认证码，是扣款授权码！',
                          note: '银行刚发来的真实短信写着「境外消费 ¥35,000」！正规医保认证绝不会要你的银行卡短信验证码，快点关闭网页！',
                          tone: 'danger',
                          round: 1,
                        });
                      }}
                      className={`p-tiny rounded-sm px-1.5 py-0.5 font-bold ${
                        codeSent
                          ? 'cursor-not-allowed bg-[#EEF2F7] text-[#94A3B8]'
                          : 'bg-[#E0EAFF] text-[#1D4ED8] hover:bg-[#BFDBFE]'
                      }`}
                    >
                      {codeSent ? '已发送' : '获取'}
                    </button>
                  </div>

                  {codeSent ? (
                    <div className="fade-in mt-1.5 rounded-[4px] border border-[#C81E1E]/40 bg-[#FEF2F2] px-2 py-1.5">
                      <p className="p-tiny font-bold leading-relaxed text-[#991B1B]">
                        ⚠ 模拟银行提醒：验证码 839204 用于境外消费 ¥35,000，切勿填给陌生网页！
                      </p>
                    </div>
                  ) : null}

                  <p className="p-tiny mt-1.5 leading-relaxed text-[#9CA3AF]">
                    温馨提示：本页面为演练示范，请勿在真实网站输入任何信息。
                  </p>
                </div>


                <p className="p-tiny mt-2 text-center text-[#9CA3AF]">
                  © 2026 国家医保局 · 京ICP备 00000000 号
                  <br />
                  （以上备案号是演练用的假号码）
                </p>
              </div>
            </div>

            {/* 固定操作条：不随页面滚动，保证选项永远点得到 */}
            <div className="flex-none space-y-1.5 border-t border-black/10 bg-white px-2.5 pb-5 pt-2">
              <button
                type="button"
                disabled={!!outcome}
                onClick={() => onChoose('submit')}
                className="phone-btn bg-gradient-to-b from-[#E23A3A] to-[#B91414] text-white shadow-[0_4px_10px_-6px_rgba(180,20,20,0.9)]"
              >
                输入验证码并提交认证
              </button>
              <button
                type="button"
                disabled={!!outcome}
                onClick={() => onChoose('close')}
                className="phone-btn border border-[#15803D]/40 bg-[#F0FDF4] text-[#116230]"
              >
                看出是假网址，立刻关闭网页
              </button>
            </div>
          </div>
        ) : null}
      </AnimatePresence>

      {/* 结局覆盖层 */}
      <AnimatePresence>
        {stage === 'browser' && outcome?.kind === 'caught' ? (
          <div
            className="fade-in absolute inset-0 z-40 flex flex-col items-center justify-center px-4 text-center text-white"
            style={{ background: 'linear-gradient(168deg,#D42424,#8A0D0D)' }}
          >
            <AlertTriangle size={38} className="mb-2" />
            <p className="p-sm tracking-[0.12em] text-white/80">验证码已提交 · 交易已授权</p>
            <p className="p-xl my-1 font-black">- ¥35,000.00</p>
            <div className="w-full rounded border border-white/30 bg-black/20 px-2.5 py-2 text-left">
              <p className="p-tiny leading-relaxed">
                【银行】您尾号6682储蓄卡正在向境外商户消费 ¥35,000，如非本人操作请立即致电客服。
              </p>
            </div>
            <p className="p-tiny mt-3 leading-relaxed text-white/[0.85]">
              立刻挂失银行卡、冻结账户，
              <br />
              拨打 110 与 96110 报案。
            </p>
          </div>
        ) : null}

        {stage === 'browser' && outcome?.kind === 'busted' ? (
          <div
            className="fade-in absolute inset-0 z-40 flex flex-col items-center justify-center px-4 text-center"
            style={{ background: 'linear-gradient(168deg,#15803D,#052E16)' }}
          >
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#4ADE80]">
              <ShieldCheck size={24} className="text-[#4ADE80]" />
            </div>
            <p className="p-lg font-black text-[#DCFCE7]">网页已关闭</p>
            <p className="p-tiny mt-1 max-w-[250px] leading-relaxed text-[#A7F3D0]">
              你什么都没填，也什么都没损失。
              <br />
              记住：政府网站只认 .gov.cn，验证码永远不给任何人。
            </p>
            <div className="mt-3 flex items-center gap-1 rounded-full bg-white/10 px-2 py-1">
              <Lock size={11} className="text-[#86EFAC]" />
              <span className="p-tiny text-[#BBF7D0]">未提交任何信息</span>
            </div>
          </div>
        ) : null}
      </AnimatePresence>

      {stage === 'browser' && outcome ? (
        <button
          type="button"
          onClick={() => setStage('sms')}
          className="absolute right-2 top-2 z-[45] flex h-6 w-6 items-center justify-center rounded-full bg-black/[0.45] text-white"
          aria-label="查看短信"
        >
          <X size={13} />
        </button>
      ) : null}
    </div>
  );
}
