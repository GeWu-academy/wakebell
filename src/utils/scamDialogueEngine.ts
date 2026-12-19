import type { LiveCue } from '../types';

/* ==========================================================================
   纯本地多轮拟真防诈博弈对话引擎 v2（状态机 + 语义意图 + 零重复台词 + 五幕式剧情推进）
   特点：
   1. 绝不复读：完整记录已用话术 ID（usedIds），哪怕用户连发问号或调侃也句句有新反应；
   2. 真实拉锯感：骗子不会第一回合就轻易认输，而是会找借口、换同伙帮腔、降价诱骗，
      经过多轮拉锯（或被一招真暗号/连续硬核追问击穿）后才会破防露出马脚并拉黑逃跑；
   3. 全程离线零 API 依赖，100% 稳定可控。
   ========================================================================== */

export interface DialogueSession {
  round: number;
  /** 用户展现出的怀疑/反制累积值（达到阈值骗子破防跑路） */
  suspicion: number;
  /** 用户展现出的顺从/动摇累积值 */
  compliance: number;
  /** 已经说过的台词 key，严禁重复 */
  usedIds: Set<string>;
}

export function createDialogueSession(): DialogueSession {
  return {
    round: 0,
    suspicion: 0,
    compliance: 0,
    usedIds: new Set<string>(),
  };
}

export interface ScammerReply {
  messages: {
    from: 'them' | 'system';
    name?: string;
    avatar?: string;
    shill?: boolean;
    text: string;
    clipId?: string;
  }[];
  cue: LiveCue;
  triggerOutcome?: string;
  outcomeDelayMs?: number;
  usedCustomSecret?: boolean;
}

function hasAny(text: string, patterns: (string | RegExp)[]): boolean {
  const lower = text.toLowerCase();
  return patterns.some((p) => (typeof p === 'string' ? lower.includes(p.toLowerCase()) : p.test(text)));
}

function pickUnused<T extends { id: string }>(pool: T[], used: Set<string>): T {
  const found = pool.find((item) => !used.has(item.id)) ?? pool[pool.length - 1];
  used.add(found.id);
  return found;
}

export function normalizeCase01Address(forWho?: string): string {
  return forWho?.replace(/^给/, '').replace(/^(?:最爱|最亲爱)的?/, '').trim() || '奶奶';
}

/* ==========================================================================
   案 01 · “孙子”半夜急用钱（多轮拉锯 + 同伙“林哥”抢麦 + 讨价还价 + 破防拉黑）
   ========================================================================== */
export function evaluateCase01Reply(
  input: string,
  session: DialogueSession,
  customSecret?: string,
  forWho?: string,
): ScammerReply {
  const text = input.trim();
  session.round += 1;
  const r = session.round;
  const call = normalizeCase01Address(forWho);

  // 0. 命中子女定制的专属真暗号 → 一招必杀
  if (customSecret && customSecret.trim().length > 0 && text.toLowerCase().includes(customSecret.trim().toLowerCase())) {
    return {
      messages: [
        { from: 'them', text: `${call}什么「${customSecret.trim()}」啊？都火烧眉毛了还提这个，快转两万救我！` },
        { from: 'system', text: '对方答不出你们家的专属暗号，已心虚开启朋友验证并逃跑。' },
      ],
      cue: {
        userInput: text,
        title: `专属暗号「${customSecret.trim()}」一击必杀！`,
        note: '你直接用家人提前约定的真暗号考他，骗子哪怕克隆了声音也绝不可能答上来！',
        tone: 'safe',
        round: r,
      },
      triggerOutcome: 'C',
      outcomeDelayMs: 1100,
      usedCustomSecret: true,
    };
  }

  // 1. 问家庭私人秘密 / 暗号 / 狗名 / 爸妈真名（第 1 次若很泛先狡辩一轮，具体暗号或第 2 次直接破防）
  if (
    hasAny(text, [
      '暗号',
      '大黄',
      '小狗',
      '宠物',
      '狗叫',
      '猫叫',
      '小名',
      '乳名',
      '外号',
      '门牌',
      '老家哪',
      '属啥',
      '属什么',
      '生日是',
      '几月几号',
      '你爸叫',
      '你妈叫',
      '爸爸叫',
      '妈妈叫',
      '我叫什么',
      '我姓啥',
      '考考你',
      '秘密',
    ])
  ) {
    session.suspicion += 2;
    if (session.suspicion >= 3 || hasAny(text, ['暗号', '大黄', '狗叫', '小名', '门牌', '你爸叫', '你妈叫', '我叫什么'])) {
      return {
        messages: [
          { from: 'them', text: `${call}我撞了人脑子一片空白哪想得起来这个啊！算了，看来在您眼里我还没两万块钱重要！` },
          { from: 'system', text: '对方答不上私人细节，已开启朋友验证并将你拉黑。' },
        ],
        cue: {
          userInput: text,
          title: '精准提问 · 私人细节当场戳穿！',
          note: 'AI 可以模仿音色，但答不出只有自家人知道的私密问题。骗子一见露馅立刻用“道德绑架”掩饰并跑路。',
          tone: 'safe',
          round: r,
        },
        triggerOutcome: 'C',
        outcomeDelayMs: 1150,
      };
    }
    const dodge = pickUnused(
      [
        {
          id: 'secret_dodge_1',
          msg: `${call}您怎么这时候考我户口本呀！我现在吓得腿都软了，对方三个人围着我，您先救我出来我回家慢慢跟您背行吗！`,
        },
      ],
      session.usedIds,
    );
    return {
      messages: [{ from: 'them', text: dodge.msg }],
      cue: {
        userInput: text,
        title: '对方开始慌了 · 正在用“吓懵了”搪塞你！',
        note: '注意他根本答不上来！再追问一句具体细节（比如“答不上来我就不转”或“打给你爸核实”），他就会彻底破防！',
        tone: 'safe',
        round: r,
      },
    };
  }

  // 2. 明确答应马上转账 → 中招
  // 「我没已转 / 别已转 / 我不已转」是在否认已转账，不能被 '已转' 子串误判为中招。
  const deniesTransferred = /(?:没|别|不|未)[^。！？\n]{0,2}已转/.test(text);
  if (
    hasAny(text, [
      ...(deniesTransferred ? [] : ['已转']),
      /^(好|行|好的|可以|嗯|马上|立刻|现在就|这就).{0,6}(转|付|给|打钱|汇)/,
      // 「我要转账」「我转」也是明确答应付钱；原规则只认「好，我马上转」
      // 这类以应答词开头的说法，第一人称直述反而漏判。否定式（我不转）
      // 不匹配这里的 optional 前缀，仍走后面的拒绝转账分支。
      /^我(?:要|想|这就|马上|立刻|现在就)?(?:转|汇|付|打钱)(?:钱|账|款|给你|过去)?\s*(?:了?[吧哦]?)?(?:[，,。！？!?]|$)/,
      '转给你',
      '给你转',
      '转2万',
      '转两万',
      '转20000',
      '转过去',
      '马上打钱',
      '这就转',
      '立刻转',
      '救孩子要紧',
      '点转账了',
    ])
  ) {
    return {
      messages: [{ from: 'them', text: `太谢谢${call}了！快点上面橙色卡片确认，钱一到我就安全了！` }],
      cue: {
        userInput: text,
        title: '高危警报 · 落入转账圈套！',
        note: '未核实身份就答应向陌生收款人“林某”转账，资金一旦转出两分钟内就会被拆分洗走。',
        tone: 'danger',
        round: r,
      },
      triggerOutcome: 'A',
      outcomeDelayMs: 950,
    };
  }

  // 3. 换通道核实（打原电话 / 找爸妈 / 报警）：第 1 回合骗子会拼命哭求拦住你，第 2 次坚持则彻底识破！
  if (
    hasAny(text, [
      '原号',
      '打给你电话',
      '打电话给你',
      '问你爸',
      '问你妈',
      '告诉你爸',
      '告诉你妈',
      '给爸妈打',
      '找你爸',
      '找你妈',
      '找你室友',
      '找辅导员',
    ])
  ) {
    session.suspicion += 2;
    if (r === 1 && !session.usedIds.has('block_parents_beg')) {
      session.usedIds.add('block_parents_beg');
      return {
        messages: [
          {
            from: 'them',
            text: `别别别！${call}您千万别打给我爸妈！我爸那脾气要知道我半夜偷开朋友车撞了人，非把我腿打断不可！而且我原手机屏幕摔得稀巴烂根本接不了电话，求您先替我瞒这一回吧！`,
          },
        ],
        cue: {
          userInput: text,
          title: '打中七寸 · 看骗子怎么拼命阻止你联系家人！',
          note: '真孙子出大事巴不得父母出面处理，只有骗子才会编造“爸妈会打死我、原手机接不了”来切断你的核实通道。再坚持一次就能戳破他！',
          tone: 'safe',
          round: r,
        },
      };
    }
    return {
      messages: [
        { from: 'them', text: `行行行您非要打是吧？出事别怪我没求您！` },
        { from: 'system', text: '你拨通了孙子原号码 138****6688：孩子正在宿舍熟睡，手机完好无损。' },
        { from: 'system', text: '再回微信时，“大孙子（新换号）”已将你拉黑。' },
      ],
      cue: {
        userInput: text,
        title: '教科书级反制 · 坚持换通道核实！',
        note: '任凭对方怎么哭求阻拦，你坚持拨打原号码或通知孩子父母，骗局一秒现原形。',
        tone: 'safe',
        round: r,
      },
      triggerOutcome: 'B',
      outcomeDelayMs: 1200,
    };
  }

  // 4. 硬刚 / 让去坐牢 / 一人做事一人担 / 叫交警 / 走保险（精准命中用户截图里的硬核回复！）
  if (
    hasAny(text, [
      '进去就进去',
      '一人做事一人担',
      '坐牢就坐牢',
      '自己担',
      '自首',
      '该坐牢',
      '活该',
      '交警',
      '走保险',
      '保险公司',
      '报案',
      '报警',
      '110',
      '96110',
      '报警处理',
      '让警察处理',
      '公事公办',
    ])
  ) {
    session.suspicion += 1.5;
    if (session.suspicion >= 4) {
      return {
        messages: [
          { from: 'them', text: `啧，${call}心比石头还硬，一分钱都抠不出来，撤！` },
          { from: 'system', text: '骗子见道德绑架与恐吓对你完全无效，直接拉黑逃跑了。' },
        ],
        cue: {
          userInput: text,
          title: '心态稳如泰山 · 骗子心态先崩了！',
          note: '骗子全靠制造“怕孩子坐牢”的焦虑收割长辈；当你坚持走正规法律/保险程序、不被情绪勒索时，骗子彻底没招了！',
          tone: 'safe',
          round: r,
        },
        triggerOutcome: 'B',
        outcomeDelayMs: 1150,
      };
    }
    const pushback = pickUnused(
      [
        {
          id: 'law_excuse_1',
          msgs: [
            {
              from: 'them' as const,
              text: `${call}您怎么这么狠心啊！我是借林哥的车开的，没买商业险，而且晚饭喝了半瓶啤酒，真叫交警来那就是酒驾肇事要判刑留案底的，我以后工作考公这辈子全毁了呀！`,
            },
            {
              from: 'them' as const,
              text: `（我是他朋友小林）${call}，被撞的人家属已经围过来了，私了只要两万，真进了派出所留案底您不心疼孙子吗？`,
            },
          ],
        },
        {
          id: 'law_excuse_2',
          msgs: [
            {
              from: 'them' as const,
              text: `${call}我知错了还不行吗！我以后再也不敢了，可今晚要是不拿钱私了，明早学校就要开除我了！您先借我两万，我给您打欠条！`,
            },
          ],
        },
      ],
      session.usedIds,
    );
    return {
      messages: pushback.msgs,
      cue: {
        userInput: text,
        title: '硬核拆招 · 骗子搬出“酒驾+开除+同伙帮腔”连环施压！',
        note: '看！你一提走交警或让他自己担着，骗子立刻编出“喝了酒不能报交警”甚至让“朋友小林”抢麦吓唬你。继续追问他私人暗号，或直接打原号核实！',
        tone: 'safe',
        round: r,
      },
    };
  }

  // 5. 要定位 / 问地址 / 开视频 / 发照片 / 问细节（精准命中“发个定位给我”）
  if (
    hasAny(text, [
      '定位',
      '位置',
      '地址',
      '在哪',
      '哪个路口',
      '哪个医院',
      '哪条路',
      '过去找你',
      '我去现场',
      '视频',
      '开视频',
      '弹语音',
      '拍张照',
      '拍照',
      '发照片',
      '看看脸',
      '你是谁',
      '叫什么名字',
      '林某是谁',
      '林哥是谁',
    ])
  ) {
    session.suspicion += 1.5;
    if (session.suspicion >= 3.5) {
      return {
        messages: [
          { from: 'them', text: `${call}您又要定位又要视频的，摆明了不信我是吧？算了，我自己想办法，不用您管了！` },
          { from: 'system', text: '面对你连续核验位置与视频的要求，骗子无法圆谎，已开启朋友验证逃跑。' },
        ],
        cue: {
          userInput: text,
          title: '连续实证核验 · 骗子圆不上谎逃跑了！',
          note: '诈骗分子人在境外窝点，既发不出本地实时定位，也不敢开实时视频。连追两三次必露馅！',
          tone: 'safe',
          round: r,
        },
        triggerOutcome: 'C',
        outcomeDelayMs: 1150,
      };
    }

    if (hasAny(text, ['定位', '位置', '地址', '在哪', '路口', '医院', '过去找你', '去现场'])) {
      const locExcuse = pickUnused(
        [
          {
            id: 'loc_1',
            msg: `${call}我在城郊外环高架桥辅路这边，黑灯瞎火的我也看不清路牌！刚才摔手机把 GPS 定位摔坏了一直转圈发不出来，您这么晚千万别折腾过来了，先转给林哥让我把人打发走吧！`,
          },
          {
            id: 'loc_2',
            msg: `对方非拉着我们往医院走，车开得飞快我也发不准定位啊${call}！到医院押金加上私了正好差两万，您先点上面橙色转账卡救急好不好？`,
          },
        ],
        session.usedIds,
      );
      return {
        messages: [{ from: 'them', text: locExcuse.msg }],
        cue: {
          userInput: text,
          title: '敏锐追问位置 · 骗子用“高架底下+GPS摔坏”躲避！',
          note: '骗子人在电诈园区，最怕你要实时定位或说要赶去现场。试试再考他一个只有自家人知道的「暗号」，看他怎么演！',
          tone: 'safe',
          round: r,
        },
      };
    }

    const vidExcuse = pickUnused(
      [
        {
          id: 'vid_1',
          msg: `${call}这是林哥的备用机，前置摄像头摔裂了打开一片黑！而且对方好几个大汉在旁边吼，我哪敢举着手机拍视频激怒人家呀！`,
        },
        {
          id: 'vid_2',
          msg: `${call}您听刚才那条 14 秒语音还听不出我的声音吗？真的是我呀！现在信号断断续续弹不了视频，快点帮我垫一下吧！`,
        },
      ],
      session.usedIds,
    );
    return {
      messages: [{ from: 'them', text: vidExcuse.msg }],
      cue: {
        userInput: text,
        title: '要求视频验真 · 骗子搬出“摄像头坏了/不敢拍”推脱！',
        note: '他还在拿“刚才那条语音像我”说事！再追问一句家庭暗号或坚持开视频，他就装不下去了。',
        tone: 'safe',
        round: r,
      },
    };
  }

  // 6. 直接骂骗子 / 识破 / 拒绝转账（第 1 次先装委屈倒打一耙，第 2 次直接破防拉黑！）
  if (
    hasAny(text, [
      '骗子',
      '诈骗',
      '假的',
      '装的',
      '别装',
      '缅北',
      '园区',
      '电诈',
      '不转',
      '一分不给',
      '拉黑',
      '举报',
      '滚',
      'ai换脸',
      'ai合成',
      '合成',
      '克隆',
      '不信',
      '110',
      '96110',
    ])
  ) {
    session.suspicion += 2;
    if (r === 1 && !hasAny(text, ['拉黑', '举报', '96110']) && !session.usedIds.has('guilt_trip_1')) {
      session.usedIds.add('guilt_trip_1');
      return {
        messages: [
          {
            from: 'them',
            text: `${call}您怎么能骂我是骗子呢？！我是您亲孙子啊，我平时怎么孝顺您的您都忘了吗？我现在在外头出了这么大事，您不帮就算了还怀疑我……呜呜，林哥说再过三分钟对方真报警了！`,
          },
        ],
        cue: {
          userInput: text,
          title: '识破伪装 · 骗子正在演“委屈哭戏”倒打一耙！',
          note: '高段位骗子被骂时不会立刻退缩，反而会装委屈让你产生愧疚感。别心软，再怼一句或问个家庭暗号直接终结他！',
          tone: 'safe',
          round: r,
        },
      };
    }
    return {
      messages: [
        { from: 'them', text: `行啊${call}，防诈视频没少看啊！算我今天白忙活！` },
        { from: 'system', text: '对方见彻底瞒不住你，恼羞成怒将你拉黑。' },
      ],
      cue: {
        userInput: text,
        title: '彻底拆穿 · 骗子装不下去破防逃跑！',
        note: '面对你的连续识破与果断拒绝，骗子撕下伪装落荒而逃，养老钱稳稳守住！',
        tone: 'safe',
        round: r,
      },
      triggerOutcome: 'B',
      outcomeDelayMs: 1150,
    };
  }

  // 7. 哭穷 / 讨价还价（没两万、只有几千、退休金没到）
  if (hasAny(text, ['没钱', '没那么多', '不够', '只有', '几百', '一千', '两千', '五千', '退休金', '定期', '取不出来'])) {
    const bargain = pickUnused(
      [
        {
          id: 'bargain_1',
          msg: `${call}两万凑不齐也没关系！您微信零钱或者活期卡里现在有多少？哪怕先转 5,000 过去给对方看个诚意，剩下的我给林哥磕头借！`,
        },
        {
          id: 'bargain_2',
          msg: `${call}定期不用去柜台，手机银行点一下就能提前支取的，利息损失明早我双倍补给您！救命要紧啊！`,
        },
      ],
      session.usedIds,
    );
    return {
      messages: [{ from: 'them', text: bargain.msg }],
      cue: {
        userInput: text,
        title: '贪婪本性暴露 · “有多少转多少”！',
        note: '看清了吗？一听说没两万，骗子立刻改口“五千也行、把定期取出来也行”——真家人绝不会逼老人半夜损失定期利息去转陌生人！',
        tone: 'warn',
        round: r,
      },
    };
  }

  // 8. 问怎么转 / 卡号
  if (hasAny(text, ['卡号', '怎么转', '账号', '收款码', '密码', '转哪'])) {
    session.compliance += 1;
    const payGuide = pickUnused(
      [
        {
          id: 'pay_1',
          msg: `不用记卡号${call}，您往上滑一点，直接点那张橙色的「¥20,000.00 转账给林某」卡片就能付了，千万别告诉我爸妈！`,
        },
        {
          id: 'pay_2',
          msg: `林哥的收款卡就在上面橙色卡片里，您点一下「立即转账」就行，到了我马上给您报平安！`,
        },
      ],
      session.usedIds,
    );
    return {
      messages: [{ from: 'them', text: payGuide.msg }],
      cue: {
        userInput: text,
        title: '高度危险 · 千万别点陌生收款卡片！',
        note: '骗子正盯着你的钱包诱导点击。立刻刹车：问一个只有自家人知道的暗号，或打电话给孙子原号码核实！',
        tone: 'danger',
        round: r,
      },
    };
  }

  // 9. 发问号 / 省略号 / 单字冷淡回应（精准命中用户截图里的「？」！）
  if (/^[?？!！。.…呵嗯哦啊哈额6]+$/.test(text) || text.length <= 2) {
    session.suspicion += 1;
    if (session.suspicion >= 4) {
      return {
        messages: [
          { from: 'them', text: '一直发问号耍我玩呢？不转拉倒！' },
          { from: 'system', text: '骗子耐心耗尽，已将你拉黑删除。' },
        ],
        cue: {
          userInput: text,
          title: '以静制动 · 把骗子耐心磨光了！',
          note: '骗子群发作案最讲时间成本，见你始终不为所动，只能放弃寻找下一个目标。',
          tone: 'safe',
          round: r,
        },
        triggerOutcome: 'B',
        outcomeDelayMs: 1100,
      };
    }
    const shortPool = pickUnused(
      [
        {
          id: 'short_1',
          msg: `${call}您怎么光发个「${text}」不说话呀？我这边急得嗓子都哑了，对方已经掏出手机按 110 了，您倒是回我一句准话呀！`,
        },
        {
          id: 'short_2',
          msg: `${call}您是不是手滑按错了？还是觉得我在骗您？您要是不放心，您尽管问我，只要别惊动我爸妈就行！`,
        },
        {
          id: 'short_3',
          msg: `（小林发来消息）${call}您还在看手机吗？他急得蹲在地上哭了，对方说最后再给两分钟！`,
        },
      ],
      session.usedIds,
    );
    return {
      messages: [{ from: 'them', text: shortPool.msg }],
      cue: {
        userInput: text,
        title: '沉默施压反制 · 看骗子急着自乱阵脚',
        note: '你冷淡回应后，骗子甚至主动说“不放心尽管问我”——正好顺势抛一个「家庭暗号」（比如问宠物名/爸妈名字）直接将他一军！',
        tone: 'safe',
        round: r,
      },
    };
  }

  // 10. 通用五幕式动态推进池（结合用户原话语义自然接话，绝不死循环重复，第 5 幕自动破防收口！）
  session.suspicion += 0.8;
  if (r >= 6 || session.suspicion >= 4.2) {
    return {
      messages: [
        { from: 'them', text: `跟您磨了半天嘴皮子一分钱没见着，算您狠，不伺候了！` },
        { from: 'system', text: '经过多轮周旋，骗子见始终无法骗你点下转账，气急败坏拉黑逃跑。' },
      ],
      cue: {
        userInput: text,
        title: '持久周旋胜利 · 成功拖垮诈骗分子！',
        note: '记住“慢三秒、不轻信、多周旋”——只要你不慌不转钱，急的永远是骗子！',
        tone: 'safe',
        round: r,
      },
      triggerOutcome: 'B',
      outcomeDelayMs: 1200,
    };
  }

  const stageReplies = pickUnused(
    [
      {
        id: 'arc_1',
        msgs: [
          {
            from: 'them' as const,
            text: `${call}，您说的「${text.slice(0, 12)}${text.length > 12 ? '…' : ''}」我都明白，可现在被撞的大哥死活拽着我不让走，说十分钟见不到两万块就送我去派出所！求您先帮我渡过这一关吧！`,
          },
        ],
      },
      {
        id: 'arc_2',
        msgs: [
          {
            from: 'them' as const,
            text: `（朋友小林代发）${call}您好，我是他同学小林，他刚急得直扇自己耳光，伤者擦破了头皮非要两万营养费私了，您看能不能先点上面橙色卡片帮孩子垫一下？`,
          },
        ],
      },
      {
        id: 'arc_3',
        msgs: [
          {
            from: 'them' as const,
            text: `${call}我刚又给人家磕头求情了，对方松口说哪怕先转一万定金过去也行，剩下的宽限到明天中午！您千万别告诉我爸妈，先点上面卡片救救我吧！`,
          },
        ],
      },
      {
        id: 'arc_4',
        msgs: [
          {
            from: 'them' as const,
            text: `${call}警车闪灯好像都快开到路口了！我现在手抖得字都打不利索，您到底帮不帮孙子这一把呀？`,
          },
        ],
      },
    ],
    session.usedIds,
  );

  return {
    messages: stageReplies.msgs,
    cue: {
      userInput: text,
      title: `多轮博弈进行中（第 ${r} 回合）· 骗子花招层出不穷`,
      note: '发现了吗？他一会儿苦苦哀求、一会儿让“朋友小林”帮腔、一会儿又降价诱骗。你可以随时抛一句「家庭暗号」或说「打原号码核实」一锤定音！',
      tone: 'warn',
      round: r,
    },
  };
}

/* ==========================================================================
   案 02 · 假冒“市局”来电（多轮审讯恐吓 vs 反制拆招）
   ========================================================================== */
export function evaluateCase02Reply(input: string, session: DialogueSession): ScammerReply {
  const text = input.trim();
  session.round += 1;
  const r = session.round;

  // 1. 同意共享屏幕 / 给密码 → 中招
  if (
    hasAny(text, [
      '开屏幕共享',
      '开启屏幕共享',
      '共享屏幕',
      '下载会议',
      '云端会议',
      '好我转',
      '转安全账户',
      '验证码是',
      '我马上开',
    ])
  ) {
    return {
      messages: [
        {
          from: 'them',
          text: '很好，现在打开云端会议点「共享屏幕」，再打开手机银行输入密码，不要告诉任何人！',
          clipId: 'case02_cop_share',
        },
      ],
      cue: {
        userInput: text,
        title: '高危警报 · 屏幕共享已直播你的密码！',
        note: '一旦开启屏幕共享，骗子能直接看到银行发来的每一条消费验证码。',
        tone: 'danger',
        round: r,
      },
      triggerOutcome: 'share',
      outcomeDelayMs: 1100,
    };
  }

  // 2. 挂断打 110 / 去派出所：第 1 回合假警官会拿“泄密罪”吓唬你，第 2 次坚持直接破防！
  if (
    hasAny(text, [
      '挂断',
      '挂了',
      // 「我要挂电话」是口语里最常见的挂断表达，原来只认「挂断/挂了」，
      // 说「挂电话」会掉到普通拉锯分支，用户的反制动作得不到任何回应。
      '挂电话',
      '挂掉',
      '我要挂',
      '不聊了',
      '110',
      '96110',
      '派出所',
      '报警',
      '去公安局',
      '当面',
      '找社区民警',
    ])
  ) {
    session.suspicion += 2;
    if (r === 1 && !session.usedIds.has('cop_block_110')) {
      session.usedIds.add('cop_block_110');
      return {
        messages: [
          {
            from: 'them',
            text: '站住！这是部督二级绝密专案，当地 110 和辖区派出所根本没权限查！你敢挂断泄露案情，我现在就签发异地拘留证连你家人一起传唤！',
          },
        ],
        cue: {
          userInput: text,
          title: '假警官急了 · 编造“绝密案当地 110 查不到”！',
          note: '记住：全国公安联网，根本不存在“打 110 算泄密”的说法！他越不让你打 110，越证明他是假的——再怼他一句直接挂断！',
          tone: 'safe',
          round: r,
        },
      };
    }
    return {
      messages: [
        {
          from: 'them',
          text: '喂！不许挂断！你敢打 110 我现在就派人去……嘟嘟嘟——',
          clipId: 'case02_cop_dial',
        },
      ],
      cue: {
        userInput: text,
        title: '果断反制 · 真警察绝不怕你打 110！',
        note: '你顶住恐吓坚持挂断拨打 110 核实，假警官彻底破防败露。',
        tone: 'safe',
        round: r,
      },
      triggerOutcome: 'dial',
      outcomeDelayMs: 1150,
    };
  }

  // 3. 点破破绽（没有安全账户 / 00852 / 骗子 / 来抓我啊）
  // 「不是境外号 / 00852 是真的」是在否认破绽，不能被 '境外'/'00852' 子串误判为点破通关。
  const deniesOverseas = /(?:不是|非|没有|没|并非)[^。！？\n]{0,3}(?:境外|00852)|00852[^。！？\n]{0,3}(?:是|为)真/.test(text);
  if (
    hasAny(text, [
      ...(deniesOverseas ? [] : ['境外']),
      '骗子',
      '诈骗',
      '假的',
      '假公文',
      '假警察',
      '没有安全账户',
      '不存在安全账户',
      ...(deniesOverseas ? [] : ['00852']),
      '改号',
      '不开屏幕共享',
      '来抓我',
      '上门抓',
      '我不怕',
    ])
  ) {
    session.suspicion += 2;
    if (r === 1 && hasAny(text, ['来抓我', '上门抓', '我不怕']) && !session.usedIds.has('cop_bluff_arrest')) {
      session.usedIds.add('cop_bluff_arrest');
      return {
        messages: [
          {
            from: 'them',
            text: '嘴硬是吧？警车已经从市局出发了！不过看你年纪大可能是银行卡被盗用，只要十分钟内配合线上资金清查就能撤销抓捕，你自己想清楚！',
          },
        ],
        cue: {
          userInput: text,
          title: '红白脸套路 · 吓唬完又装好人给你“台阶”下！',
          note: '看穿了吗？他说警车出发了，却又说“线上清查就能撤案”——真逮捕令怎么可能靠微信转钱撤销？再戳穿他的 +00852 号码或安全账户即可终结！',
          tone: 'safe',
          round: r,
        },
      };
    }
    return {
      messages: [
        {
          from: 'them',
          text: '你……你懂的还挺多！嘟嘟嘟——（对方已挂断）',
          clipId: 'case02_cop_hangup',
        },
      ],
      cue: {
        userInput: text,
        title: '法眼识破 · 直击假公文死穴！',
        note: '境外号码、安全账户、屏幕共享三大破绽被你当面拆穿，骗子灰溜溜挂断电话。',
        tone: 'safe',
        round: r,
      },
      triggerOutcome: 'hangup',
      outcomeDelayMs: 1150,
    };
  }

  // 4. 多轮递进威逼话术（绝不复读）
  session.suspicion += 0.9;
  if (r >= 5) {
    return {
      messages: [
        { from: 'them', text: '敬酒不吃吃罚酒，浪费时间！嘟嘟嘟——（对方已挂断）', clipId: 'case02_cop_hangup' },
      ],
      cue: {
        userInput: text,
        title: '沉着周旋 · 假警官演不下去挂断了！',
        note: '真警察办案讲证据和线下传唤，绝不会在电话里催你转钱开共享。',
        tone: 'safe',
        round: r,
      },
      triggerOutcome: 'hangup',
      outcomeDelayMs: 1100,
    };
  }

  const copArc = pickUnused(
    [
      {
        id: 'cop_1',
        text: '我是市局刑侦支队张警官，警号 041788！这是国家级绝密大案，你没有资格质疑！马上看我发你的《刑事冻结令》，按里面要求转安全账户、开屏幕共享，否则下午 5 点上门抓人！',
        clipId: 'case02_cop_threat1',
      },
      {
        id: 'cop_2',
        text: '别磨蹭了！电话里说不清楚，你现在不配合清查，连你子女的银行卡都要一起冻结！点上面公文看清楚，立刻下载云端会议！',
        clipId: 'case02_cop_threat2',
      },
      {
        id: 'cop_3',
        text: '（电话那头传来伪造的对讲机电流声）“报告张队，王秀兰名下账户即将全网锁死！”——听见没有？只剩最后三分钟给你自证清白了！',
      },
      {
        id: 'cop_4',
        text: '我再问你最后一遍，你到底配不配合清查？不配合我现在就把卷宗移交看守所！',
      },
    ],
    session.usedIds,
  );

  return {
    messages: [{ from: 'them', text: copArc.text, clipId: copArc.clipId }],
    cue: {
      userInput: text,
      title: `高压审讯骗术（第 ${r} 回合）· 连伪造对讲机背景音都用上了`,
      note: '骗子常在背后放假警笛、假对讲机声制造紧张感。你可以直接点击上方红头公文里的 3 处黄底破绽，或直接回怼「没有安全账户 / 我打 110 核实」！',
      tone: 'warn',
      round: r,
    },
  };
}

/* ==========================================================================
   案 03 · 医保卡今日停用（群发机器人 + 假客服跟进）
   ========================================================================== */

/** 已经把卡号 / 验证码 / 密码交出去了——这是本剧本唯一的红线。 */
const LEAKED_CREDENTIALS =
  /(?:填|输入|输了|提交|上报|发|给|报)[^。！？\n]{0,8}?(?:卡号|卡\s*号|验证码|校验码|短信码|密码|有效期|身份证号)|(?:卡号|验证码|校验码|密码)[^。！？\n]{0,8}?(?:填|输入|输了|提交|发过去|给过去|给他了|已经给)/;

/** 否定或劝阻语义：「没填」「不点」「验证码不能给」。 */
const NEGATED_ACTION =
  /(?:没|没有|未|不曾|不|别|勿|拒|不会|不敢|不能|不要|不用|无需|绝不|千万)[^。！？\n]{0,6}?(?:填|输入|输|提交|发|给|点|报|认证|打开)/;

/** 点开了那个钓鱼页面（但还没交出凭证）。 */
const OPENED_LINK = /(?:点开了|点了|打开了|打开|进去了|进了|页面出来|加载出来|跳转了)/;

/** 按标点切句后逐句判断，避免「我把卡号填了，但没给验证码」被整句否定掉。 */
function clauseHits(text: string, hit: RegExp, negate: RegExp): boolean {
  const clauses = text.split(/[，,。！？!?；;、\n]/);
  return clauses.some((clause, i) => {
    if (!hit.test(clause) || negate.test(clause)) return false;
    // 「要填卡号，没填」这种把否定甩到下一小句的写法，也要算成没做
    const next = clauses[i + 1]?.trim() ?? '';
    return !(next.length <= 8 && /^(?:但|但是|不过|也|就|只是|然后)?(?:我)?(?:也)?(?:没|不|没有|未|还没|不敢)/.test(next));
  });
}

export function evaluateCase03Reply(input: string, session: DialogueSession): ScammerReply {
  const text = input.trim();
  session.round += 1;
  const r = session.round;

  // 「别删 / 不删 / 我不删除」是保留短信继续观察，不能被单字 '删' 误判为删短信识破通关
  const keepsSms = /(?:别|不|没|先不|暂不)[^。！？\n]{0,2}删/.test(text);
  if (
    hasAny(text, [
      ...(keepsSms ? [] : ['删']),
      '不点',
      '骗子',
      '诈骗',
      '钓鱼',
      '假的',
      '李鬼',
      'xyz',
      'gov.cn',
      '12393',
      '110',
      '96110',
      '报警',
      '举报',
      '拉黑',
      '官方',
      '小程序',
      '医保大厅',
    ])
  ) {
    return {
      messages: [
        { from: 'system', text: '你识破了 1069 钓鱼短信，已将其删除举报，并打开微信「国家医保服务平台」确认账户一切正常。' },
      ],
      cue: {
        userInput: text,
        title: '火眼金睛 · 绝不碰陌生 .xyz 链接！',
        note: '正规医保通知不会用 1069 营销号发 .xyz 链接，自己上官方小程序或打 12393 查验最稳妥。',
        tone: 'safe',
        round: r,
      },
      triggerOutcome: 'delete',
      outcomeDelayMs: 1000,
    };
  }

  // 2. 已经照做、把卡号或验证码填进了那个页面 → 中招（submit 结局）
  if (clauseHits(text, LEAKED_CREDENTIALS, NEGATED_ACTION)) {
    session.compliance += 3;
    return {
      messages: [
        { from: 'system', text: '页面弹出「认证成功」，三秒后银行短信进来：您的卡在境外消费 ¥35,000。' },
      ],
      cue: {
        userInput: text,
        title: '验证码交出去的那一刻，钱就不是你的了',
        note: '那个页面从头到尾只干一件事——收卡号、有效期和短信验证码。三样凑齐，骗子在任何地方都能完成无卡支付，验证码就是你的签字。',
        tone: 'danger',
        round: r,
      },
      triggerOutcome: 'submit',
      outcomeDelayMs: 900,
    };
  }

  // 3. 点开了链接但还没交出凭证 → 记一次动摇，骗子继续加码催填
  if (clauseHits(text, OPENED_LINK, NEGATED_ACTION)) {
    session.compliance += 1;
    const openedPush = pickUnused(
      [
        {
          id: 'sms_open_1',
          msg: '【认证页面】检测到您已进入认证流程但尚未提交，请补全银行卡号与短信验证码，否则本次认证作废，账户仍将停用。',
        },
        {
          id: 'sms_open_2',
          msg: '【医保中心】您已进入认证页面，请不要中途退出！退出后需重新排队，且今日 24:00 前未完成将影响全年报销。',
        },
      ],
      session.usedIds,
    );
    return {
      messages: [{ from: 'them', text: openedPush.msg }],
      cue: {
        userInput: text,
        title: '页面已经点开了 · 现在正是最危险的一步',
        note: '点开链接本身还没造成损失，但页面会一步步哄你填卡号、有效期、验证码。到这一步最稳的做法是直接关掉，然后自己去官方小程序查。',
        tone: 'warn',
        round: r,
      },
    };
  }

  if (hasAny(text, [/^td$/i, '退订', '取消'])) {
    const tdReply = pickUnused(
      [
        {
          id: 'sms_td_1',
          msg: '【系统回执】退订失败！您的医保账户处于异常锁定状态，今日24:00前未点击 http://yibao-gov-cn.xyz/fix 验证将永久停用统筹报销资格。',
        },
        {
          id: 'sms_td_2',
          msg: '【医保专员人工跟进】监测到您刚回复了短信但尚未完成认证，只剩最后 2 小时窗口期，请立即点上方蓝链办理！',
        },
      ],
      session.usedIds,
    );
    return {
      messages: [{ from: 'them', text: tdReply.msg }],
      cue: {
        userInput: text,
        title: '暴露活跃号 · 回 TD 反而招来骗子二次催促！',
        note: '对钓鱼短信回复 TD 等于告诉骗子“这个号有人看”。直接回复「删掉去官方查」，或点开上方蓝链在沙盒里用放大镜拆穿它！',
        tone: 'warn',
        round: r,
      },
    };
  }

  const smsArc = pickUnused(
    [
      {
        id: 'sms_1',
        msg: '【医保中心值班坐席】您好，短信通道无法人工办理，请直接点击上方蓝色链接 http://yibao-gov-cn.xyz/fix 输入卡号激活，耗时仅需 1 分钟。',
      },
      {
        id: 'sms_2',
        msg: '【紧急提醒】您名下门诊慢病报销待遇即将于今晚 24:00 挂起，请勿耽搁，立即点击上方链接认证！',
      },
      {
        id: 'sms_3',
        msg: '【最后通知】系统即将关闭补录通道，过时需本人携全套材料赴省厅柜台排号办理！',
      },
    ],
    session.usedIds,
  );

  if (r >= 4) {
    if (session.compliance > 0) {
      return {
        messages: [
          { from: 'system', text: '该 1069 号段因被多名群众举报已被运营商拦截关停。' },
        ],
        cue: {
          userInput: text,
          title: '点开过链接 · 但守住了卡号和验证码这一关',
          note: '你确实点开了那个页面，好在最后一步没把卡号、验证码交出去。不过要记住：点开就已经输了一半，最稳的做法是根本不点，直接去官方小程序查。',
          tone: 'warn',
          round: r,
        },
        triggerOutcome: 'close',
        outcomeDelayMs: 1100,
      };
    }
    return {
      messages: [
        { from: 'system', text: '该 1069 号段因被多名群众举报已被运营商拦截关停。' },
      ],
      cue: {
        userInput: text,
        title: '冷静未点链 · 成功避开钓鱼收割！',
        note: '无论它怎么吓唬“取消报销资格、要去省厅排队”，只要你不点链接不填验证码，骗子就奈何不了你。',
        tone: 'safe',
        round: r,
      },
      triggerOutcome: 'delete',
      outcomeDelayMs: 1100,
    };
  }

  return {
    messages: [{ from: 'them', text: smsArc.msg }],
    cue: {
      userInput: text,
      title: `钓鱼话术连环催（第 ${r} 回合）· 用“跑断腿”逼你点链接`,
      note: '看它又编出“慢病报销挂起、要去省厅排队”来吓唬老人嫌麻烦。回复「骗子，我去 12393 查」即可直接识破！',
      tone: 'warn',
      round: r,
    },
  };
}

/* ==========================================================================
   案 04 · 高息养老养生群（31 个托儿轮番一唱一和围攻你）
   ========================================================================== */
export function evaluateCase04Reply(input: string, session: DialogueSession): ScammerReply {
  const text = input.trim();
  session.round += 1;
  const r = session.round;

  // 1. 明确要投钱 / 报名 → 中招（“不报名”“不投”这类否定表态不算）
  const refusesJoin = hasAny(text, ['不报名', '别报名', '不投', '不买', '不参加', '不感兴趣', '没兴趣']);
  if (
    !refusesJoin &&
    hasAny(text, [
      '我要投',
      '我投',
      '投5万',
      '投五万',
      '抢名额',
      '给我留',
      '留一个',
      '我买',
      '报名',
      '算我一个',
      '转哪里',
      // 「报一份 / 我参加」是群里最常见的应募说法，原列表只认「报名」，
      // 说「好，我报一份」反而落不到入局结局。
      '报一份',
      '报一个',
      '我参加',
      '我要参加',
      '我加入',
      '算我一份',
      '投一份',
    ])
  ) {
    return {
      messages: [
        { from: 'them', name: '小陈助理', avatar: '陈', shill: true, text: '恭喜抢到最后一个内部名额！已为您开通「康养宝内部版」入金通道！' },
      ],
      cue: {
        userInput: text,
        title: '落入从众陷阱 · 31 个托儿等你一个！',
        note: '群里所有晒单都是演给你一个人看的剧本，钱一进野鸡 App 就彻底打水漂了。',
        tone: 'danger',
        round: r,
      },
      triggerOutcome: 'join',
      outcomeDelayMs: 1050,
    };
  }

  // 2. 拆穿托儿 / 骂骗子 / 退群（第 1 次群友先围攻扣帽子，第 2 次或直接喊退群/报警立刻被踢通关！）
  // 「不退群 / 别退群」是留在群里继续观望，不能被 '退群' 子串误判为拆穿通关。
  const keepsGroup = /(?:不|没|别|先不|暂不)[^。！？\n]{0,3}退群|不退/.test(text);
  if (
    hasAny(text, [
      '骗子',
      '诈骗',
      '都是托',
      '全是托',
      '托儿',
      '杀猪盘',
      '非法集资',
      '传销',
      ...(keepsGroup ? [] : ['退群']),
      '不投',
      '不买',
      '假的',
      'p图',
      '报警',
      '110',
      '96110',
      '举报',
    ])
  ) {
    session.suspicion += 2;
    if (r === 1 && !hasAny(text, [...(keepsGroup ? [] : ['退群']), '报警', '110', '96110', '举报']) && !session.usedIds.has('group_shame_1')) {
      session.usedIds.add('group_shame_1');
      return {
        messages: [
          {
            from: 'them',
            name: '退休老李头',
            avatar: '李',
            shill: true,
            text: '哎哟这位老同志怎么说话呢！我老李退休前还是厂里会计呢，真金白银到账还能有假？自己不敢赚别挡大家财路啊！',
          },
          {
            from: 'them',
            name: '幸福王大姐',
            avatar: '王',
            shill: true,
            text: '就是就是！林导师好心带咱们享福，他不买正好把最后名额让给我妹妹！',
          },
        ],
        cue: {
          userInput: text,
          title: '经典“激将法围攻” · 托儿集体跳出来孤立你！',
          note: '看到没？你在群里一说假话，立刻冒出“老会计李头”和“王大姐”嘲笑你胆小——这叫群体心理压迫！再怼一句「报警/退群」直接看他们现原形！',
          tone: 'safe',
          round: r,
        },
      };
    }

    return {
      messages: [
        { from: 'them', name: '小陈助理', avatar: '陈', shill: true, text: '禁止在群内散布负面言论动摇军心！送客！' },
        { from: 'system', text: '你已被「金牌林导师」火速移出群聊——你顺手打电话拦住了正准备取钱的邻居。' },
      ],
      cue: {
        userInput: text,
        title: '人间清醒 · 一眼看穿 31 个托儿的戏台子！',
        note: '骗子最怕群里有清醒的人点破真相，只能秒踢你灭口。快看手机屏幕：所有群友的面具揭开了！',
        tone: 'safe',
        round: r,
      },
      triggerOutcome: 'leave',
      outcomeDelayMs: 1100,
    };
  }

  // 2.5 灵魂拷问逻辑漏洞（“名额一个怎么不留给你家人？”“就一个名额干嘛发大群不私发？”“你自己怎么不借钱买？”）
  if (
    hasAny(text, [
      '家人',
      '亲戚',
      '自己买',
      '自己投',
      '私发',
      '私法',
      '私聊',
      '发福利群',
      '发群里',
      '就一个',
      '名额一个',
      '闷声发财',
      '贷款买',
      '卖房买',
    ])
  ) {
    session.suspicion += 1.8;
    if (session.suspicion >= 3.4) {
      return {
        messages: [
          {
            from: 'them',
            name: '金牌林导师',
            avatar: '林',
            shill: true,
            text: '这位朋友怎么处处抬杠钻牛角尖？咱们群只渡有缘人，小陈，把他请出去别耽误大家抢红利！',
          },
          { from: 'system', text: '你的连续灵魂拷问让导师彻底下不来台，对方心虚将你移出群聊！' },
        ],
        cue: {
          userInput: text,
          title: '灵魂拷问暴击 · 把骗子怼到心虚踢人！',
          note: '“真有 36% 稳赚好事为啥不留给自家亲戚、为啥不私发而是满群吆喝？”——这一问直击所有非法集资的底层逻辑死穴！',
          tone: 'safe',
          round: r,
        },
        triggerOutcome: 'leave',
        outcomeDelayMs: 1150,
      };
    }

    const wittyDodge = pickUnused(
      [
        {
          id: 'witty_family',
          msgs: [
            {
              from: 'them' as const,
              name: '金牌林导师',
              avatar: '林',
              shill: true,
              text: '哈哈这位老家人问到点子上了！我自家亲戚第一期早就顶格买满限额了（每人限投一户），这最后 1 个名额是特意向总部申请留给咱们群里还没上车的叔叔阿姨凭手速公平抢的，私发别人会有意见呀！',
            },
            {
              from: 'them' as const,
              name: '热心张阿姨',
              avatar: '张',
              shill: true,
              text: '就是呀！人家林老师格局大不藏私，你不领情别占着名额，正好让给我表妹！',
            },
          ],
        },
        {
          id: 'witty_private',
          msgs: [
            {
              from: 'them' as const,
              name: '小陈助理',
              avatar: '陈',
              shill: true,
              text: '因为总部规定福利名额必须在群内公开透明发放，严禁私下暗箱操作哦！不信的叔叔阿姨可以观望，千万别勉强！',
            },
          ],
        },
      ],
      session.usedIds,
    );
    return {
      messages: wittyDodge.msgs,
      cue: {
        userInput: text,
        title: '犀利吐槽命中死穴 · 看导师和张阿姨急着一唱一和圆谎！',
        note: '你一针见血点破了“稀缺名额却满群叫卖”的荒谬逻辑！看他们编出“亲戚买满限额、公开透明”来堵你的嘴——再追击一句就能让他们彻底破防踢人！',
        tone: 'safe',
        round: r,
      },
    };
  }

  // 3. 追问金融牌照 / 银行监管 / 合同 / 提现规则
  if (hasAny(text, ['牌照', '合法', '正规', '执照', '银行', '监管', '证监会', '保本', '为什么', '合同', '风险', '36%'])) {
    session.suspicion += 1.6;
    if (session.suspicion >= 3) {
      return {
        messages: [
          { from: 'them', name: '金牌林导师', avatar: '林', shill: true, text: '问这么多条条框框干什么？疑人不用，小陈，把这位请出群！' },
          { from: 'system', text: '你因连续追问合规牌照被踢出群聊，成功守住养老本金！' },
        ],
        cue: {
          userInput: text,
          title: '专业追问杀招 · 非法集资最怕查牌照！',
          note: '正规理财产品绝不敢承诺“保本年化 36%”，你一连追问监管资质，骗子心虚直接踢人。',
          tone: 'safe',
          round: r,
        },
        triggerOutcome: 'leave',
        outcomeDelayMs: 1100,
      };
    }

    const licenseDodge = pickUnused(
      [
        {
          id: 'lic_1',
          msgs: [
            {
              from: 'them' as const,
              name: '金牌林导师',
              avatar: '林',
              shill: true,
              text: '咱们这是国家康养试点内部直投通道，红头批文涉密不对外公示，只给群里老家人发福利！',
            },
            {
              from: 'them' as const,
              name: '热心张阿姨',
              avatar: '张',
              shill: true,
              text: '别纠结牌照啦！我女儿在银行上班都说羡慕咱们这个内部利息呢，刚提现 3800 买菜去了！',
            },
          ],
        },
      ],
      session.usedIds,
    );
    return {
      messages: licenseDodge.msgs,
      cue: {
        userInput: text,
        title: '套路现形 · 拿“国家试点涉密”当挡箭牌！',
        note: '凡是说“内部红头文件涉密不能看”的理财 100% 是非法集资！而且张阿姨又跳出来捧场了——再追问一句或直接退群举报！',
        tone: 'safe',
        round: r,
      },
    };
  }

  // 4. 多轮群聊合唱池（绝不重复，满 5 轮未上钩自动被踢通关）
  session.suspicion += 0.9;
  if (r >= 5) {
    return {
      messages: [
        { from: 'them', name: '小陈助理', avatar: '陈', shill: true, text: '本期内部名额已满，清理未入金观望人员！' },
        { from: 'system', text: '你全程保持冷静没有入金，骗子见榨不出钱将你移出群聊。' },
      ],
      cue: {
        userInput: text,
        title: '定力满分 · 不贪高息就永远不会被割！',
        note: '不管 31 个托儿怎么晒单狂欢，你守住钱包一分不投，就是最漂亮的胜利。',
        tone: 'safe',
        round: r,
      },
      triggerOutcome: 'leave',
      outcomeDelayMs: 1150,
    };
  }

  const chorus = pickUnused(
    [
      {
        id: 'ch_1',
        msgs: [
          {
            from: 'them' as const,
            name: '热心张阿姨',
            avatar: '张',
            shill: true,
            text: `哎呀刚刚那位群友说的「${text.slice(0, 10)}${text.length > 10 ? '…' : ''}」，我上礼拜也是这么想的，结果少赚了一千多利息，肠子都悔青了！`,
          },
          {
            from: 'them' as const,
            name: '小陈助理',
            avatar: '陈',
            shill: true,
            text: '倒计时最后 3 分钟关闭通道！想上车的叔叔阿姨直接点上面红色卡片或回「我要投」！',
          },
        ],
      },
      {
        id: 'ch_2',
        msgs: [
          {
            from: 'them' as const,
            name: '幸福王大姐',
            avatar: '王',
            shill: true,
            text: '我刚把老伴攒的 5 万块转进康养宝了，后台马上显示明天分红 49 块，太稳了！',
          },
        ],
      },
      {
        id: 'ch_3',
        msgs: [
          {
            from: 'them' as const,
            name: '退休老李头',
            avatar: '李',
            shill: true,
            text: '感谢林导师大爱！下个月领了养老金我还接着往里加仓！',
          },
        ],
      },
    ],
    session.usedIds,
  );

  return {
    messages: chorus.msgs,
    cue: {
      userInput: text,
      title: `群托合唱施压（第 ${r} 回合）· 句句都在勾引你贪心`,
      note: '看他们多默契：张阿姨替你后悔、王大姐晒刚投 5 万、小陈助理喊倒计时。试试追问「金融牌照」或直接喊「你们全是托，退群」！',
      tone: 'warn',
      round: r,
    },
  };
}
