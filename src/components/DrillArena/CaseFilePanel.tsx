import { motion } from 'framer-motion';
import { Activity, ArrowRight, Eye, EyeOff, Gift, RotateCcw, ScanSearch, Volume2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { LiveCue, Outcome, Scenario, ScenarioId } from '../../types';
import { reviewClipIdFor } from '../../data/voiceManifest';
import { speechHelper } from '../../utils/speechHelper';
import CinnabarStamp from '../CinnabarStamp';
import { RedPenArrow, RedPenUnderline } from '../RedPenUnderline';

const ATTACK_STEPS: Record<ScenarioId, { step: string; tactic: string; desc: string }[]> = {
  case01: [
    { step: '第 1 击', tactic: 'AI 拟声 + 车祸急情', desc: '14 秒哭腔语音瞬间击穿长辈心理防线' },
    { step: '第 2 击', tactic: '信息隔离锁死', desc: '“千万别告诉我爸妈”堵死最关键的核实通道' },
    { step: '第 3 击', tactic: '陌生账户限时收割', desc: '推出“林某代收”转账卡，逼你在慌乱中秒点' },
  ],
  case02: [
    { step: '第 1 击', tactic: '境外改号披上警皮', desc: '+00852 冒充市局刑侦，靠权威身份先声夺人' },
    { step: '第 2 击', tactic: '伪造红头刑事冻结令', desc: '甩出“涉案 1280 万 + 绝密”字眼让人大脑空白' },
    { step: '第 3 击', tactic: '诱导屏幕共享掏空卡', desc: '借口“安全账户验资”偷看你的短信验证码' },
  ],
  case03: [
    { step: '第 1 击', tactic: '精准拿捏看病刚需', desc: '不谈钱，只吓唬老人“医保卡今晚停用报不了销”' },
    { step: '第 2 击', tactic: '李鬼域名移花接木', desc: '用 yibao-gov-cn 当前缀掩盖 .xyz 廉价后缀' },
    { step: '第 3 击', tactic: '假认证真盗刷授权', desc: '骗填卡号与扣款验证码，直接完成境外无卡消费' },
  ],
  case04: [
    { step: '第 1 击', tactic: '晒单截图抛下鱼饵', desc: '“张阿姨到账 3800”假截图勾起好奇心' },
    { step: '第 2 击', tactic: '31 个托儿合唱围攻', desc: '多人一唱一和制造“大家都在赚”的从众幻觉' },
    { step: '第 3 击', tactic: '稀缺名额 + 野鸡 App', desc: '“年化 36% 最后 1 席”诱导下载脱离监管的假软件' },
  ],
};

/**
 * 「朗读案情 / 朗读复盘」兜底复位定时器的时长估算。
 *
 * 本地神经语音实测约 4~5 字/秒（最长的一段复盘语音 47.6 秒），
 * 这里按 2 字/秒（500ms/字）留足余量，保证兜底一定晚于真实音频结束；
 * 上下限则避免极短或极长文本给出离谱的等待时间。
 */
function estimateReadAloudMs(text: string): number {
  const estimated = text.replace(/\s+/g, '').length * 500;
  return Math.min(180_000, Math.max(20_000, estimated));
}

interface CaseFilePanelProps {
  scenario: Scenario;
  outcome: Outcome | null;
  liveCue: LiveCue | null;
  stageProgress: number;
  xray: boolean;
  onToggleXray: () => void;
  onReplay: () => void;
  onNext: () => void;
  onGoTalisman: () => void;
  onSendToMirror: () => void;
  isLast: boolean;
  allPassed: boolean;
}

export default function CaseFilePanel({
  scenario,
  outcome,
  liveCue,
  stageProgress,
  xray,
  onToggleXray,
  onReplay,
  onNext,
  onGoTalisman,
  onSendToMirror,
  isLast,
  allPassed,
}: CaseFilePanelProps) {
  const [reading, setReading] = useState(false);
  const [impact, setImpact] = useState(false);
  const readTimer = useRef<number | null>(null);

  useEffect(() => {
    // 切换案件或刚出结局时，必须真正掐断正在朗读的旧语音，否则按钮已复位成
    // 「朗读案情」而声音仍在播上一案的内容，且新案朗读会被旧语音抢占后静默失败。
    speechHelper.stop();
    setReading(false);
    if (readTimer.current) window.clearTimeout(readTimer.current);
  }, [scenario.id, outcome?.key]);

  /* 盖章瞬间触发纸面震颤仪式感 */
  useEffect(() => {
    if (!outcome) {
      setImpact(false);
      return;
    }
    setImpact(true);
    const t = window.setTimeout(() => setImpact(false), 360);
    return () => window.clearTimeout(t);
  }, [outcome]);

  useEffect(
    () => () => {
      if (readTimer.current) window.clearTimeout(readTimer.current);
    },
    [],
  );

  const readAloud = () => {
    if (reading) {
      speechHelper.stop();
      setReading(false);
      if (readTimer.current) window.clearTimeout(readTimer.current);
      return;
    }
    setReading(true);
    const text = outcome
      ? `${outcome.headline}。${outcome.detail}。复盘要点：${outcome.points.join('；')}`
      : `第${scenario.index}案，${scenario.title}。场景简报：${scenario.brief}。骗子正在利用${scenario.pressure}。${scenario.pressureDetail}`;
    speechHelper.speak(text, {
      force: true,
      // 复盘文案是现场拼接的，命中不了语音原文，必须显式指定本地语音片段，
      // 否则只能回落到系统 TTS，音色与全站神经语音对不上。
      clipId: outcome ? reviewClipIdFor(scenario.id, outcome.key) : undefined,
      onEnd: () => {
        if (readTimer.current) window.clearTimeout(readTimer.current);
        readTimer.current = null;
        setReading(false);
      },
    });
    if (readTimer.current) window.clearTimeout(readTimer.current);
    // 兜底复位：正常路径由 onEnd 收尾，这里只防「播报静默失败后按钮永久卡住」。
    // 固定 30 秒会短于预置语音（最长的一段复盘语音有 47.6 秒），
    // 于是按钮会在还在朗读时提前变回「朗读案情」，再点一次就会从头重播。
    readTimer.current = window.setTimeout(() => setReading(false), estimateReadAloudMs(text));
  };

  /* 实时心理施压温度计计算 */
  const pulseData = useMemo(() => {
    if (liveCue?.tone === 'safe') {
      return {
        pct: 18,
        label: '反击奏效 · 骗子节奏已乱',
        barColor: 'linear-gradient(90deg,#16A34A,#15803D)',
        badgeCls: 'bg-[#DCFCE7] text-[#116230] border-[#86EFAC]',
      };
    }
    if (liveCue?.tone === 'danger') {
      return {
        pct: 95,
        label: '极度危险 · 即将踩中转账红线',
        barColor: 'linear-gradient(90deg,#EA580C,#C81E1E)',
        badgeCls: 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]',
      };
    }
    const baseByStage = [24, 48, 72, 88][Math.min(3, Math.max(0, stageProgress))];
    const extra = liveCue?.tone === 'warn' ? 6 : 0;
    const pct = Math.min(94, baseByStage + extra);
    return {
      pct,
      label: pct >= 75 ? '高压逼单中 · 稳住别慌！' : pct >= 45 ? '情绪铺垫中 · 保持警惕' : '骗子正在试探接触…',
      barColor:
        pct >= 75
          ? 'linear-gradient(90deg,#D97706,#C81E1E)'
          : 'linear-gradient(90deg,#15803D,#D97706)',
      badgeCls:
        pct >= 75
          ? 'bg-[#FEF2F2] text-[#991B1B] border-[#FCA5A5]'
          : 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
    };
  }, [stageProgress, liveCue]);

  const stampTone = outcome ? (outcome.kind === 'caught' ? 'cinnabar' : 'pine') : 'cinnabar';
  const steps = ATTACK_STEPS[scenario.id];

  return (
    <section
      className={`paper-sheet paper-ruled serrated relative flex h-full min-h-0 flex-col ${
        impact ? 'stamp-impact' : ''
      }`}
      style={{ ['--serration-color' as string]: 'var(--bg-paper)' }}
      aria-label="案件解剖单"
    >
      {/* 装订孔 */}
      <div className="paper-holes" aria-hidden="true">
        <span className="paper-hole" />
        <span className="paper-hole" />
        <span className="paper-hole" />
      </div>
      <span className="paper-margin-line" aria-hidden="true" />
      <span className="paper-crease" aria-hidden="true" />
      <span className="tape hidden lg:block" style={{ top: -13, left: '46%', transform: 'rotate(-2.5deg)' }} aria-hidden="true" />

      {/* 头部 */}
      <header className="relative flex-none border-b border-[#cbbda4] px-4 pb-2.5 pl-[70px] pt-5 sm:pl-[76px]">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] font-bold tracking-[0.16em] text-[#8B1A1A]">
                {scenario.no}
              </span>
              <span className="h-[10px] w-[1px] bg-[#c9b99f]" />
              <span className="t-xs tracking-[0.24em] text-[#8a7a62]">案件解剖单</span>
            </div>
            <h2 className="t-h2 mt-0.5 pr-2 text-[#1c1917]">{scenario.title}</h2>
            <p className="t-xs mt-0.5 text-[#6b6154]">
              {scenario.channel} · {scenario.subtitle}
            </p>
          </div>

          {/* 印章位 */}
          <div className="mt-0.5 flex h-[80px] w-[108px] flex-none items-center justify-center pr-1">
            {outcome ? (
              <CinnabarStamp
                key={outcome.key}
                text={outcome.stamp}
                serial={outcome.stampNo.replace('鉴定 ', '')}
                tone={stampTone}
                size={outcome.stamp.length > 4 ? 'sm' : 'md'}
              />
            ) : (
              <div className="relative flex h-[72px] w-[72px] items-center justify-center rounded-full border border-dashed border-[#c0b199] text-center">
                <span className="t-xs leading-tight text-[#b3a48c]">
                  待
                  <br />
                  盖章
                </span>
              </div>
            )}
          </div>
        </div>

        {/* 工具条 + 跨模块送检照妖镜 */}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleXray}
            role="switch"
            aria-checked={xray}
            className={`inline-flex items-center gap-1.5 rounded-[3px] border px-2 py-1 text-[12px] font-bold transition-colors ${
              xray
                ? 'border-[#C81E1E] bg-[#C81E1E] text-white shadow-[0_2px_6px_-3px_rgba(160,20,20,0.9)]'
                : 'border-[#c3b49c] bg-[#FBF6EA] text-[#5b4b36]'
            }`}
          >
            {xray ? <Eye size={13} strokeWidth={2.6} /> : <EyeOff size={13} strokeWidth={2.4} />}
            {xray ? '破绽透视眼：开' : '开启破绽透视眼'}
          </button>

          <button
            type="button"
            onClick={readAloud}
            className={`inline-flex items-center gap-1.5 rounded-[3px] border px-2 py-1 text-[12px] font-bold transition-colors ${
              reading
                ? 'border-[#B45309] bg-[#FEF08A] text-[#7C2D12]'
                : 'border-[#c3b49c] bg-[#FBF6EA] text-[#5b4b36] hover:border-[#a89372]'
            }`}
          >
            <Volume2 size={13} strokeWidth={2.4} className={reading ? 'blink' : ''} />
            {reading ? '停止朗读' : '朗读案情'}
          </button>

          <button
            type="button"
            onClick={onSendToMirror}
            className="inline-flex items-center gap-1 rounded-[3px] border border-[#c3b49c] bg-[#FFFDF7] px-2 py-1 text-[12px] font-bold text-[#7C2D12] transition-colors hover:border-[#C81E1E]/50 hover:bg-[#FEF6F6]"
            title="把本案骗子的话术送进 02 照妖镜做六维深度解剖"
          >
            <ScanSearch size={13} strokeWidth={2.4} />
            送进照妖镜拆解
          </button>
        </div>
      </header>

      {/* 正文 */}
      <div className="thin-scroll relative min-h-0 flex-1 overflow-y-auto px-4 py-3 pl-[70px] sm:pl-[76px]">
        {!outcome ? (
          <div className="fade-up space-y-3">
            {/* 实时教练批注 */}
            {liveCue ? (
              <div
                key={`${liveCue.round}-${liveCue.userInput}`}
                className={`fade-up rounded-[3px] border-l-[3.5px] px-3 py-2 shadow-sm ${
                  liveCue.tone === 'safe'
                    ? 'border-[#15803D] bg-[#F0FDF4]'
                    : liveCue.tone === 'danger'
                      ? 'border-[#C81E1E] bg-[#FEF2F2]'
                      : 'border-[#B45309] bg-[#FFFBEB]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span
                    className={`t-sm font-black ${
                      liveCue.tone === 'safe'
                        ? 'text-[#116230]'
                        : liveCue.tone === 'danger'
                          ? 'text-[#991B1B]'
                          : 'text-[#92400E]'
                    }`}
                  >
                    红笔实时批注 · {liveCue.title}
                  </span>
                  <span className="t-xs font-mono text-[#8a7a62]">第 {liveCue.round} 回合</span>
                </div>
                <p className="t-xs mt-0.5 text-[#6b6154]">你刚回应：「{liveCue.userInput}」</p>
                <p className="t-sm mt-0.5 leading-relaxed text-[#2c2620]">{liveCue.note}</p>
              </div>
            ) : null}

            {/* 动态攻防脉搏：心理施压温度计 + 套路拆解时间轴 */}
            <div className="rounded-[3px] border border-[#cfbda0] bg-[#FFFDF8]/90 p-2.5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="t-xs flex items-center gap-1 font-black text-[#3f3a33]">
                  <Activity size={13} className="text-[#C81E1E] blink" />
                  实时心理施压监测 · {scenario.pressure}
                </span>
                <span className={`rounded-[2px] border px-1.5 py-[1px] font-mono text-[10.5px] font-black ${pulseData.badgeCls}`}>
                  施压值 {pulseData.pct}% · {pulseData.label}
                </span>
              </div>

              {/* 动态温度计进度条 */}
              <div className="mt-1.5 h-[8px] w-full overflow-hidden rounded-full bg-[#EAE0CE]">
                <motion.div
                  initial={{ width: '18%' }}
                  animate={{ width: `${pulseData.pct}%` }}
                  transition={{ type: 'spring', stiffness: 120, damping: 18 }}
                  className="h-full rounded-full"
                  style={{ background: pulseData.barColor }}
                />
              </div>

              {/* 实时亮起的骗子三步连招拆解 */}
              <div className="mt-2.5 space-y-1.5">
                {steps.map((item, idx) => {
                  const active = stageProgress >= idx + 1;
                  return (
                    <div
                      key={item.step}
                      className={`flex items-start gap-2 rounded-[2px] border px-2 py-1 transition-all duration-300 ${
                        active
                          ? 'border-[#C81E1E]/35 bg-[#FEF2F2]/85'
                          : 'border-dashed border-[#dfd4c0] bg-[#FAF5EA]/60 opacity-60'
                      }`}
                    >
                      <span
                        className={`mt-0.5 inline-flex flex-none items-center rounded-[2px] px-1 py-[1px] font-mono text-[10px] font-black ${
                          active ? 'bg-[#C81E1E] text-white' : 'bg-[#d8cbb4] text-[#6b5a44]'
                        }`}
                      >
                        {item.step}
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="t-xs font-black text-[#2c221b]">{item.tactic}：</span>
                        <span className="t-xs text-[#57534E]">{item.desc}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <h3 className="t-h3 mb-0.5 flex items-center gap-1.5 text-[#3f3a33]">
                <span className="inline-block h-[13px] w-[3px] bg-[#C81E1E]" />
                案情提要与应对指引
              </h3>
              <p className="t-sm leading-relaxed text-[#3f3a33]">{scenario.brief}</p>
              <p className="t-sm mt-1.5 text-[#57534E]">
                现在轮到你：可在手机底部点<span className="font-bold text-[#8B1A1A]">「🎙 语音」</span>开口说、直接<span className="font-bold text-[#8B1A1A]">打字对线</span>，或点<span className="font-bold text-[#7C2D12]">「选项」</span>快速决策。
              </p>
              {xray ? (
                <p className="t-xs mt-1.5 rounded-[2px] border border-[#C81E1E]/30 bg-[#FEF2F2] px-2 py-1 font-semibold text-[#8B1A1A]">
                  破绽透视眼已开启：左侧手机中的诈骗诱导点已用红笔圈出。
                </p>
              ) : null}
            </div>
          </div>
        ) : (
          <div key={outcome.key} className="fade-up space-y-3.5">
            <div>
              <div className="mb-1 flex items-center gap-2">
                <span
                  className={`rounded-[2px] px-1.5 py-0.5 text-[11px] font-black tracking-wider ${
                    outcome.kind === 'caught' ? 'bg-[#C81E1E] text-white' : 'bg-[#15803D] text-white'
                  }`}
                >
                  {outcome.kind === 'caught' ? '中招结局' : '识破结局'}
                </span>
                <span className="t-xs text-[#8a7a62]">本案已归档</span>
              </div>
              <h3 className="t-h3 text-[#221d18]">
                <RedPenUnderline color={outcome.kind === 'caught' ? '#C81E1E' : '#15803D'}>
                  {outcome.headline}
                </RedPenUnderline>
              </h3>
              <p className="t-body mt-2 text-[#3f3a33]">{outcome.detail}</p>
            </div>

            <div>
              <h3 className="t-h3 mb-1.5 flex items-center gap-1.5 text-[#3f3a33]">
                <span className="inline-block h-[13px] w-[3px] bg-[#C81E1E]" />
                刚才发生了什么（红笔复盘）
              </h3>
              <ol className="space-y-2">
                {outcome.points.map((point, index) => (
                  <li key={point} className="flex gap-2">
                    <span className="font-song mt-[1px] flex h-[21px] w-[21px] flex-none items-center justify-center rounded-full border border-[#C81E1E]/[0.55] text-[12px] font-black text-[#C81E1E]">
                      {index + 1}
                    </span>
                    <p className="t-body text-[#3f3a33]">{point}</p>
                  </li>
                ))}
              </ol>
            </div>

            <div className="rounded-[2px] border border-dashed border-[#b9a888] bg-[#FBF6EA] px-3 py-2">
              <p className="t-sm font-bold text-[#7C2D12]">本案三条保命常识</p>
              <ul className="t-sm mt-1 space-y-1 text-[#4a4034]">
                {scenario.tips.map((tip, i) => (
                  <li key={tip} className="flex gap-1.5">
                    <span className="font-mono flex-none text-[#C81E1E]">{i + 1}.</span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>

            <p className="hand pt-0.5 text-[12.5px] text-[#b3a48c]">
              鉴定人：醒钟 · 家庭防诈档案馆　｜　本页可截图发给家人
            </p>
          </div>
        )}
      </div>

      {/* 底部按钮 */}
      <footer className="flex-none border-t border-[#cbbda4] bg-[#FBF6EA]/70 px-4 py-3 pl-[70px] sm:pl-[76px]">
        {outcome ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="button" className="btn btn-ghost w-full" onClick={onReplay}>
              <RotateCcw size={16} strokeWidth={2.6} />
              时光倒流 · 重选一次
            </button>
            {isLast && allPassed ? (
              <button type="button" className="btn btn-cinnabar w-full" onClick={onGoTalisman}>
                <Gift size={16} strokeWidth={2.6} />
                去领我的家庭护身符
              </button>
            ) : (
              <button type="button" className="btn btn-pine w-full" onClick={onNext}>
                下一案演练
                <ArrowRight size={16} strokeWidth={2.8} />
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <RedPenArrow flip className="hidden h-[24px] w-[48px] opacity-75 lg:block" />
              <p className="t-sm text-[#7a6a52]">
                第 <span className="font-black text-[#8B1A1A]">{scenario.index}</span> / 4 案
              </p>
            </div>
            <p className="t-xs text-right text-[#9a8a70]">
              在涉案手机上开口或打字反击
              <br />
              鉴定结果将盖在这张档案上
            </p>
          </div>
        )}
      </footer>
    </section>
  );
}
