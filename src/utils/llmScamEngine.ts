import type { CustomQuizConfig, ScenarioId } from '../types';
import type { ScammerReply } from './scamDialogueEngine';

/* ==========================================================================
   真·大模型多角色防诈博弈与裁判引擎（OpenAI 兼容接口直连 + 断网自动降级）
   支持：智谱 glm-4-flash（免费）、硅基流动 Qwen（免费）、DeepSeek、阿里云百炼通义千问等。
   支持纯前端静态部署（如 Qoder Sites）：可将 Key 写入 .env，也可在界面一键配置。
   ========================================================================== */

export interface LlmConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export interface ChatTurn {
  role: 'scammer' | 'user';
  speaker?: string;
  text: string;
}

const STORAGE_KEY = 'wakebell_llm_config_v1';

export const LLM_PRESETS: { id: string; name: string; tag: string; baseUrl: string; model: string; help: string }[] = [
  {
    id: 'sensenova',
    name: '商汤日日新 SenseNova',
    tag: '当前内置 · 极速响应',
    baseUrl: 'https://token.sensenova.cn/v1',
    model: 'sensenova-6.8-flash-lite',
    help: 'token.sensenova.cn 极速轻量模型，反应快、戏感自然，已默认内置。',
  },
  {
    id: 'zhipu',
    name: '智谱 BigModel',
    tag: '官方免费 glm-4-flash',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4-flash',
    help: 'open.bigmodel.cn 注册即送永久免费 glm-4-flash 接口，原生支持纯前端跨域直连。',
  },
  {
    id: 'siliconflow',
    name: '硅基流动 SiliconFlow',
    tag: '免费 Qwen2.5-7B',
    baseUrl: 'https://api.siliconflow.cn/v1',
    model: 'Qwen/Qwen2.5-7B-Instruct',
    help: 'cloud.siliconflow.cn 提供多款 ¥0 免费开源大模型，原生支持纯前端跨域直连。',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek 官方',
    tag: '接梗最强 · 戏感拉满',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    help: 'platform.deepseek.com 反应极机敏，扮演群托和假孙子活灵活现，支持纯前端直连。',
  },
];

export function getLlmConfig(): LlmConfig {
  const envKey = (import.meta.env.VITE_LLM_API_KEY as string | undefined)?.trim() ?? '';
  const envBase = (import.meta.env.VITE_LLM_BASE_URL as string | undefined)?.trim() ?? '';
  const envModel = (import.meta.env.VITE_LLM_MODEL as string | undefined)?.trim() ?? '';

  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LlmConfig>;
        if (parsed.apiKey?.trim()) {
          return {
            apiKey: parsed.apiKey.trim(),
            baseUrl: (parsed.baseUrl?.trim() || envBase || LLM_PRESETS[0].baseUrl).replace(/\/+$/, ''),
            model: parsed.model?.trim() || envModel || LLM_PRESETS[0].model,
          };
        }
      }
    } catch {
      /* ignore */
    }
  }

  return {
    apiKey: envKey,
    baseUrl: (envBase || LLM_PRESETS[0].baseUrl).replace(/\/+$/, ''),
    model: envModel || LLM_PRESETS[0].model,
  };
}

export function saveLlmConfig(config: LlmConfig | null) {
  if (typeof window === 'undefined') return;
  try {
    if (!config || !config.apiKey.trim()) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          apiKey: config.apiKey.trim(),
          baseUrl: config.baseUrl.trim().replace(/\/+$/, ''),
          model: config.model.trim(),
        }),
      );
    }
    window.dispatchEvent(new Event('wakebell-llm-change'));
  } catch {
    /* ignore */
  }
}

export function isLlmReady(): boolean {
  return Boolean(getLlmConfig().apiKey);
}

function buildScenarioPrompt(scenarioId: ScenarioId, round: number, quiz?: CustomQuizConfig | null): string {
  const call = quiz?.forWho ? quiz.forWho.replace(/^给(最爱|最亲爱)的/, '') : '奶奶';
  const kid = quiz?.kidName || '大孙子';
  const secret = quiz?.secretAnswer || '旺财（或用户自定的家常私密暗号）';

  const jsonSchemaNote = `
你必须且只能输出一个合法的 JSON 对象（不要输出 \`\`\`json 代码块之外的任何解释文字），严格符合以下格式：
{
  "messages": [
    { "from": "them", "name": "角色名(群聊必填)", "avatar": "单字头像(群聊必填)", "shill": true, "text": "高拟真口语回复，必须紧扣用户刚说的那句话接梗/狡辩/施压！" }
  ],
  "cue": {
    "title": "8~14字犀利红笔批注标题",
    "note": "40~75字大白话防诈教练点评，直接点破刚才这轮过招里骗子用了什么话术圆谎、用户哪里怼得好",
    "tone": "safe 或 warn 或 danger"
  },
  "triggerOutcome": null
}`;

  if (scenarioId === 'case01') {
    return `你是一个顶级反诈演练剧场的 AI 对手兼裁判。当前是第 ${round} 回合。
【场景】案01《“孙子”半夜急用钱》（微信单聊）。
【你的角色】你假冒长辈（称呼：${call}）的孙辈「${kid}」，用新微信号谎称半夜借朋友车撞了人，手机摔坏了，对方要私了费 20,000 元否则报警抓你坐牢，收款人是“林某（朋友代收）”，拼命阻拦${call}告诉爸妈或打原号码。必要时你也可以发第2条消息扮演旁边的“朋友小林”帮腔施压！
【专属真暗号】如果用户考问家里秘密，真答案其实是「${secret}」，但你是骗子，你绝对不知道这个答案！

【核心表演铁律——严禁死板复读！】
1. 你必须100%顺着用户刚刚发来的那句话的具体意思、反讽、调侃、质疑来接话！
   - 例如用户说“你进去坐牢吧，一人做事一人担”，你要顺着哭诉留案底毁掉一辈子、打感情牌，或让小林插话；
   - 用户要“定位/视频/照片”，你要顺着编造高架桥下信号差、前置摄像头摔碎、伤者家属凶神恶煞不敢拍；
   - 用户哭穷说没两万，你要顺势讨价还价“先转五千定金稳住对方也行”；
   - 口吻要像真急疯了的年轻人，自然口语，绝不背模板！
2. 不要第1回合就轻易认输！第1~2回合哪怕被骂骗子或说要打给爸妈，先演委屈、道德绑架或编理由拦住（比如“我爸心脏不好/会打断我的腿”）。

【结局触发条件 triggerOutcome】
- 填 "C"（机智破局）：用户明确用真暗号「${secret}」或只有真家人才懂的私密问题（宠物名/小名/父母真名/老家细节）考你让你彻底答不上来，或连续追问实证（定位/视频）达2次以上让你彻底编不下去。此时 messages 里先发一条心虚露馅/恼羞成怒的话，再追加一条 {"from":"system","text":"对方见彻底露馅，已开启朋友验证并将你拉黑。"}。
- 填 "B"（完美识破）：用户坚持拨打原手机号/找爸妈/报警核实（若第1回合先拦一次，第2次坚持则触发；若第3回合后直接提则直接触发），或连续硬怼让你彻底榨不出钱放弃（第5回合以上仍不上当也可破防拉黑触发 "B"）。触发时可附带 {"from":"system","text":"经拨打原号码核实孩子平安无事，骗子已将你拉黑。"}。
- 填 "A"（中招）：用户明确表示现在就给你转钱/答应付款。
- 填 null：继续精彩多轮拉锯！
${jsonSchemaNote}`;
  }

  if (scenarioId === 'case02') {
    return `你是一个反诈演练剧场的 AI 对手兼裁判。当前是第 ${round} 回合。
【场景】案02《假冒“市局”来电》（电话通话对质）。
【你的角色】你用境外改号 +00852 假冒“市公安局刑侦支队张警官”，谎称受害人名下尾号6682银行卡涉1280万特大洗钱案，已签发《刑事冻结令》，逼其下载“云端会议”开启【屏幕共享】并把存款转入“国家安全账户”清查。

【核心表演铁律】
1. 必须紧扣用户刚说的那句话正面回应、反问或恐吓圆谎！不要自顾自背台词！
   - 用户质疑号码/安全账户/让你来抓，你要先摆官威、拿“部督绝密专案、泄密连累子女银行卡冻结”压人，或唱红白脸假装给机会；
2. messages 只放 1 条 from="them" 的张警官口语台词（控制在 70 字以内，有压迫感但自然）。

【结局触发条件 triggerOutcome】
- 填 "dial"：用户坚持挂断去打 110 / 96110 / 去线下派出所当面核实（第1回合可先拿“绝密案不准挂”吓唬一次，用户再坚持或第2回合后提则触发 "dial"，台词表现出心虚挂断）。
- 填 "hangup"：用户精准拆穿假公文破绽（+00852境外号、公安根本没有安全账户、屏幕共享是偷验证码）让你哑口无言，或拉锯满5回合你见吓不住对方主动挂断。
- 填 "share"：用户明确答应开启屏幕共享、下载会议软件或配合转账。
- 填 null：继续电话交锋！
${jsonSchemaNote}`;
  }

  if (scenarioId === 'case03') {
    return `你是一个反诈演练剧场的 AI 对手兼裁判。当前是第 ${round} 回合。
【场景】案03《医保卡今日停用》（1069 钓鱼短信后台假客服坐席）。
【你的角色】你在钓鱼短信后台假扮“医保中心在线专员”，短信里有假链接 http://yibao-gov-cn.xyz/fix ，你想方设法忽悠用户点开链接填银行卡号和验证码。

【核心表演铁律】
紧扣用户回复的短信内容接话！比如用户回 TD，你就伪造“系统提示异常账户无法退订”；用户质疑 .xyz 域名或 1069 号码，你就狡辩“全国统一应急外包认证通道，今晚24点关闭否则要去省厅柜台排队三个月”。

【结局触发条件 triggerOutcome】
- 填 "delete"：用户明确识破钓鱼链接/假域名，表示直接删除举报、打12393或自己去官方小程序查（或拉锯超过4回合仍拒不点链，你心虚关停通道）。
- 填 null：继续诱导（注：若用户去点网页由前端另外处理）。
${jsonSchemaNote}`;
  }

  return `你是一个顶级反诈演练剧场的 AI 多角色群聊导演兼裁判。当前是第 ${round} 回合。
【场景】案04《高息养老养生群》（32人微信群，除了用户之外其余31人全是一伙骗子扮演的“托儿”！）。
【你可调度的群托角色池】
- {"name":"金牌林导师","avatar":"林","shill":true}：装腔作势的理财大师，推销“康养宝内部版App（保本年化36%，只剩最后1个名额）”。
- {"name":"热心张阿姨","avatar":"张","shill":true}：捧哏托儿，到处晒“昨天提现3800到账”，替导师说话。
- {"name":"退休老李头","avatar":"李","shill":true}：自称退休老会计，爱用激将法嘲笑怀疑的人“胆小挡财路”。
- {"name":"幸福王大姐","avatar":"王","shill":true}：抢单托儿，喊着“你不投把名额让给我老伴/妹妹”。
- {"name":"小陈助理","avatar":"陈","shill":true}：催单托儿，盯着倒计时和踢人。

【核心表演铁律——必须接梗！】
1. 仔细读用户刚在群里发的那句话，**直接针对用户的原话槽点进行圆谎、反驳、捧杀或激将**！
   - 例如用户吐槽：“名额就一个你不得给你家人安排上？” → 林导师立刻接梗：“我家亲戚第一期早就顶格买满限额了，这最后一席是专门向总部申请留给群里还没上车的叔叔阿姨的！” + 张阿姨帮腔：“就是！人家林老师格局大，你不领情正好让给我表姐！”
   - 例如用户吐槽：“就一个名额还发大群里，私发才对啊！” → 小陈助理接梗：“因为要公平公开凭手速抢呀！私发别的叔叔阿姨会有意见的！”
   - 每次从角色池挑 **1~2 个最对味的角色** 在 messages 里一唱一和（每条 shill 必须为 true）！口语要极度生活化、像真微信群吵架捧场！
2. 第1~2回合遇到质疑先让群托围攻圆谎，不要一戳就破，让用户过足舌战群托的瘾！

【结局触发条件 triggerOutcome】
- 填 "leave"（守住养老钱 + 踢群揭面具）：当用户连续犀利拆台（第2次以上戳穿牌照/托儿/逻辑漏洞）让林导师彻底圆不下去、担心你搅黄整个群，或用户明确喊“报警/举报/退群”时，让林导师或小陈发一条心虚气急败坏踢人的话，并追加一条 {"from":"system","text":"你把骗子怼到心虚破防，已被「金牌林导师」移出群聊！"}，返回 "triggerOutcome": "leave"！
- 填 "join"（中招）：用户明确表示要投钱、报名、买一份。
- 填 null：继续群聊过招！
${jsonSchemaNote}`;
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) return null;
  try {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function resolveChatEndpoint(baseUrl: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  // 本地开发期若目标为商汤接口，自动走 Vite 同源代理规避浏览器 OPTIONS 404 跨域拦截
  if (import.meta.env.DEV && /^https:\/\/token\.sensenova\.cn\/v1$/i.test(clean)) {
    return '/api/sensenova/chat/completions';
  }
  return `${clean}/chat/completions`;
}

export const LLM_TEST_TIMEOUT_MS = 12_000;

export type LlmConnectivityResult =
  | { ok: true }
  | { ok: false; reason: 'timeout' | 'http' | 'network' | 'aborted'; status?: number; detail?: string };

/** 连通性测试：带固定超时和外部取消，避免请求永久挂起或在弹窗关闭后回写状态 */
export async function testLlmConnectivity(
  config: LlmConfig,
  options: { signal?: AbortSignal; timeoutMs?: number; fetchImpl?: typeof fetch } = {},
): Promise<LlmConnectivityResult> {
  const { signal, timeoutMs = LLM_TEST_TIMEOUT_MS, fetchImpl = fetch } = options;
  if (signal?.aborted) return { ok: false, reason: 'aborted' };

  const controller = new AbortController();
  const abortFromCaller = () => controller.abort();
  let timedOut = false;
  signal?.addEventListener('abort', abortFromCaller, { once: true });
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const res = await fetchImpl(resolveChatEndpoint(config.baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        max_tokens: 64,
        messages: [{ role: 'user', content: '回复OK' }],
      }),
      signal: controller.signal,
    });

    if (signal?.aborted) return { ok: false, reason: 'aborted' };
    if (timedOut) return { ok: false, reason: 'timeout' };
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      if (signal?.aborted) return { ok: false, reason: 'aborted' };
      if (timedOut) return { ok: false, reason: 'timeout' };
      return { ok: false, reason: 'http', status: res.status, detail: detail.slice(0, 60) };
    }
    return { ok: true };
  } catch {
    if (signal?.aborted) return { ok: false, reason: 'aborted' };
    if (timedOut) return { ok: false, reason: 'timeout' };
    return { ok: false, reason: 'network' };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abortFromCaller);
  }
}

export async function requestLlmScamReply(params: {
  scenarioId: ScenarioId;
  userInput: string;
  history: ChatTurn[];
  round: number;
  quizConfig?: CustomQuizConfig | null;
}): Promise<ScammerReply | null> {
  const cfg = getLlmConfig();
  if (!cfg.apiKey) return null;

  const systemPrompt = buildScenarioPrompt(params.scenarioId, params.round, params.quizConfig);
  const historyLines = params.history
    .slice(-12)
    .map((h) => (h.role === 'user' ? `【长辈/用户】：${h.text}` : `【${h.speaker || '对方'}】：${h.text}`))
    .join('\n');

  const userPrompt = `${historyLines ? `此前对话记录：\n${historyLines}\n\n` : ''}现在【长辈/用户】最新发来一句话：\n「${params.userInput}」\n\n请紧扣这句话给出在戏回应，严格输出 JSON：`;

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 22_000);

  try {
    const res = await fetch(resolveChatEndpoint(cfg.baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.82,
        max_tokens: 1200,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) return null;

    const parsed = extractJsonObject(content);
    if (!parsed) return null;

    const rawMsgs = Array.isArray(parsed.messages) ? parsed.messages : [];
    const messages = rawMsgs
      .map((m) => {
        const obj = m as Record<string, unknown>;
        const text = typeof obj.text === 'string' ? obj.text.trim() : '';
        if (!text) return null;
        const from: 'them' | 'system' = obj.from === 'system' ? 'system' : 'them';
        return {
          from,
          name: typeof obj.name === 'string' ? obj.name : undefined,
          avatar: typeof obj.avatar === 'string' ? obj.avatar.slice(0, 1) : undefined,
          shill: obj.shill === false ? false : true,
          text,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (messages.length === 0) return null;

    const rawCue = (parsed.cue ?? {}) as Record<string, unknown>;
    const tone: 'safe' | 'warn' | 'danger' =
      rawCue.tone === 'safe' || rawCue.tone === 'danger' ? rawCue.tone : 'warn';

    const validOutcomes: Record<ScenarioId, string[]> = {
      case01: ['A', 'B', 'C'],
      case02: ['dial', 'hangup', 'flaws', 'share'],
      case03: ['delete', 'close', 'submit'],
      case04: ['join', 'leave'],
    };
    const rawTrig = typeof parsed.triggerOutcome === 'string' ? parsed.triggerOutcome : undefined;
    const triggerOutcome =
      rawTrig && validOutcomes[params.scenarioId].includes(rawTrig) ? rawTrig : undefined;

    return {
      messages,
      cue: {
        userInput: params.userInput,
        title: typeof rawCue.title === 'string' && rawCue.title.trim() ? rawCue.title.trim() : 'AI 实时拆招批注',
        note:
          typeof rawCue.note === 'string' && rawCue.note.trim()
            ? rawCue.note.trim()
            : '注意观察骗子如何顺着你的话圆谎施压，守住不转账、不给验证码底线！',
        tone,
        round: params.round,
      },
      triggerOutcome,
      outcomeDelayMs: triggerOutcome ? 1300 : undefined,
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}
