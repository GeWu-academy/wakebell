import { Sparkles, X } from 'lucide-react';
import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import HeaderFolderTabs from './components/HeaderFolderTabs';
import { scenarioIds, scenarioMap } from './data/scenarios';
import type {
  AppContextValue,
  CaseRecord,
  CustomQuizConfig,
  OutcomeKind,
  ScenarioId,
  TabKey,
} from './types';
import { soundEngine } from './utils/soundEngine';
import { speechHelper } from './utils/speechHelper';

const AppContext = createContext<AppContextValue | null>(null);

const DrillArena = lazy(() => import('./components/DrillArena/DrillArena'));
const SafetyTalisman = lazy(() => import('./components/SafetyTalisman/SafetyTalisman'));
const ScamMirror = lazy(() => import('./components/ScamMirror/ScamMirror'));

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp 必须在 AppProvider 内使用');
  return ctx;
}

const emptyRecords: Record<ScenarioId, CaseRecord> = {
  case01: 'pending',
  case02: 'pending',
  case03: 'pending',
  case04: 'pending',
};

const emptyKeys: Record<ScenarioId, string | null> = {
  case01: null,
  case02: null,
  case03: null,
  case04: null,
};

function readInitialTab(): TabKey {
  if (typeof window === 'undefined') return 'drill';
  const value = new URLSearchParams(window.location.search).get('tab');
  if (value === 'mirror' || value === 'talisman' || value === 'drill') return value;
  return 'drill';
}

function readInitialCase(): ScenarioId {
  if (typeof window === 'undefined') return 'case01';
  const value = new URLSearchParams(window.location.search).get('case');
  if (value === 'case01' || value === 'case02' || value === 'case03' || value === 'case04') return value;
  return 'case01';
}

const QUIZ_QUERY_PARAMS = ['for', 'kid', 'secret', 'q', 'phone'] as const;

/** 解析子女通过 URL 参数分享给长辈的专属防诈考卷（零后端） */
function readInitialQuizConfig(): CustomQuizConfig | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  // 与表单 maxLength 保持一致：URL 参数绕过输入框，不截断会让超长文本撑破 360×640 海报
  const forWho = params.get('for')?.trim().slice(0, 18);
  const kidName = params.get('kid')?.trim().slice(0, 10);
  const secretAnswer = params.get('secret')?.trim().slice(0, 14);
  const secretQuestion = params.get('q')?.trim().slice(0, 30);
  const guardianPhone = params.get('phone')?.trim().slice(0, 24);
  // 五个参数任意一个出现都算专属考卷：只定制问题(q)或电话(phone)时不应整段丢弃
  if (!forWho && !kidName && !secretAnswer && !secretQuestion && !guardianPhone) return null;
  return {
    forWho: forWho || '最爱的妈妈',
    kidName: kidName || '豆豆',
    secretAnswer: secretAnswer || '旺财',
    secretQuestion: secretQuestion || '家里第一只小狗叫什么？',
    guardianPhone: guardianPhone || '138-0013-8000',
  };
}

export default function App() {
  const [tab, setTab] = useState<TabKey>(readInitialTab);
  const [elderMode, setElderMode] = useState(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('elder') === '1',
  );
  const [voiceOn, setVoiceOn] = useState(true);
  const [records, setRecords] = useState<Record<ScenarioId, CaseRecord>>(emptyRecords);
  const [outcomeKeys, setOutcomeKeys] = useState<Record<ScenarioId, string | null>>(emptyKeys);
  const [activeScenario, setActiveScenario] = useState<ScenarioId>(readInitialCase);
  const [mirrorDraft, setMirrorDraft] = useState<string | null>(null);
  const [quizConfig, setQuizConfig] = useState<CustomQuizConfig | null>(readInitialQuizConfig);

  useEffect(() => {
    document.documentElement.setAttribute('data-elder-mode', String(elderMode));
  }, [elderMode]);

  useEffect(() => {
    speechHelper.setEnabled(voiceOn);
    if (!voiceOn) speechHelper.stop();
  }, [voiceOn]);

  useEffect(() => {
    const cleanup = () => {
      soundEngine.stopRingtone();
      speechHelper.stop();
    };
    window.addEventListener('beforeunload', cleanup);
    return () => {
      window.removeEventListener('beforeunload', cleanup);
      cleanup();
    };
  }, []);

  const changeTab = useCallback((next: TabKey) => {
    soundEngine.stopRingtone();
    speechHelper.stop();
    soundEngine.playPaperFlip();
    setTab(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const recordOutcome = useCallback((id: ScenarioId, kind: OutcomeKind, key: string) => {
    setRecords((prev) => ({ ...prev, [id]: kind }));
    setOutcomeKeys((prev) => ({ ...prev, [id]: key }));
  }, []);

  const resetCase = useCallback((id: ScenarioId) => {
    soundEngine.stopRingtone();
    speechHelper.stop();
    setRecords((prev) => ({ ...prev, [id]: 'pending' }));
    setOutcomeKeys((prev) => ({ ...prev, [id]: null }));
  }, []);

  const changeScenario = useCallback((id: ScenarioId) => {
    soundEngine.stopRingtone();
    speechHelper.stop();
    soundEngine.playPaperFlip();
    setActiveScenario(id);
  }, []);

  const jumpToMirror = useCallback((sampleText: string) => {
    soundEngine.stopRingtone();
    speechHelper.stop();
    soundEngine.playPaperFlip();
    setMirrorDraft(sampleText);
    setTab('mirror');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const clearMirrorDraft = useCallback(() => {
    setMirrorDraft(null);
  }, []);

  const exitQuiz = useCallback(() => {
    setQuizConfig(null);
    const url = new URL(window.location.href);
    QUIZ_QUERY_PARAMS.forEach((key) => url.searchParams.delete(key));
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  }, []);

  const jumpToScenario = useCallback((id: ScenarioId) => {
    soundEngine.stopRingtone();
    speechHelper.stop();
    soundEngine.playPaperFlip();
    setActiveScenario(id);
    setTab('drill');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const passedCount = useMemo(
    () => scenarioIds.filter((id) => records[id] === 'busted' || records[id] === 'clever').length,
    [records],
  );

  const attemptCount = useMemo(
    () => scenarioIds.filter((id) => records[id] !== 'pending').length,
    [records],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      tab,
      elderMode,
      voiceOn,
      records,
      outcomeKeys,
      activeScenario,
      mirrorDraft,
      quizConfig,
      setTab: changeTab,
      toggleElder: () => setElderMode((v) => !v),
      toggleVoice: () => setVoiceOn((v) => !v),
      setActiveScenario: changeScenario,
      recordOutcome,
      resetCase,
      passedCount,
      attemptCount,
      jumpToMirror,
      clearMirrorDraft,
      jumpToScenario,
      setQuizConfig,
    }),
    [
      tab,
      elderMode,
      voiceOn,
      records,
      outcomeKeys,
      activeScenario,
      mirrorDraft,
      quizConfig,
      changeTab,
      changeScenario,
      recordOutcome,
      resetCase,
      passedCount,
      attemptCount,
      jumpToMirror,
      clearMirrorDraft,
      jumpToScenario,
    ],
  );

  return (
    <AppContext.Provider value={value}>
      <div className="desk-surface relative flex min-h-screen flex-col overflow-x-hidden">
        <div className="grain-overlay" aria-hidden="true" />

        <HeaderFolderTabs
          tab={tab}
          onTabChange={changeTab}
          elderMode={elderMode}
          onToggleElder={() => setElderMode((v) => !v)}
          voiceOn={voiceOn}
          onToggleVoice={() => setVoiceOn((v) => !v)}
          passed={passedCount}
          activeCaseIndex={scenarioMap[activeScenario].index}
        />

        {/* 子女专属定制考卷提示横幅 */}
        {quizConfig ? (
          <div className="no-print relative z-20 border-b border-[#d4b982] bg-gradient-to-r from-[#FEF7E0] via-[#FFFBEB] to-[#FEF7E0] px-3 py-1.5 sm:px-6">
            <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-2">
              <p className="t-xs flex items-center gap-1.5 font-bold text-[#7C2D12]">
                <Sparkles size={13} className="flex-none text-[#C81E1E]" />
                <span>
                  家人专属防诈考卷进行中：守护对象
                  <strong className="mx-1 text-[#991B1B]">{quizConfig.forWho.replace(/^给/, '')}</strong>
                  ｜本卷已植入晚辈小名「{quizConfig.kidName}」与专属暗号，快去实战演练场试试能不能识破假冒者！
                </span>
              </p>
              <button
                type="button"
                onClick={exitQuiz}
                className="t-xs inline-flex items-center gap-0.5 rounded border border-[#c9b99f] bg-white/80 px-1.5 py-0.5 font-semibold text-[#6b5a44] hover:text-[#1c1917]"
              >
                <X size={11} />
                退出专属考卷
              </button>
            </div>
          </div>
        ) : null}

        <main className="relative z-10 flex-1">
          <div key={tab} className="tab-stage-in">
            <Suspense
              fallback={
                <div className="px-6 py-16 text-center text-sm font-semibold text-[#6b6154]" role="status">
                  正在展开卷宗…
                </div>
              }
            >
              {tab === 'drill' ? <DrillArena /> : null}
              {tab === 'mirror' ? <ScamMirror /> : null}
              {tab === 'talisman' ? <SafetyTalisman /> : null}
            </Suspense>
          </div>
        </main>

        <footer className="no-print relative z-10 mt-8 border-t border-[#d8cbb2] bg-[#efe7d8]/70">
          <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-2 px-4 py-5 text-[#6b6154] sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="t-sm">
              <span className="font-song font-black text-[#8B1A1A]">醒钟 WakeBell</span>
              <span className="mx-2 text-[#b3a48c]">·</span>
              家里那部手机，也可以是一部会提醒人的钟。
            </div>
            <div className="t-xs flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#15803D]" />
                纯前端本地运算 · 数据不出设备
              </span>
              <span>反诈专线 110 / 96110</span>
              <span className="text-[#a2947d]">剧情均属虚构，仅用于演练</span>
            </div>
          </div>
        </footer>
      </div>
    </AppContext.Provider>
  );
}

export function PaperBadge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#c3b49c] bg-[#FBF6EA] px-1.5 py-0.5 text-[11.5px] font-bold text-[#6b5a44]">
      {children}
    </span>
  );
}

export const scenarioTitle = (id: ScenarioId) => scenarioMap[id].title;
