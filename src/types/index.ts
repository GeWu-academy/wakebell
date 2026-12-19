/* ==========================================================================
   醒钟 WakeBell · 全局严格类型定义
   ========================================================================== */

export type TabKey = 'drill' | 'mirror' | 'talisman';

export type ScenarioId = 'case01' | 'case02' | 'case03' | 'case04';

/** 结局类型：caught = 中招（朱砂红章），busted = 识破（松石绿章），clever = 机智破局（绿章） */
export type OutcomeKind = 'caught' | 'busted' | 'clever';

/** 单案演练记录：未演练 / 已产出结局 */
export type CaseRecord = OutcomeKind | 'pending';

/** 破绽透视眼所需的批注信息 */
export interface BreachNote {
  /** 红笔批注短标签，如「制造恐慌」「禁止核实」 */
  tags: string[];
  /** 大白话解释 */
  note: string;
}

/** 一条聊天/短信/群聊数据 */
export interface ChatLine {
  id: string;
  /** 发送方：them 对方 / me 自己 / system 系统提示 / tip 平台提示 */
  from: 'them' | 'me' | 'system' | 'tip';
  kind: 'text' | 'voice' | 'transfer' | 'receipt' | 'card' | 'doc';
  text?: string;
  /** 语音条转文字 */
  voiceText?: string;
  /** 语音时长（秒） */
  duration?: number;
  /** 转账金额 */
  amount?: string;
  /** 转账收款方 */
  payee?: string;
  /** 附注 */
  memo?: string;
  /** 头像文字（群聊用） */
  avatar?: string;
  /** 昵称（群聊用） */
  name?: string;
  /** 是否团伙托儿 */
  shill?: boolean;
  /** 破绽批注 */
  breach?: BreachNote;
}

/** 决策按钮 */
export interface Choice {
  key: string;
  label: string;
  /** danger = 诱饵 / safe = 安全 / smart = 高阶 */
  tone: 'danger' | 'safe' | 'smart';
  /** 按钮下方的蝇头小字注解 */
  caption: string;
}

/** 单个结局的完整文案 */
export interface Outcome {
  key: string;
  kind: OutcomeKind;
  /** 印章四字/六字，如「完美识破」 */
  stamp: string;
  /** 印章顶部小字编号 */
  stampNo: string;
  /** 一句话大白话定性 */
  headline: string;
  /** 补充说明 */
  detail: string;
  /** 红笔复盘 3 条 */
  points: string[];
  /** 语音播报文本 */
  speak: string;
}

/** 一个完整剧本 */
export interface Scenario {
  id: ScenarioId;
  index: number;
  /** 档案编号 */
  no: string;
  /** 案 01 */
  tabLabel: string;
  /** 案件名 */
  title: string;
  /** 副标题 */
  subtitle: string;
  /** 载体：微信 / 来电 / 短信 / 群聊 */
  channel: string;
  /** 场景简报 */
  brief: string;
  /** 心理施压点名称 */
  pressure: string;
  /** 心理施压点解释 */
  pressureDetail: string;
  /** 手机区引导语 */
  hint: string;
  /** 本案防骗要点（三条大白话） */
  tips: string[];
  /** 决策按钮 */
  choices: Choice[];
  /** 结局表 */
  outcomes: Record<string, Outcome>;
  /** 聊天脚本 */
  script: ChatLine[];
  /** 来电/短信专用文案 */
  extra?: {
    callerNumber?: string;
    callerTag?: string;
    callerOrg?: string;
    smsSender?: string;
    smsBody?: string;
    groupName?: string;
    groupSize?: number;
    docTitle?: string;
  };
}

/** 自由对话期间，传给右侧案件解剖单的实时教练批注 */
export interface LiveCue {
  /** 用户刚才发出的话 */
  userInput: string;
  /** 批注标题，如「命中核验要点」「警惕：骗子正在加压」 */
  title: string;
  /** 大白话点评 */
  note: string;
  /** 风险倾向 */
  tone: 'safe' | 'warn' | 'danger';
  /** 当前对线回合数 */
  round: number;
}

/** 四个仿真界面的统一入参 */
export interface SimProps {
  /** 破绽透视眼是否开启 */
  xray: boolean;
  /** 当前结局（null 表示演练进行中） */
  outcome: Outcome | null;
  /** 用户做出选择 */
  onChoose: (key: string, meta?: { usedCustomSecret?: boolean }) => void;
  /** 来电响铃状态上报（剧本 02 用于驱动手机震动） */
  onRingingChange?: (ringing: boolean) => void;
  /** 自由对话实时教练批注上报 */
  onLiveCue?: (cue: LiveCue | null) => void;
  /** 骗子话术推进阶段（0~3），驱动右侧实时心理施压脉搏台 */
  onStageProgress?: (step: number) => void;
}

/* ==========================================================================
   模块二 · 照妖镜
   ========================================================================== */

export type RiskLevel = 'high' | 'medium' | 'low';

export type SpanLevel = 'critical' | 'warning';

/** 命中的原文片段（用于荧光笔手批） */
export interface MatchSpan {
  start: number;
  end: number;
  word: string;
  dimension: number;
  dimensionName: string;
  reason: string;
  level: SpanLevel;
}

/** 单个维度的命中汇总 */
export interface DimensionHit {
  dimension: number;
  name: string;
  score: number;
  max: number;
  hits: string[];
  reason: string;
  level: SpanLevel;
}

/** URL 解剖片段（5 段色块） */
export interface UrlSegment {
  label: string;
  value: string;
  risk: 'safe' | 'warning' | 'critical';
  note: string;
}

/** 单条 URL 的深度解剖 */
export interface UrlReport {
  raw: string;
  protocol: string;
  host: string;
  tld: string;
  path: string;
  segments: UrlSegment[];
  issues: string[];
  score: number;
  verdict: string;
}

/** 完整诊断书 */
export interface ScanResult {
  score: number;
  level: RiskLevel;
  levelLabel: string;
  stampText: string;
  spans: MatchSpan[];
  dimensions: DimensionHit[];
  urls: UrlReport[];
  advice: string[];
  summary: string;
}

/** 一键测试样本 */
export interface SampleCase {
  id: string;
  label: string;
  hint: string;
  text: string;
}

/* ==========================================================================
   模块三 · 护身符
   ========================================================================== */

export type TalismanStyle = 'red' | 'calendar';

export interface TalismanForm {
  to: string;
  question: string;
  reminder: string;
  phone: string;
  phoneNote: string;
  style: TalismanStyle;
}

/* ==========================================================================
   全局状态
   ========================================================================== */

/** 子女为长辈定制的专属防诈考卷参数（纯 URL 参数驱动，零后端） */
export interface CustomQuizConfig {
  /** 长辈称呼，如「王阿姨」「妈妈」「奶奶」 */
  forWho: string;
  /** 孙辈/子女小名，如「豆豆」「小宇」 */
  kidName: string;
  /** 只有自家人知道的真暗号答案，如「旺财」 */
  secretAnswer: string;
  /** 家庭暗号问题，如「家里第一只小狗叫什么？」 */
  secretQuestion: string;
  /** 紧急核实电话 */
  guardianPhone: string;
}

export interface AppState {
  tab: TabKey;
  elderMode: boolean;
  voiceOn: boolean;
  records: Record<ScenarioId, CaseRecord>;
  /** 记录每案最后一次结局的 key，用于复原解剖单 */
  outcomeKeys: Record<ScenarioId, string | null>;
  activeScenario: ScenarioId;
  /** 照妖镜外部带入的待检文本 */
  mirrorDraft: string | null;
  /** 子女专属考卷配置 */
  quizConfig: CustomQuizConfig | null;
}

export interface AppContextValue extends AppState {
  setTab: (tab: TabKey) => void;
  toggleElder: () => void;
  toggleVoice: () => void;
  setActiveScenario: (id: ScenarioId) => void;
  recordOutcome: (id: ScenarioId, kind: OutcomeKind, key: string) => void;
  resetCase: (id: ScenarioId) => void;
  passedCount: number;
  attemptCount: number;
  /** 带话术直接跳到照妖镜解剖 */
  jumpToMirror: (sampleText: string) => void;
  clearMirrorDraft: () => void;
  /** 从照妖镜或其他模块跳到指定剧本演练 */
  jumpToScenario: (id: ScenarioId) => void;
  /** 设置或清除子女定制专属考卷 */
  setQuizConfig: (config: CustomQuizConfig | null) => void;
}
