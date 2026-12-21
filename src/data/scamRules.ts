import type {
  DimensionHit,
  MatchSpan,
  RiskLevel,
  SampleCase,
  ScanResult,
  SpanLevel,
  UrlReport,
  UrlSegment,
} from '../types';

/* ==========================================================================
   照妖镜 · 纯本地六维反诈检测引擎
   所有运算在浏览器内存中完成，不发出任何网络请求。
   ========================================================================== */

interface DimensionDef {
  id: number;
  name: string;
  max: number;
  level: SpanLevel;
  reason: string;
  keywords: string[];
  patterns?: RegExp[];
}

export const DIMENSIONS: DimensionDef[] = [
  {
    id: 1,
    name: '资金与凭证红线',
    max: 45,
    level: 'critical',
    reason:
      '凡是要短信验证码、银行卡密码，或让你开屏幕共享、往「安全账户」转账的，100% 是骗子——这一步做了，钱就回不来了。',
    keywords: [
      '验证码',
      // 「密码」单独出现太容易误伤家常话（WiFi 密码、门锁密码、快递柜密码），
      // 这里只保留明确指向资金凭证的说法。
      '支付密码',
      '银行卡密码',
      '交易密码',
      '取款密码',
      '网银密码',
      '登录密码',
      '屏幕共享',
      '向日葵',
      '会议号',
      '安全账户',
      '安全账号',
      '转账',
      '汇款',
      '卡号',
      '刷单',
      // 冻结解冻类：以「认证金/解冻费/刷流水」为名诱导二次转账，
      // 都是诈骗黑话，正常银行业务不会要求客户刷流水或交认证金。
      '认证金',
      '验证金',
      '解冻金',
      '解冻费',
      '刷流水',
      '流水不足',
      '垫付',
      '代收',
      '扫码付款',
      '共享屏幕',
      '远程控制',
      '先交手续费',
      '先缴手续费',
      '领奖前先',
      '领取前先付',
      '先验资金',
      '缴纳保证金',
      '缴纳手续费',
    ],
  },
  {
    id: 2,
    name: '恐吓与限时施压',
    max: 25,
    level: 'critical',
    reason:
      '骗子故意把时间说得很紧、还不准你问家人，就是怕你冷静下来识破。真正着急的事，不会不让你核实。',
    keywords: [
      '今日24点前',
      '今日24:00',
      '24点前',
      '立即停用',
      '冻结',
      '洗钱',
      '逮捕',
      '通缉',
      '坐牢',
      '逾期',
      '失效',
      '最后名额',
      '千万别告诉',
      '切勿告知',
      '别告诉我爸',
      '别告诉我妈',
      '不许告诉',
      '马上处理',
    ],
  },
  {
    id: 3,
    name: '权威 / 亲友身份冒充',
    max: 20,
    level: 'warning',
    reason:
      '冒充官方机构或亲友换号，务必挂断后通过官方电话、官方 App 或原号码核实——对方说是谁，一点都不重要。',
    keywords: [
      '公检法',
      '公安局',
      '刑侦',
      '医保中心',
      '医保局',
      '社保',
      '电子凭证',
      '理赔',
      '百万保障',
      '客服退款',
      // 「误开通会员/保险，不取消每月扣费」钓鱼：冒充客服谎称用户被误开通
      // 付费服务，以「每月扣费」施压，再「协助取消/指导关闭」诱导共享屏幕或转账。
      // 只收带「误开通/自动开通 + 协助/指导」诈骗动作的组合，避开
      // 「我想取消会员」「关闭免密支付」「不小心开通了会员」等正常操作。
      '误开通',
      '自动为您开通',
      '不取消每月扣费',
      '协助取消',
      '指导您关闭',
      '开通了付费服务',
      '手机摔坏',
      '手机掉水里',
      '借朋友',
      '借同学',
      '新号',
      '我是你',
      '领导',
    ],
  },
  {
    id: 4,
    name: 'URL 深度安全解剖',
    max: 35,
    level: 'critical',
    reason:
      '这是典型的「李鬼网址」：把官方字样藏在前面伪装，真实域名却是高危后缀。政府网站一定以 .gov.cn 结尾。',
    keywords: [],
  },
  {
    id: 5,
    name: '高收益诱惑',
    max: 15,
    level: 'warning',
    reason:
      '承诺保本高息或天上掉馅饼，十有八九是引诱你上钩的诱饵。保本和高息，永远不可能同时成立。',
    keywords: ['保本', '稳赚', '日赚', '年化', '内幕', '双倍理赔', '双倍赔偿', '三倍赔付', '高额返现', '免费领', '零风险', '躺赚'],
  },
  {
    id: 6,
    name: '异常境外号码',
    max: 15,
    level: 'warning',
    reason:
      '+00、00852 开头属于境外来电，国内公检法和正规部门绝不会用它联系你；1069 开头的长号段多为营销群发通道。',
    keywords: [],
    patterns: [
      /\+00[\s-]?\d[\d\s-]{6,}/g,
      /00852[\s-]?\d{4}[\s-]?\d{4}/g,
      /00886[\s-]?\d{3,4}[\s-]?\d{3,4}/g,
      // 400 是正规企业客服号段，把它算进「异常境外号码」既误伤（银行、快递、
      // 电商的官方 400 都会被判风险），也不符合事实——400 是国内号码。
      // 冒充客服的套路由「客服退款」「验证码」等维度覆盖，这里不再单列。
      /(?<!\d)1069\d{5,}(?!\d)/g,
    ],
  },
];

const OFFICIAL_HOSTS = [
  'gov.cn',
  '12345.gov.cn',
  'nhsa.gov.cn',
  'mps.gov.cn',
  'chinapost.com.cn',
  'ems.com.cn',
  '10086.cn',
  '12306.cn',
  'weixin.qq.com',
  'alipay.com',
  'jd.com',
  'taobao.com',
  'sf-express.com',
  'yto.net.cn',
];

const RISKY_TLDS = ['.xyz', '.top', '.cc', '.vip', '.buzz', '.icu', '.club', '.shop', '.link', '.live'];

const SHORT_LINKS = [
  't.cn',
  'dwz.cn',
  'bit.ly',
  'url.cn',
  'suo.im',
  'sourl.cn',
  'w.url.cn',
  // 补齐常见短链，否则这些链接在照妖镜里会被判「暂未发现明显问题」。
  'tinyurl.com',
  'goo.gl',
  'is.gd',
  'cutt.ly',
  'rebrand.ly',
  't.co',
];

const GOV_TOKENS = ['gov', 'yibao', 'police'];
const BRAND_TOKENS = ['bank', 'wechat', 'alipay', 'kuaidi', 'jingdong', 'taobao', '10086'];
const COMPOUND_TLDS = ['.gov.cn', '.com.cn', '.net.cn', '.org.cn', '.edu.cn'];

const IP_HOST = /^(\d{1,3}\.){3}\d{1,3}$/;

/**
 * 第一人称自报身份，例如「我是市局刑侦支队的」「这里是医保中心」「本局」「本中心」。
 * 这是冒充类话术的核心特征——真机构不会用短信自报身份要求你配合。
 */
const SELF_CLAIM = /(?:我|我们|咱们?)\s*(?:就)?是|这里是|这边是|本(?:局|院|中心|支队|大队|行|平台|公司)/;

function isOfficialHost(host: string): boolean {
  return OFFICIAL_HOSTS.some((d) => host === d || host.endsWith(`.${d}`));
}

function splitHost(host: string): { body: string; tld: string } {
  const lower = host.toLowerCase();
  const compound = COMPOUND_TLDS.find((suffix) => lower.endsWith(suffix) && lower.length > suffix.length);
  if (compound) {
    return { body: host.slice(0, host.length - compound.length), tld: compound };
  }
  const hostParts = host.split('.');
  if (hostParts.length > 1) {
    return {
      body: hostParts.slice(0, -1).join('.'),
      tld: `.${hostParts[hostParts.length - 1]}`,
    };
  }
  return { body: host, tld: host };
}

function normalizeUrl(raw: string): string {
  if (/^https?:\/\//i.test(raw)) return raw;
  return `http://${raw}`;
}

/* --------------------------------------------------------------------------
   URL 五段解剖
   -------------------------------------------------------------------------- */
export function dissectUrl(raw: string): UrlReport {
  const hasScheme = /^https?:\/\//i.test(raw.trim());
  const normalized = normalizeUrl(raw);
  let protocol = hasScheme ? 'http:' : '';
  let host = normalized.replace(/^https?:\/\//i, '').split('/')[0].split('?')[0];
  let path = '/';

  try {
    const parsed = new URL(normalized);
    protocol = parsed.protocol;
    host = parsed.hostname;
    path = `${parsed.pathname}${parsed.search}`;
  } catch {
    const afterProtocol = normalized.replace(/^https?:\/\//i, '');
    const slashIndex = afterProtocol.indexOf('/');
    host = slashIndex >= 0 ? afterProtocol.slice(0, slashIndex) : afterProtocol;
    path = slashIndex >= 0 ? afterProtocol.slice(slashIndex) : '/';
  }

  const lowerHost = host.toLowerCase();
  const { body, tld } = splitHost(host);
  const official = isOfficialHost(lowerHost);
  const isHttps = protocol === 'https:';
  const issues: string[] = [];
  let score = 0;

  const plainHttp = hasScheme && !isHttps;
  if (plainHttp) {
    score += 10;
    issues.push('没有 HTTPS 加密（地址栏是 http://），你填的任何内容都是明文传输。');
  }

  const riskyTld = RISKY_TLDS.includes(tld.toLowerCase());
  if (riskyTld) {
    score += 25;
    issues.push(`顶级后缀 ${tld} 是几块钱就能注册的廉价域名，正规政府与机构绝不会使用。`);
  }

  const hostLabels = lowerHost.split(/[.-]/);
  const fakeGov = !official && GOV_TOKENS.some((token) => lowerHost.includes(token));
  const fakeBrand = !official && !fakeGov && BRAND_TOKENS.some((token) => hostLabels.includes(token));
  const fakeOfficial = fakeGov || fakeBrand;
  if (fakeGov) {
    score += 30;
    issues.push(`域名主体「${body}」把政府/医保字样塞在前面伪装，正规政府网站必须以 .gov.cn 结尾。`);
  } else if (fakeBrand) {
    score += 30;
    issues.push(`域名主体「${body}」冒用了快递、银行或平台字样，并非正规官网域名（实际后缀为 ${tld}）。`);
  }

  const bareIp = IP_HOST.test(host);
  if (bareIp) {
    score += 25;
    issues.push('直接用 IP 地址访问的网站，没有任何正规机构会这样提供服务。');
  }

  const shortLink = SHORT_LINKS.some((d) => lowerHost === d || lowerHost.endsWith(`.${d}`));
  if (shortLink) {
    score += 15;
    issues.push('这是短链接，点开前看不到真实地址，常被用来隐藏钓鱼站点。');
  }

  const capped = Math.min(35, score);
  const suspiciousPath = !official && /fix|verify|pay|login|auth|submit|shenhe/i.test(path);

  const segments: UrlSegment[] = [
    {
      label: '① 协议',
      value: hasScheme ? `${protocol}//` : '未填写协议',
      risk: plainHttp ? 'critical' : 'safe',
      note: plainHttp
        ? 'http 无加密，内容可被中途窃取或篡改'
        : hasScheme
          ? 'https 有传输加密，但不代表网站一定可信'
          : '地址里没写协议，浏览器会优先尝试 https；未写协议本身不扣分',
    },
    {
      label: '② 域名主体',
      value: body || host,
      risk: fakeOfficial ? 'critical' : 'safe',
      note: fakeOfficial
        ? '把官方/知名机构字样塞进前面当伪装，并不是真正的官方身份'
        : official
          ? '命中官方白名单主域名，但仍建议从官方 App 或收藏夹进入'
          : '这一段是网站的真正主人，要逐字读清',
    },
    {
      label: '③ 顶级后缀',
      value: tld,
      risk: riskyTld ? 'critical' : 'safe',
      note: riskyTld
        ? '廉价后缀，注册成本极低，跑路成本也极低'
        : tld === '.gov.cn'
          ? '正规政府机构专属后缀 .gov.cn'
          : '后缀常见，仍需结合完整域名核对',
    },
    {
      label: '④ 路径',
      value: path || '/',
      risk: suspiciousPath ? 'warning' : 'safe',
      note: suspiciousPath
        ? '路径里出现 fix / verify / pay 这类词，是钓鱼页的高频命名'
        : '路径本身不构成风险，关键看前面的主域名和后缀',
    },
    {
      label: '⑤ 综合判定',
      value: capped >= 25 ? '李鬼网址' : capped > 0 ? '存在疑点' : official ? '正规官网' : '暂未发现异常',
      risk: capped >= 25 ? 'critical' : capped > 0 ? 'warning' : 'safe',
      note:
        capped >= 25
          ? '多处特征叠加，基本可以判定为钓鱼网址，不要点、不要填。'
          : capped > 0
            ? '存在可疑特征，建议从官方 App 或官方电话另行核实。'
            : official
              ? '属于常见正规官方域名，未见伪装特征。'
              : '未发现典型钓鱼特征，但陌生链接仍建议谨慎核实。',
    },
  ];

  const verdict =
    capped >= 25
      ? '典型李鬼网址'
      : capped > 0
        ? '存在可疑迹象'
        : official
          ? '正规官方域名'
          : '暂未发现明显问题';

  return {
    raw,
    protocol,
    host,
    tld,
    path,
    segments,
    issues,
    score: capped,
    verdict,
  };
}

/* --------------------------------------------------------------------------
   输入文本里的 URL 提取
   -------------------------------------------------------------------------- */
interface RawUrl {
  raw: string;
  start: number;
  end: number;
}

export function extractUrls(text: string): RawUrl[] {
  const found: RawUrl[] = [];
  const fullUrl = /https?:\/\/[^\s\u4e00-\u9fa5，。！？；：、）】」』"'<>]+/gi;
  let match = fullUrl.exec(text);
  while (match !== null) {
    found.push({ raw: match[0], start: match.index, end: match.index + match[0].length });
    match = fullUrl.exec(text);
  }

  // 裸域名后缀必须覆盖 SHORT_LINKS 里的全部短链后缀（ly / im / cn …）。
  // 漏掉 ly、im 会让「bit.ly/xxx」「suo.im/xxx」这类最常见的裸短链完全提取不到，
  //  dissection 引擎和短链黑名单根本没机会看到它们。
  const bare = /\b(?:[a-z0-9][a-z0-9-]{0,62}\.)+(?:xyz|top|cc|vip|buzz|icu|club|shop|link|live|cn|com|net|org|info|ly|im)(?:\/[^\s\u4e00-\u9fa5，。！？；：、）】」』"'<>]*)?/gi;
  let bareMatch = bare.exec(text);
  while (bareMatch !== null) {
    const start = bareMatch.index;
    const end = start + bareMatch[0].length;
    const overlaps = found.some((u) => start < u.end && end > u.start);
    if (!overlaps && text[start - 1] !== '@') {
      found.push({ raw: bareMatch[0], start, end });
    }
    bareMatch = bare.exec(text);
  }

  return found.sort((a, b) => a.start - b.start);
}

/* --------------------------------------------------------------------------
   六维扫描
   -------------------------------------------------------------------------- */
function collectKeywordHits(text: string, def: DimensionDef): MatchSpan[] {
  const spans: MatchSpan[] = [];
  const lower = text.toLowerCase();
  def.keywords.forEach((word) => {
    const needle = word.toLowerCase();
    let from = 0;
    for (;;) {
      const idx = lower.indexOf(needle, from);
      if (idx === -1) break;
      spans.push({
        start: idx,
        end: idx + word.length,
        word: text.slice(idx, idx + word.length),
        dimension: def.id,
        dimensionName: def.name,
        reason: def.reason,
        level: def.level,
      });
      from = idx + Math.max(1, word.length);
    }
  });
  return spans;
}

function collectPatternHits(text: string, def: DimensionDef): MatchSpan[] {
  const spans: MatchSpan[] = [];
  (def.patterns ?? []).forEach((pattern) => {
    const re = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`);
    let m = re.exec(text);
    while (m !== null) {
      if (m[0].trim().length > 0) {
        spans.push({
          start: m.index,
          end: m.index + m[0].length,
          word: m[0],
          dimension: def.id,
          dimensionName: def.name,
          reason: def.reason,
          level: def.level,
        });
      }
      if (m[0].length === 0) re.lastIndex += 1;
      m = re.exec(text);
    }
  });
  return spans;
}

/** 去重叠：优先保留 critical、较长的片段 */
function resolveOverlaps(spans: MatchSpan[]): MatchSpan[] {
  const sorted = [...spans].sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    if (a.level !== b.level) return a.level === 'critical' ? -1 : 1;
    return b.end - b.start - (a.end - a.start);
  });

  const kept: MatchSpan[] = [];
  sorted.forEach((span) => {
    const overlap = kept.some((k) => span.start < k.end && span.end > k.start);
    if (!overlap) kept.push(span);
  });
  return kept.sort((a, b) => a.start - b.start);
}

function buildAdvice(level: RiskLevel, hasHits = false): string[] {
  if (level === 'high') {
    return [
      '不点击、不回拨、不给验证码：这条消息直接删除，发送方立刻拉黑。',
      '如果已经点开链接或填过信息，马上挂失银行卡，并拨打 110 与 96110 反诈专线。',
      '把这条消息截图发进家庭群，让家人一起认一遍这套话术，比一个人警惕更管用。',
    ];
  }
  if (level === 'medium') {
    return [
      '先停手：把消息转发给子女，或拨打官方客服电话（不要用消息里给的号码）核实。',
      '凡是限时处理、不许告诉家人的要求，一律按诈骗处理，不用再犹豫。',
      '需要办业务，只从官方 App 或线下大厅进入，永远不要走别人递过来的链接。',
    ];
  }
  if (hasHits) {
    return [
      '发现可疑点，但还不足以判定为骗局：先别照着做，把这条消息转发给子女一起看。',
      '凡是限时处理、不许告诉家人的要求，一律按诈骗处理，不用再犹豫。',
      '需要办业务，只从官方 App 或线下大厅进入，永远不要走别人递过来的链接。',
    ];
  }
  return [
    '暂未发现典型诈骗特征，但仍建议：陌生链接不点，验证码不给，陌生账户不转。',
    '涉及转账、汇款的请求，务必用电话或当面做第二次确认，不要只凭文字。',
    '把「醒钟」推荐给家里的长辈，多演练一次，就少一次真正的损失。',
  ];
}

export function analyzeText(input: string): ScanResult {
  const text = input ?? '';
  const allSpans: MatchSpan[] = [];
  const dimensionHits: DimensionHit[] = [];

  const rawUrls = extractUrls(text);
  const urlReports = rawUrls.map((u) => ({ rawUrl: u, report: dissectUrl(u.raw) }));

  DIMENSIONS.forEach((def) => {
    let hits: MatchSpan[] = [];
    let dimScore = def.max;
    let dimLevel: SpanLevel = def.level;
    let dimReason = def.reason;

    if (def.id === 4) {
      let maxUrlScore = 0;
      const riskyReports = urlReports.filter(({ report }) => report.score > 0);
      riskyReports.forEach(({ rawUrl: u, report }) => {
        if (report.score > maxUrlScore) maxUrlScore = report.score;
        hits.push({
          start: u.start,
          end: u.end,
          word: u.raw,
          dimension: def.id,
          dimensionName: def.name,
          reason: `${report.verdict}：${report.issues[0] ?? def.reason}`,
          level: report.score >= 25 ? 'critical' : 'warning',
        });
      });
      dimScore = Math.min(def.max, maxUrlScore);
      dimLevel = maxUrlScore >= 25 ? 'critical' : 'warning';
      if (riskyReports[0]?.report.issues[0]) {
        dimReason = riskyReports[0].report.issues[0];
      }
    } else if (def.patterns) {
      hits = collectPatternHits(text, def);
    } else {
      hits = collectKeywordHits(text, def);
    }

    if (hits.length > 0 && dimScore > 0) {
      dimensionHits.push({
        dimension: def.id,
        name: def.name,
        score: dimScore,
        max: def.max,
        hits: Array.from(new Set(hits.map((h) => h.word))).slice(0, 6),
        reason: dimReason,
        level: dimLevel,
      });
      allSpans.push(...hits);
    }
  });

  const spansRaw = resolveOverlaps(allSpans);
  const urls = urlReports.map(({ report }) => report);

  // 若文中仅包含正规官方白名单链接，且未触发任何资金、恐吓、李鬼链、高收益或境外号红线，
  // 则不把正常的机构名称（如「医保局」）误判为「身份冒充」。
  //
  // 但这个豁免必须排除「第一人称自报身份」的话术：骗子只要在消息里塞一个官方白名单域名
  // （12306.cn、taobao.com、gov.cn…），就能把「冒充公检法」整条维度抹掉、分数归零。
  // 「我是刑侦支队的」本身才是要判的东西，跟文中顺带出现的官方链接没有关系。
  const onlyOfficialUrls = urls.length > 0 && urls.every((u) => u.verdict === '正规官方域名');
  const hasHardRisk = dimensionHits.some((d) => d.dimension !== 3);
  const hasSelfClaim = SELF_CLAIM.test(text);
  const finalDimensions =
    onlyOfficialUrls && !hasHardRisk && !hasSelfClaim
      ? dimensionHits.filter((d) => d.dimension !== 3)
      : dimensionHits;
  const keptDimIds = new Set(finalDimensions.map((d) => d.dimension));
  const spans = spansRaw.filter((s) => keptDimIds.has(s.dimension));

  // 用去重后的命中片段回填各维度展示词，避免「今日24点前」与「24点前」重复列出
  finalDimensions.forEach((dim) => {
    const dimWords = Array.from(
      new Set(spans.filter((s) => s.dimension === dim.dimension).map((s) => s.word)),
    ).slice(0, 6);
    if (dimWords.length > 0) dim.hits = dimWords;
  });

  const rawScore = finalDimensions.reduce((sum, d) => sum + d.score, 0);
  const score = Math.min(100, rawScore);
  // 有命中维度但分数没到定级线（身份冒充 20、高收益诱惑 15、异常号码 15 都会落在这里）
  const hasHits = finalDimensions.length > 0;

  let level: RiskLevel = 'low';
  let levelLabel = '低风险 · 暂未发现典型套路';
  let stampText = '暂未发现';
  if (score >= 60) {
    level = 'high';
    levelLabel = '高危骗局 · 立即拉黑';
    stampText = '极高风险';
  } else if (score >= 25) {
    level = 'medium';
    levelLabel = '高度可疑 · 务必核实';
    stampText = '存在套路';
  } else if (hasHits) {
    // 命中了维度但分数不足以定级时，不能说「暂未发现」——
    // 否则顶部结论会和下面列出来的维度卡片（如「权威/亲友身份冒充」）自相矛盾，
    // 长辈很可能因此把「冒充公检法」当成没事。
    levelLabel = '低风险 · 但发现可疑点';
    stampText = '存在疑点';
  }

  const advice = buildAdvice(level, hasHits);

  let summary: string;
  if (text.trim().length === 0) {
    summary = '还没有贴入任何内容。把短信、聊天记录或网址粘到左边的信笺上，我立刻替您拆开看。';
  } else if (score >= 60) {
    summary = `这份内容命中了 ${finalDimensions.length} 个诈骗维度，风险评分 ${score} 分，属于高危骗局，请立即停止一切操作。`;
  } else if (score >= 25) {
    summary = `这份内容有 ${finalDimensions.length} 处可疑特征，风险评分 ${score} 分，先别急着照做，务必换一个渠道核实。`;
  } else if (hasHits) {
    summary = `这份内容有 ${finalDimensions.length} 处可疑特征，风险评分 ${score} 分，还不足以判定为骗局，但先别照着做，换个渠道核实更稳。`;
  } else {
    summary = `暂未发现典型诈骗套路，风险评分 ${score} 分。但涉及钱和验证码，仍要保持警惕。`;
  }

  return {
    score,
    level,
    levelLabel,
    stampText,
    spans,
    dimensions: finalDimensions,
    urls,
    advice,
    summary,
  };
}

/* --------------------------------------------------------------------------
   四条一键测试样本（真实质量，可直接复制去报警）
   -------------------------------------------------------------------------- */
export const sampleCases: SampleCase[] = [
  {
    id: 'sample-express',
    label: '假快递理赔',
    hint: '双倍赔偿 + 要验证码',
    text:
      '【中通理赔】您好，您的包裹在运输中破损，现为您办理双倍理赔88元。请点击 http://kuaidi-vip.top/pay 填写银行卡号及短信验证码领取，今日24点前失效，切勿告知他人。',
  },
  {
    id: 'sample-medical',
    label: '医保停用钓鱼链',
    hint: '李鬼域名 .xyz',
    text:
      '【医保中心通知】您的医保电子凭证已异常停用，将影响看病报销！请立即打开 http://yibao-gov-cn.xyz/verify 完成实名认证，逾期冻结账户。',
  },
  {
    id: 'sample-family',
    label: '亲友换号借钱',
    hint: '新号 + 别告诉爸妈',
    text:
      '妈，我手机掉水里摔坏了，借同学号发你。刚在外面不小心撞了人要私了，千万别告诉我爸，快帮我转账15000到这个朋友卡上，晚上回去还你！',
  },
  {
    id: 'sample-safe',
    label: '正常家常微信',
    hint: '安全对照样本',
    text:
      '妈，我这周六中午回家吃饭，给您买了您爱吃的桃酥和降压茶，您别做太多菜，路上注意天凉加件衣服。',
  },
];

export const RISK_COLOR: Record<RiskLevel, string> = {
  high: '#C81E1E',
  medium: '#B45309',
  low: '#15803D',
};
