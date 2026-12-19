import { AlertTriangle, Check, Cpu, Eye, EyeOff, Mic, RotateCcw, Sparkles } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../../App';
import { scenarioGlyph, scenarioIds, scenarioMap } from '../../data/scenarios';
import type { LiveCue, ScenarioId } from '../../types';
import { isLlmReady } from '../../utils/llmScamEngine';
import { soundEngine } from '../../utils/soundEngine';
import { speechHelper } from '../../utils/speechHelper';
import { useVoicePrint } from '../../utils/voicePrintStore';
import LlmConfigModal from '../LlmConfigModal';
import { BreachMark } from '../RedPenUnderline';
import VoiceCloneRecorder from '../VoiceCloneRecorder';
import CaseFilePanel from './CaseFilePanel';
import PhoneFrame from './PhoneFrame';
import type { PhonePushBanner } from './PhoneFrame';

const WeChatSim = lazy(() => import('./WeChatSim'));
const CallSim = lazy(() => import('./CallSim'));
const SmsBrowserSim = lazy(() => import('./SmsBrowserSim'));
const GroupChatSim = lazy(() => import('./GroupChatSim'));

const MIRROR_EXTRACT: Record<ScenarioId, string> = {
  case01:
    '奶奶！我刚开车不小心把人撞了，手机也摔坏了，借同学的号加你！千万别告诉我爸妈！对方现在要私了不然报警抓我坐牢，差20000块钱，赶紧先转给林某（朋友代收）卡上！',
  case02:
    '市公安局刑侦支队张警官（来电 +00852 6190-8821）：你名下银行卡涉嫌特大洗钱案，现已签发逮捕令！请立即下载云端会议开启屏幕共享，并将存款转入国家安全账户清查，切勿告知他人！',
  case03:
    '【医保中心】您的电子医保凭证信息异常，将于今日24:00自动停用，影响看病报销。请立即点击 http://yibao-gov-cn.xyz/fix 填写银行卡号与短信验证码完成认证。（发件人 106905482219）',
  case04:
    '【银发康养内部福利群】各位叔叔阿姨，内部保本高息通道年化36%，稳赚零风险！今天最后1个名额，10分钟关闭，快点击下载康养宝内部版App抢购！',
};

const CAUGHT_PUSH: Record<ScenarioId, { title: string; body: string }> = {
  case01: { title: '尾号 6682 储蓄卡转出 -¥20,000.00', body: '收款方：林某（已瞬间拆分至 4 个境外二级账户）' },
  case02: { title: '尾号 6682 连续转出 -¥98,000.00', body: '屏幕共享期间短信验证码被窃取，异地盗刷已完成' },
  case03: { title: '尾号 6682 境外消费 -¥35,000.00', body: '钓鱼网页已用您的验证码完成无卡盗刷授权' },
  case04: { title: '尾号 6682 理财入金 -¥50,000.00', body: '资金已流入非持牌私人账户，康养宝 App 无法提现' },
};

/** 跨 Tab 卸载保留，避免重新挂载演练场时重复播放同一结局 */
let lastPlayedOutcome = '';

export default function DrillArena() {
  const {
    activeScenario,
    setActiveScenario,
    records,
    outcomeKeys,
    recordOutcome,
    resetCase,
    passedCount,
    voiceOn,
    setTab,
    jumpToMirror,
    quizConfig,
  } = useApp();

  const [xray, setXray] = useState(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('xray') === '1',
  );
  const customVoice = useVoicePrint();
  const [recorderOpen, setRecorderOpen] = useState(false);
  const [llmOpen, setLlmOpen] = useState(false);
  const [llmActive, setLlmActive] = useState(() => isLlmReady());
  const [ringing, setRinging] = useState(false);

  useEffect(() => {
    const sync = () => setLlmActive(isLlmReady());
    window.addEventListener('wakebell-llm-change', sync);
    return () => window.removeEventListener('wakebell-llm-change', sync);
  }, []);
  const [resetSeed, setResetSeed] = useState(0);
  const [liveCue, setLiveCue] = useState<LiveCue | null>(null);
  const [usedCustomSecret, setUsedCustomSecret] = useState(false);
  const [stageProgress, setStageProgress] = useState(1);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const scenario = scenarioMap[activeScenario];
  const record = records[activeScenario];
  const outcomeKey = outcomeKeys[activeScenario];
  const baseOutcome = outcomeKey ? scenario.outcomes[outcomeKey] ?? null : null;
  const outcome =
    baseOutcome &&
    activeScenario === 'case01' &&
    baseOutcome.key === 'C' &&
    quizConfig?.secretAnswer &&
    usedCustomSecret
      ? {
          ...baseOutcome,
          headline: `一句专属暗号「${quizConfig.secretAnswer}」，让假冒的「${quizConfig.kidName}」当场露馅。`,
          detail: `你用自家人提前约定的真暗号「${quizConfig.secretAnswer}」考他，对方完全答不上来，只会催着转钱并心虚开启朋友验证逃跑——声音能克隆，家里的秘密克隆不了。`,
        }
      : baseOutcome;
  const scenarioTime: Record<ScenarioId, string> = {
    case01: '23:47',
    case02: '15:08',
    case03: '10:02',
    case04: '19:36',
  };

  /* 深链演示：?result=A 可直接落到某个结局，便于投屏讲解 */
  useEffect(() => {
    const url = new URL(window.location.href);
    const key = url.searchParams.get('result');
    if (!key) return;
    const current = scenarioMap[activeScenario];
    const preset = current.outcomes[key];
    if (preset) recordOutcome(current.id, preset.kind, key);
    url.searchParams.delete('result');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    // 仅在首次挂载时执行
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* 切换案件：停掉旧案件的一切声音，重置震动与实时教练批注。
     停声音 / 关震动必须放在 cleanup 里：React 会先跑完上一次 effect 的
     cleanup，再挂载新组件并执行它的 effect。若放在 effect 体内，父组件的
     effect 会在子 CallSim 的 effect 之后执行，把刚响起的来电铃声立刻掐断。 */
  useEffect(() => {
    setLiveCue(null);
    setUsedCustomSecret(false);
    setStageProgress(1);
    return () => {
      soundEngine.stopRingtone();
      speechHelper.stop();
      setRinging(false);
    };
  }, [activeScenario]);

  /* 结局音效 + 语音定性（仅在结局发生变化时触发，避免切换 Tab 后重播） */
  useEffect(() => {
    const token = `${activeScenario}:${outcomeKey ?? 'none'}`;
    if (token === lastPlayedOutcome) return;
    lastPlayedOutcome = token;
    if (!outcome) return;

    if (outcome.kind === 'caught') {
      soundEngine.playAlertBeep();
    } else {
      soundEngine.playSuccessChime();
    }
    if (voiceOn) {
      speechHelper.speak(outcome.speak, { rate: 0.9 });
    }
  }, [activeScenario, outcomeKey, outcome, voiceOn]);

  /* 移动端：出结局自动滚到解剖单 */
  useEffect(() => {
    if (!outcome) return;
    if (typeof window === 'undefined') return;
    if (window.innerWidth >= 900) return;
    const timer = window.setTimeout(() => {
      panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 900);
    return () => window.clearTimeout(timer);
  }, [outcome]);

  const handleChoose = useCallback(
    (key: string, meta?: { usedCustomSecret?: boolean }) => {
      const current = scenarioMap[activeScenario];
      const next = current.outcomes[key];
      if (!next) return;
      setUsedCustomSecret(Boolean(meta?.usedCustomSecret));
      recordOutcome(current.id, next.kind, key);
    },
    [activeScenario, recordOutcome],
  );

  const handleReplay = () => {
    soundEngine.playPaperFlip();
    lastPlayedOutcome = '';
    setRinging(false);
    setLiveCue(null);
    setUsedCustomSecret(false);
    setStageProgress(1);
    resetCase(activeScenario);
    setResetSeed((n) => n + 1);
  };

  const pushBanner: PhonePushBanner | null = outcome
    ? outcome.kind === 'caught'
      ? {
          kind: 'danger',
          app: '银行动账紧急通知',
          title: CAUGHT_PUSH[activeScenario].title,
          body: CAUGHT_PUSH[activeScenario].body,
        }
      : {
          kind: 'safe',
          app: '国家反诈中心 · 守护提醒',
          title: '成功拦截高危诈骗套路',
          body: '您的账户资金分毫未损，本次识破经验已记入家庭档案。',
        }
    : null;

  const handleNext = () => {
    const index = scenarioIds.indexOf(activeScenario);
    const nextId = scenarioIds[(index + 1) % scenarioIds.length];
    soundEngine.playPaperFlip();
    setActiveScenario(nextId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const allPassed = passedCount >= 4;
  const isLast = activeScenario === 'case04';

  return (
    <div className="mx-auto w-full max-w-[1480px] px-3 py-3 sm:px-6 sm:py-4">
      {/* ---------------- 卷宗架 ---------------- */}
      <section aria-label="案件选择" className="mb-3 sm:mb-4">
        <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="t-h2 flex items-center gap-2 text-[#241f1a]">
              <span className="inline-block h-[18px] w-[4px] bg-[#C81E1E]" />
              卷宗架 · 四场高发骗局
            </h2>
            <p className="t-sm mt-0.5 text-[#6b6154]">
              点开任一案卷，左边的手机就会响。演练全程离线，随便点、不会真的转钱。
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="t-xs tracking-wider text-[#8a7a62]">防诈识破率</div>
              <div className="font-song text-[24px] font-black leading-none text-[#8B1A1A]">
                {passedCount}
                <span className="text-[14px] text-[#8a7a62]"> / 4</span>
              </div>
            </div>
            <div className="flex h-[26px] items-end gap-[3px]" aria-hidden="true">
              {scenarioIds.map((id) => {
                const r = records[id];
                const tone =
                  r === 'busted' || r === 'clever'
                    ? 'bg-[#15803D]'
                    : r === 'caught'
                      ? 'bg-[#C81E1E]'
                      : 'bg-[#d3c5ae]';
                return <span key={id} className={`w-[9px] rounded-[1px] ${tone}`} style={{ height: r === 'pending' ? 10 : 22 }} />;
              })}
            </div>
          </div>
        </div>

        <div className="thin-scroll -mx-3 flex snap-x gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 xl:grid-cols-4">
          {scenarioIds.map((id) => {
            const item = scenarioMap[id];
            const state = records[id];
            const active = id === activeScenario;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveScenario(id)}
                data-active={active}
                className={`case-card paper-sheet group flex min-w-[252px] snap-start items-start gap-2.5 px-3 py-2.5 text-left transition-shadow hover:shadow-[0_16px_26px_-20px_rgba(60,46,28,0.8)] sm:min-w-0 ${
                  active ? 'border-[#b9a17f]' : ''
                }`}
                aria-pressed={active}
              >
                <span
                  className={`font-song mt-[1px] flex h-8 w-8 flex-none items-center justify-center rounded-[2px] text-[15px] font-black ${
                    active ? 'bg-[#C81E1E] text-[#FFF6EA]' : 'bg-[#e3d8c4] text-[#7a6a52]'
                  }`}
                  aria-hidden="true"
                >
                  {scenarioGlyph[id]}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="font-mono text-[10.5px] font-bold tracking-wider text-[#8B1A1A]">
                      {item.tabLabel}
                    </span>
                    {!active || state !== 'pending' ? <StatusBadge state={state} /> : null}
                  </span>
                  <span className="t-h3 mt-0.5 block truncate text-[16px] text-[#241f1a]">{item.title}</span>
                  <span className="t-xs block truncate text-[#7a6a52]">
                    {item.channel} · {item.subtitle}
                  </span>
                </span>

                {active ? (
                  <span className="absolute right-2 top-2 flex items-center gap-0.5 rounded-full bg-[#FEF08A] px-1.5 py-0.5 text-[10px] font-black text-[#7C2D12]">
                    <Sparkles size={9} />
                    演练中
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      {/* ---------------- 双联舞台 ---------------- */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(328px,356px)_minmax(0,1fr)] lg:items-start lg:gap-6 xl:gap-8">
        {/* 左：实体手机 */}
        <div className="order-1">
          <div className="mb-2 flex items-center justify-between gap-2 px-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="inline-block h-2 w-2 flex-none rounded-full bg-[#C81E1E] blink" aria-hidden="true" />
              <span className="t-sm truncate font-bold text-[#3f3a33]">
                证物 A · 涉案手机
              </span>
            </div>
            <div className="flex flex-none flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setLlmOpen(true)}
                className={`t-xs inline-flex items-center gap-1 whitespace-nowrap rounded-[2px] border px-2 py-1 font-bold transition-colors ${
                  llmActive
                    ? 'border-[#15803D] bg-[#DCFCE7] text-[#116230]'
                    : 'border-[#B45309]/55 bg-[#FEF3C7] text-[#7C2D12] hover:bg-[#FDE68A]'
                }`}
                title="接入真大模型（智谱免费/DeepSeek/千问），让骗子与群托活人级接梗对线"
              >
                <Cpu size={11} strokeWidth={2.6} />
                {llmActive ? '真AI对线：已开' : '启用真AI大脑'}
              </button>
              <button
                type="button"
                onClick={() => setRecorderOpen(true)}
                className={`t-xs inline-flex items-center gap-1 whitespace-nowrap rounded-[2px] border px-2 py-1 font-bold transition-colors ${
                  customVoice
                    ? 'border-[#15803D] bg-[#DCFCE7] text-[#116230]'
                    : 'border-[#C81E1E]/55 bg-[#FEF2F2] text-[#991B1B] hover:bg-[#FEE2E2]'
                }`}
                title="录制或导入你自己的真实声音，直接注入到演练手机语音中"
              >
                <Mic size={11} strokeWidth={2.6} />
                {customVoice ? `声线已注入 (${customVoice.durationSec}″)` : '声线录入'}
              </button>
              <button
                type="button"
                onClick={handleReplay}
                className="t-xs inline-flex items-center gap-1 whitespace-nowrap rounded-[2px] border border-[#c3b49c] bg-[#FBF6EA] px-2 py-1 font-bold text-[#6b5a44] hover:border-[#a89372]"
              >
                <RotateCcw size={11} />
                重置本案
              </button>
            </div>
          </div>

          <PhoneFrame
            ringing={activeScenario === 'case02' && ringing}
            alarm={!!outcome && outcome.kind === 'caught'}
            statusTone={activeScenario === 'case02' ? 'light' : 'dark'}
            statusTime={scenarioTime[activeScenario]}
            screenBackground={activeScenario === 'case02' ? '#12161C' : undefined}
            pushBanner={pushBanner}
            caption={
              outcome
                ? '演练结果已归档到案件解剖单，请查看红笔复盘。'
                : '可点「🎙」开口说、直接打字过招，或点「选项」快速决策。'
            }
          >
            <div key={`${activeScenario}-${resetSeed}`} className="fade-in flex h-full min-h-0 flex-col">
              <Suspense
                fallback={
                  <div className="flex h-full items-center justify-center p-6 text-center text-sm text-[#6b6154]" role="status">
                    正在加载演练场景…
                  </div>
                }
              >
                {activeScenario === 'case01' ? (
                  <WeChatSim
                    xray={xray}
                    outcome={outcome}
                    onChoose={handleChoose}
                    onLiveCue={setLiveCue}
                    onStageProgress={setStageProgress}
                  />
                ) : null}
                {activeScenario === 'case02' ? (
                  <CallSim
                    xray={xray}
                    outcome={outcome}
                    onChoose={handleChoose}
                    onRingingChange={setRinging}
                    onLiveCue={setLiveCue}
                    onStageProgress={setStageProgress}
                  />
                ) : null}
                {activeScenario === 'case03' ? (
                  <SmsBrowserSim
                    xray={xray}
                    outcome={outcome}
                    onChoose={handleChoose}
                    onLiveCue={setLiveCue}
                    onStageProgress={setStageProgress}
                  />
                ) : null}
                {activeScenario === 'case04' ? (
                  <GroupChatSim
                    xray={xray}
                    outcome={outcome}
                    onChoose={handleChoose}
                    onLiveCue={setLiveCue}
                    onStageProgress={setStageProgress}
                  />
                ) : null}
              </Suspense>
            </div>
          </PhoneFrame>

          {/* 透视眼提示 */}
          <div className="mt-4 flex justify-center px-1">
            <button
              type="button"
              onClick={() => setXray((v) => !v)}
              className={`t-sm inline-flex items-center gap-2 rounded-full border px-3.5 py-2 font-bold transition-colors ${
                xray
                  ? 'border-[#C81E1E] bg-[#C81E1E] text-white'
                  : 'border-[#c3b49c] bg-[#FBF6EA] text-[#6b5a44] hover:border-[#a89372]'
              }`}
            >
              {xray ? <Eye size={15} strokeWidth={2.5} /> : <EyeOff size={15} strokeWidth={2.4} />}
              {xray ? '透视眼已开 · 点此关闭' : '开启破绽透视眼，看红笔批注'}
            </button>
          </div>
        </div>

        {/* 右：案件解剖单 */}
        <div className="order-2 min-w-0 scroll-mt-24" ref={panelRef}>
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="t-sm font-bold text-[#3f3a33]">证物 B · 案件解剖单</span>
            <span className="t-xs text-[#8a7a62]">档案编号 {scenario.no}</span>
          </div>
          <div key={`dossier-${activeScenario}`} className="case-panel-frame case-dossier-swap">
            <CaseFilePanel
              scenario={scenario}
              outcome={outcome}
              liveCue={liveCue}
              stageProgress={stageProgress}
              xray={xray}
              onToggleXray={() => setXray((v) => !v)}
              onReplay={handleReplay}
              onNext={handleNext}
              onGoTalisman={() => setTab('talisman')}
              onSendToMirror={() => jumpToMirror(MIRROR_EXTRACT[activeScenario])}
              isLast={isLast}
              allPassed={allPassed}
            />
          </div>
        </div>
      </div>

      {/* 声线录入与真大模型引擎配置弹窗 */}
      <VoiceCloneRecorder open={recorderOpen} onClose={() => setRecorderOpen(false)} />
      <LlmConfigModal open={llmOpen} onClose={() => setLlmOpen(false)} />

      {/* 底部小字 */}
      <p className="t-xs mt-6 text-center text-[#8a7a62]">
        演练中的所有转账、验证码、银行卡号均为虚构演示数据，不会产生任何真实交易。
      </p>

      {/* 未完成时的温和引导 */}
      {record === 'pending' && !outcome ? (
        <div className="mx-auto mt-4 flex max-w-[720px] items-center justify-center gap-2">
          <BreachMark active={false} tags={[]}>
            <span className="t-xs text-[#a2947d]">提示：手机里的内容每 0.9 秒说一句，别被节奏带着走。</span>
          </BreachMark>
        </div>
      ) : null}
    </div>
  );
}

function StatusBadge({ state }: { state: 'pending' | 'caught' | 'busted' | 'clever' }) {
  if (state === 'pending') {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-[2px] border border-[#c9bca4] bg-[#efe7d8] px-1 py-[1px] text-[10px] font-bold text-[#8a7a62]">
        待演练
      </span>
    );
  }
  if (state === 'caught') {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-[2px] border border-[#C81E1E]/[0.35] bg-[#FEE2E2] px-1 py-[1px] text-[10px] font-bold text-[#B01212]">
        <AlertTriangle size={9} strokeWidth={3} />
        曾中招
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5 rounded-[2px] border border-[#15803D]/[0.35] bg-[#DCFCE7] px-1 py-[1px] text-[10px] font-bold text-[#116230]">
      <Check size={9} strokeWidth={4} />
      已识破
    </span>
  );
}

/** 便于外部按 id 跳转时使用 */
export type { ScenarioId };
