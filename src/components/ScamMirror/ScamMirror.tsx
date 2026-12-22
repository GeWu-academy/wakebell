import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Eraser,
  Lock,
  MessageSquareWarning,
  PhoneCall,
  ScanLine,
  ShieldCheck,
  Volume2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../App';
import { analyzeText, sampleCases } from '../../data/scamRules';
import type { MatchSpan, ScanResult, ScenarioId } from '../../types';
import { soundEngine } from '../../utils/soundEngine';
import { speechHelper } from '../../utils/speechHelper';
import CinnabarStamp from '../CinnabarStamp';
import { RedPenUnderline } from '../RedPenUnderline';
import VoiceMicButton from '../VoiceMicButton';
import RiskGauge from './RiskGauge';
import UrlDissector from './UrlDissector';

function matchRecommendedScenario(text: string): { id: ScenarioId; name: string; reason: string } {
  if (/公检法|公安局|刑侦|安全账户|屏幕共享|00852|洗钱|逮捕/.test(text)) {
    return { id: 'case02', name: '案 02《假冒“市局”来电》', reason: '检测到公检法恐吓 / 安全账户 / 屏幕共享特征' };
  }
  if (/保本|年化|稳赚|高息|康养|内部版|最后.*名额/.test(text)) {
    return { id: 'case04', name: '案 04《高息养老养生群》', reason: '检测到保本高息诱惑 / 内部群抢名额特征' };
  }
  if (/摔坏|借同学|借朋友|新号|别告诉我爸|别告诉我妈|撞了人|孙子/.test(text)) {
    return { id: 'case01', name: '案 01《“孙子”半夜急用钱》', reason: '检测到冒充亲友换号 / 信息隔离借钱特征' };
  }
  return { id: 'case03', name: '案 03《医保卡今日停用》', reason: '检测到钓鱼链接 / 验证码骗取特征' };
}

interface Analysis {
  text: string;
  result: ScanResult;
}

const initialSample = sampleCases[0];

/**
 * 模块二 · 话术与链接照妖镜
 * 六维加权检测 + 荧光笔手批 + URL 五段解剖，全部在浏览器内存里完成。
 */
export default function ScamMirror() {
  const { mirrorDraft, clearMirrorDraft, jumpToScenario } = useApp();
  const [text, setText] = useState(() => mirrorDraft ?? initialSample.text);
  const [analyzed, setAnalyzed] = useState<Analysis>(() => {
    const startText = mirrorDraft ?? initialSample.text;
    return {
      text: startText,
      result: analyzeText(startText),
    };
  });
  const [activeSpan, setActiveSpan] = useState<MatchSpan | null>(null);
  const [scanning, setScanning] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [copiedWarn, setCopiedWarn] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const debounceRef = useRef<number | null>(null);
  const scanTimer = useRef<number | null>(null);
  const speakTimer = useRef<number | null>(null);
  const copyWarnTimer = useRef<number | null>(null);

  const clearSpeakTimer = () => {
    if (speakTimer.current) {
      window.clearTimeout(speakTimer.current);
      speakTimer.current = null;
    }
  };

  const clearCopyWarnTimer = () => {
    if (copyWarnTimer.current) {
      window.clearTimeout(copyWarnTimer.current);
      copyWarnTimer.current = null;
    }
  };

  /* 接收从演练场一键送检的话术 */
  useEffect(() => {
    if (!mirrorDraft) return;
    setText(mirrorDraft);
    setAnalyzed({ text: mirrorDraft, result: analyzeText(mirrorDraft) });
    setActiveSpan(null);
    clearMirrorDraft();
  }, [mirrorDraft, clearMirrorDraft]);

  /* 输入即测：320ms 防抖，实时更新诊断书 */
  useEffect(() => {
    setActiveSpan(null);
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      setAnalyzed({ text, result: analyzeText(text) });
      // 文本已变，旧的选中 span 的位置/说明不再对应新结果，详情框会显示过期内容
      setActiveSpan(null);
    }, 320);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [text]);

  useEffect(
    () => () => {
      if (scanTimer.current) window.clearTimeout(scanTimer.current);
      if (speakTimer.current) window.clearTimeout(speakTimer.current);
      clearCopyWarnTimer();
      speechHelper.stop();
    },
    [],
  );

  const result = analyzed.result;
  const fresh = analyzed.text === text;
  const actionResult = useMemo(() => (fresh ? result : analyzeText(text)), [fresh, result, text]);
  const empty = text.trim().length === 0;
  const matchedSample = useMemo(() => sampleCases.find((s) => s.text === text) ?? null, [text]);
  const sampleBadge = empty
    ? { label: '等待粘贴内容', cls: 'bg-[#efe7d8] text-[#7a6a52]' }
    : matchedSample?.id === 'sample-safe'
      ? { label: '当前：安全对照样本', cls: 'bg-[#DCFCE7] text-[#116230]' }
      : matchedSample
        ? { label: `当前样本：${matchedSample.label}`, cls: 'bg-[#FEF08A]/80 text-[#7C2D12]' }
        : { label: '当前：自定义内容', cls: 'bg-[#F3EAD8] text-[#57534E]' };

  const runScan = (value?: string) => {
    const content = value ?? text;
    const next = analyzeText(content);
    setAnalyzed({ text: content, result: next });
    setActiveSpan(null);
    setScanning(true);
    if (scanTimer.current) window.clearTimeout(scanTimer.current);
    scanTimer.current = window.setTimeout(() => setScanning(false), 900);
    if (next.level === 'high') {
      soundEngine.playAlertBeep();
    } else if (next.level === 'medium') {
      soundEngine.playWeChatDing();
    } else {
      soundEngine.playSuccessChime();
    }
  };

  const speakResult = () => {
    if (speaking) {
      clearSpeakTimer();
      speechHelper.stop();
      setSpeaking(false);
      return;
    }
    clearSpeakTimer();
    setSpeaking(true);
    const content = `${actionResult.summary} ${actionResult.dimensions.map((d) => `${d.name}，命中 ${d.hits.join('、')}`).join('。')}。建议：${actionResult.advice.join(' ')}`;
    speechHelper.speak(content, {
      force: true,
      rate: 0.86,
      onEnd: () => {
        clearSpeakTimer();
        setSpeaking(false);
      },
    });
    speakTimer.current = window.setTimeout(() => {
      speakTimer.current = null;
      setSpeaking(false);
    }, 28_000);
  };

  const stampTone = result.level === 'high' ? 'cinnabar' : result.level === 'medium' ? 'amber' : 'pine';

  const familyAlertCopy = useMemo(() => {
    if (empty) {
      return '【防骗小贴士】遇到催着点链接、要短信验证码、或者说“出事了别告诉家人”的消息，先停手发进咱们家庭群核实！';
    }
    if (actionResult.level === 'high') {
      const dims = actionResult.dimensions.map((d) => d.name).join('、');
      return `【爸妈千万别信！】我刚用「醒钟」测了这条消息，风险高达 ${actionResult.score} 分（高危骗局）！它踩中了「${dims}」套路。千万别点里面的链接、更别填银行卡号和验证码，直接删掉拉黑！`;
    }
    if (actionResult.level === 'medium') {
      const dims = actionResult.dimensions.map((d) => d.name).join('、');
      return `【先别急着操作！】刚测了这条消息，风险评分 ${actionResult.score} 分（存在「${dims}」可疑特征）。先别点链接也别回拨里面的号码，咱们打官方电话核实一下！`;
    }
    return `刚帮您查了这条消息，暂未发现明显诈骗红线（${actionResult.score} 分）。不过凡是涉及转账或要验证码的事，还是先给家里打个电话确认最稳妥！`;
  }, [empty, actionResult]);

  const copyFamilyAlert = async () => {
    clearCopyWarnTimer();
    setCopyError(false);
    try {
      await navigator.clipboard.writeText(familyAlertCopy);
    } catch {
      setCopiedWarn(false);
      setCopyError(true);
      soundEngine.playAlertBeep();
      return;
    }
    setCopiedWarn(true);
    soundEngine.playSuccessChime();
    copyWarnTimer.current = window.setTimeout(() => {
      copyWarnTimer.current = null;
      setCopiedWarn(false);
    }, 3800);
  };

  const highlightParts = useMemo(() => {
    if (!fresh) return [analyzed.text];
    const parts: (string | MatchSpan)[] = [];
    let cursor = 0;
    result.spans.forEach((span) => {
      if (span.start < cursor) return;
      if (span.start > cursor) parts.push(analyzed.text.slice(cursor, span.start));
      parts.push(span);
      cursor = span.end;
    });
    if (cursor < analyzed.text.length) parts.push(analyzed.text.slice(cursor));
    return parts;
  }, [analyzed.text, result.spans, fresh]);

  return (
    <div className="mx-auto w-full max-w-[1480px] px-3 py-4 sm:px-6 sm:py-6">
      {/* 模块头 */}
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="t-h2 flex items-center gap-2 text-[#241f1a]">
            <span className="inline-block h-[18px] w-[4px] bg-[#C81E1E]" />
            话术与链接照妖镜
          </h2>
          <p className="t-sm mt-0.5 text-[#6b6154]">
            拿不准的短信、微信记录、可疑网址，贴进来，六个体检维度当场照一照。
          </p>
        </div>
        <div className="t-xs inline-flex items-center gap-1.5 rounded-[3px] border border-[#15803D]/[0.35] bg-[#F0FDF4] px-2.5 py-1.5 font-bold text-[#116230]">
          <Lock size={12} strokeWidth={2.8} />
          100% 浏览器本地检测 · 聊天记录与隐私绝不上传任何服务器
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,430px)_minmax(0,1fr)] lg:items-start">
        {/* ---------------- 左：仿信笺输入 + 劝阻话术笺 + 官方专线速查 ---------------- */}
        <div className="space-y-4">
          <section className="paper-sheet serrated relative px-3 pb-3 pt-3.5 sm:px-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
            <h3 className="t-h3 flex items-center gap-1.5 text-[#3f3a33]">
              <span className="inline-block h-[13px] w-[3px] bg-[#C81E1E]" />
              可疑内容 · 誊抄笺
            </h3>
            <span className={`t-xs rounded-[2px] px-1.5 py-0.5 font-bold ${sampleBadge.cls}`}>
              {sampleBadge.label}
            </span>
          </div>

          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="把拿不准的短信、微信聊天记录或可疑网址粘贴到这里，立刻拆穿套路…"
            className="paper-input thin-scroll min-h-[188px] w-full"
            style={{ lineHeight: '32px' }}
            aria-label="输入待检测的短信或聊天内容"
          />

          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5">
            <span className="t-xs font-mono text-[#9a8a70]">{text.length} 字</span>
            <div className="flex items-center gap-1.5">
              <VoiceMicButton
                label="语音念入"
                presets={[
                  '刚才有个 00852 的电话自称公安局，让我开屏幕共享转到安全账户！',
                  '收到短信说医保卡今晚 24 点停用，让我点 yibao-gov-cn.xyz 填验证码',
                  '有人加微信说是我孙子手机摔坏了，借朋友卡要转两万千万别告诉爸妈',
                ]}
                onResult={(spoken, autoSend) => {
                  setText(spoken);
                  if (autoSend) runScan(spoken);
                }}
              />
              <button
                type="button"
                onClick={() => {
                  setText('');
                  setAnalyzed({ text: '', result: analyzeText('') });
                  setActiveSpan(null);
                }}
                className="t-xs inline-flex items-center gap-1 rounded-[5px] border border-[#c9b99f] bg-[#FBF6EA] px-2 py-1.5 font-bold text-[#6b5a44]"
              >
                <Eraser size={12} />
                清空重贴
              </button>
            </div>
          </div>

          <div className="mt-3">
            <p className="t-xs mb-1.5 font-bold tracking-wide text-[#7a6a52]">
              没有素材？点一条真实样本，立刻看结果：
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {sampleCases.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => {
                    setText(sample.text);
                    runScan(sample.text);
                  }}
                  className="group rounded-[2px] border border-[#c9b99f] bg-[#FFFDF7] px-2 py-1.5 text-left transition-colors hover:border-[#C81E1E]/50 hover:bg-[#FEF8F0]"
                >
                  <span className="t-xs flex items-center gap-1 font-black text-[#8B1A1A]">
                    <ScanLine size={11} strokeWidth={2.6} />
                    {sample.label}
                  </span>
                  <span className="t-xs mt-[1px] block text-[#8a7a62]">{sample.hint}</span>
                </button>
              ))}
            </div>
          </div>

          <button type="button" onClick={() => runScan()} className="btn btn-cinnabar mt-3 w-full">
            <ScanLine size={17} strokeWidth={2.8} />
            开始照妖检测
          </button>

          <p className="t-xs mt-2 flex items-start gap-1 leading-relaxed text-[#8a7a62]">
            <ShieldCheck size={12} className="mt-[3px] flex-none text-[#15803D]" />
            检测在你的手机/电脑里完成，输入的内容不会离开这台设备，断网也能用。
          </p>
          </section>

          {/* 便签一：一键生成劝阻爸妈话术（填补左侧视觉重心 + 打通微信转发闭环） */}
          <section className="paper-sheet relative border-[#c9b99f] bg-gradient-to-b from-[#FFFDF7] to-[#FBF4E6] px-3 pb-3 pt-3 sm:px-4">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <h3 className="t-sm flex items-center gap-1.5 font-black text-[#7C2D12]">
                <MessageSquareWarning size={14} className="text-[#C81E1E]" strokeWidth={2.6} />
                长辈劝阻话术 · 一键发微信
              </h3>
              <span className="t-xs font-mono text-[#8a7a62]">随检测结果自动生成</span>
            </div>
            <p className="t-xs rounded-[2px] border border-dashed border-[#cfbda0] bg-white/85 px-2.5 py-2 leading-relaxed text-[#3f3a33]">
              {familyAlertCopy}
            </p>
            <button
              type="button"
              onClick={copyFamilyAlert}
              className={`btn mt-2 w-full px-3 text-[13.5px] ${copiedWarn ? 'btn-pine' : copyError ? 'btn-amber' : 'btn-ghost'}`}
              style={{ minHeight: 40 }}
            >
              {copiedWarn ? <Check size={15} strokeWidth={2.8} /> : copyError ? <AlertTriangle size={14} strokeWidth={2.5} /> : <Copy size={14} strokeWidth={2.5} />}
              {copiedWarn ? '已复制！直接去家族群粘贴劝阻' : copyError ? '复制失败，点此重试' : '复制这段大白话提醒发给家人'}
            </button>
            {copyError ? (
              <p role="alert" className="fade-up t-xs mt-2 rounded-[2px] border border-[#C81E1E]/35 bg-[#FEF2F2] px-2.5 py-1.5 font-bold text-[#991B1B]">
                复制失败，请检查浏览器剪贴板权限后重试，或手动选中上方文字复制。
              </p>
            ) : null}
          </section>

          {/* 便签二：全国官方真专线核实速查签 */}
          <section className="paper-sheet relative px-3 pb-3 pt-3 sm:px-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="t-sm flex items-center gap-1.5 font-black text-[#3f3a33]">
                <span className="inline-block h-[12px] w-[3px] bg-[#15803D]" />
                拿不准？只拨这 4 个官方真短号
              </h3>
              <span className="t-xs rounded-[2px] bg-[#DCFCE7] px-1.5 py-0.5 font-bold text-[#116230]">
                权威核实
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { code: '96110', name: '全国反诈专线', desc: '举报核实 · 来电必接' },
                { code: '12393', name: '国家医保热线', desc: '查验医保停用真假' },
                { code: '12333', name: '全国人社热线', desc: '查验社保与养老金' },
                { code: '12305', name: '邮政快递申诉', desc: '核实丢件双倍理赔' },
              ].map((item) => (
                <div
                  key={item.code}
                  className="rounded-[2px] border border-[#dfd3be] bg-[#FFFDF8] px-2.5 py-1.5"
                >
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="font-mono text-[15px] font-black text-[#8B1A1A]">{item.code}</span>
                    <span className="t-xs font-bold text-[#3f3a33]">{item.name}</span>
                  </div>
                  <p className="t-xs mt-0.5 text-[#8a7a62]">{item.desc}</p>
                </div>
              ))}
            </div>
            <p className="t-xs mt-2 border-t border-dashed border-[#dfd3be] pt-1.5 font-semibold text-[#8B1A1A]">
              铁律：绝不回拨可疑短信里留的号码，永远自己拨上面的官方短号！
            </p>
          </section>
        </div>

        {/* ---------------- 右：手批诊断书 ---------------- */}
        <section className="min-w-0">
          {empty ? (
            <div className="paper-sheet relative flex min-h-[420px] flex-col items-center justify-center px-6 py-10 text-center">
              <MirrorDoodle />
              <h3 className="t-h2 mt-3 text-[#3f3a33]">镜子擦干净了，等你放东西进来</h3>
              <p className="t-body mt-1 max-w-[440px] text-[#6b6154]">
                把那条「看着有点不对劲」的消息贴到左边，或者直接点一条样本。
                我会从六个维度逐字拆开：钱、恐吓、身份、网址、收益、号码。
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-1.5">
                {sampleCases.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => {
                      setText(sample.text);
                      runScan(sample.text);
                    }}
                    className="t-xs rounded-full border border-[#c9b99f] bg-[#FBF6EA] px-2.5 py-1 font-bold text-[#6b5a44] hover:border-[#C81E1E]/50"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="paper-sheet relative overflow-hidden">
              {/* 诊断书抬头 */}
              <div className="flex items-center justify-between border-b border-[#d8cbb2] bg-[#FBF6EA]/70 px-3 py-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10.5px] font-bold tracking-[0.16em] text-[#8B1A1A]">
                    DIAGNOSIS · 2026
                  </span>
                  <span className="t-xs text-[#8a7a62]">照妖诊断书</span>
                </div>
                <span className="t-xs text-[#8a7a62]">{fresh ? '实时更新' : '更新中…'}</span>
              </div>

              <div className="px-3 pb-3 pt-3 sm:px-4">
                {/* 仪表盘 + 印章 */}
                <div className="flex flex-wrap items-start justify-center gap-4 sm:flex-nowrap sm:justify-between">
                  <div className="min-w-[200px] flex-1">
                    <RiskGauge score={result.score} level={result.level} label={result.levelLabel} />
                  </div>
                  <div className="flex min-w-[136px] flex-none flex-col items-center pt-2 sm:min-w-[152px]">
                    <CinnabarStamp
                      key={`${result.level}-${result.score}`}
                      text={result.stampText}
                      serial="照妖镜 2026"
                      tone={stampTone}
                      size={result.stampText.length > 4 ? 'sm' : 'md'}
                      withSound={false}
                    />
                    <button
                      type="button"
                      onClick={speakResult}
                      className={`btn mt-3 w-full whitespace-nowrap px-3 text-[13px] ${
                        speaking ? 'btn-amber' : 'btn-ghost'
                      }`}
                      style={{ minHeight: 42 }}
                    >
                      <Volume2 size={15} strokeWidth={2.6} className={speaking ? 'blink flex-none' : 'flex-none'} />
                      {speaking ? '停止播报' : '语音播报'}
                    </button>
                  </div>
                </div>

                {/* 结论 */}
                <div className="mt-2 border-t border-dashed border-[#d0c3aa] pt-2.5">
                  <p className="t-body prose-note text-[#2c2620]">
                    <RedPenUnderline
                      color={result.level === 'low' ? '#15803D' : result.level === 'medium' ? '#B45309' : '#C81E1E'}
                      animate={false}
                    >
                      {result.summary}
                    </RedPenUnderline>
                  </p>
                </div>

                {/* 命中维度 */}
                <div className="mt-3">
                  <h4 className="t-sm mb-1.5 font-black text-[#3f3a33]">
                    六维体检结果
                    <span className="ml-1 font-normal text-[#8a7a62]">
                      （共命中 {result.dimensions.length} 项，总分 {result.score} / 100）
                    </span>
                  </h4>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {[
                      { id: 1, name: '资金与凭证' },
                      { id: 2, name: '恐吓与限时' },
                      { id: 3, name: '身份冒充' },
                      { id: 4, name: '网址解剖' },
                      { id: 5, name: '高收益诱惑' },
                      { id: 6, name: '异常号码' },
                    ].map((dim) => {
                      const hit = result.dimensions.find((d) => d.dimension === dim.id);
                      return (
                        <div
                          key={dim.id}
                          className={`rounded-[2px] border px-2 py-1 ${
                            hit
                              ? hit.level === 'critical'
                                ? 'border-[#C81E1E]/[0.35] bg-[#FEF2F2]'
                                : 'border-[#B45309]/[0.35] bg-[#FFFBEB]'
                              : 'border-[#e0d5c0] bg-[#FCF8EF]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`t-xs font-black ${
                                hit ? (hit.level === 'critical' ? 'text-[#8B1A1A]' : 'text-[#7C2D12]') : 'text-[#a2947d]'
                              }`}
                            >
                              {dim.id}. {dim.name}
                            </span>
                            <span
                              className={`t-xs font-mono font-black ${
                                hit ? 'text-[#8B1A1A]' : 'text-[#b9ab92]'
                              }`}
                            >
                              +{hit ? hit.score : 0}
                            </span>
                          </div>
                          {hit ? (
                            <p className="t-xs mt-0.5 truncate text-[#6b5a44]">
                              命中：{hit.hits.join('、')}
                            </p>
                          ) : (
                            <p className="t-xs mt-0.5 text-[#b3a48c]">未发现该维度特征</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 荧光笔手批 */}
                <div className="mt-3">
                  <h4 className="t-sm mb-1 flex flex-wrap items-center justify-between gap-1 font-black text-[#3f3a33]">
                    <span>原文荧光笔手批</span>
                    <span className="t-xs font-normal text-[#8a7a62]">
                      {result.spans.length > 0 ? '点任意高亮词，看它为什么危险' : '暂未圈出高危风险词'}
                    </span>
                  </h4>
                  <div className="rounded-[2px] border border-[#d8cbb2] bg-[#FFFDF7] bg-[length:100%_32px] px-3 py-2.5 leading-[32px] text-[#2c2620]" style={{ fontSize: 'var(--fs-body)' }}>
                    {highlightParts.map((part, index) =>
                      typeof part === 'string' ? (
                        <span key={`t-${index}`}>{part}</span>
                      ) : (
                        <button
                          type="button"
                          key={`m-${part.start}-${part.dimension}`}
                          className={`${part.level === 'critical' ? 'hl-critical' : 'hl-warning'} ${
                            activeSpan?.start === part.start && activeSpan?.end === part.end
                              ? 'ring-2 ring-[#C81E1E]/60'
                              : ''
                          }`}
                          onMouseEnter={() => setActiveSpan(part)}
                          onFocus={() => setActiveSpan(part)}
                          onClick={() => setActiveSpan(part)}
                          title={part.reason}
                          aria-label={`查看“${part.word}”的风险说明：${part.reason}`}
                        >
                          {analyzed.text.slice(part.start, part.end)}
                        </button>
                      ),
                    )}
                  </div>

                  <div
                    className={`mt-1.5 min-h-[52px] rounded-[2px] border-l-[3px] px-2.5 py-1.5 ${
                      result.spans.length === 0
                        ? 'border-[#15803D] bg-[#F0FDF4]'
                        : 'border-[#C81E1E] bg-[#FEF6F6]'
                    }`}
                  >
                    {result.spans.length === 0 ? (
                      <p className="t-sm leading-relaxed text-[#14532D]">
                        原文未命中高危诈骗关键词，看起来较像正常交流；但凡涉及陌生链接或转账，仍建议先电话核实。
                      </p>
                    ) : activeSpan ? (
                      <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
                        <p className="t-xs font-black text-[#8B1A1A]">
                          「{activeSpan.word}」 · {activeSpan.dimensionName}
                        </p>
                        <p className="t-sm mt-0.5 leading-relaxed text-[#4a2a2a]">{activeSpan.reason}</p>
                      </motion.div>
                    ) : (
                      <p className="t-sm leading-relaxed text-[#8a7a62]">
                        点击或悬停在上方任意红黄高亮词上，这里会告诉你它踩中了哪条红线。
                      </p>
                    )}
                  </div>
                </div>

                {/* URL 解剖 */}
                {result.urls.length > 0 ? (
                  <div className="mt-3">
                    <h4 className="t-sm mb-1.5 font-black text-[#3f3a33]">
                      URL 深度解剖
                      <span className="ml-1 font-normal text-[#8a7a62]">（共 {result.urls.length} 条链接）</span>
                    </h4>
                    <UrlDissector urls={result.urls} />
                  </div>
                ) : null}

                {/* 行动建议 */}
                <div className="mt-3 rounded-[2px] border border-[#c9b99f] bg-[#FBF6EA] px-3 py-2">
                  <h4 className="t-sm flex items-center gap-1.5 font-black text-[#3f3a33]">
                    {result.level === 'low' ? (
                      <CheckCircle2 size={14} className="text-[#15803D]" />
                    ) : (
                      <AlertTriangle size={14} className="text-[#C81E1E]" />
                    )}
                    现在就做这三件事
                  </h4>
                  <ol className="mt-1 space-y-1">
                    {result.advice.map((advice, index) => (
                      <li key={advice} className="flex gap-2">
                        <span className="font-song flex h-[19px] w-[19px] flex-none items-center justify-center rounded-full border border-[#C81E1E]/50 text-[11px] font-black text-[#C81E1E]">
                          {index + 1}
                        </span>
                        <span className="t-sm leading-relaxed text-[#3f3a33]">{advice}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                {/* 跨模块联动：发现中高风险时，一键跳到对应剧本亲手演练 */}
                {result.score >= 25 ? (
                  (() => {
                    const matched = matchRecommendedScenario(analyzed.text);
                    return (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[3px] border border-[#C81E1E]/35 bg-gradient-to-r from-[#FEF2F2] to-[#FFFBEB] px-3 py-2.5">
                        <div className="min-w-0">
                          <p className="t-xs font-black text-[#991B1B]">{matched.reason}</p>
                          <p className="t-sm mt-0.5 font-bold text-[#2c221b]">
                            光看不够，去 {matched.name} 亲手跟骗子过两招！
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => jumpToScenario(matched.id)}
                          className="btn btn-cinnabar flex-none px-3 py-2 text-[13px]"
                          style={{ minHeight: 38 }}
                        >
                          <PhoneCall size={14} strokeWidth={2.6} />
                          去实战演练场破局
                          <ArrowRight size={14} strokeWidth={2.6} />
                        </button>
                      </div>
                    );
                  })()
                ) : null}

                <p className="hand mt-2 text-[12px] text-[#b3a48c]">
                  本诊断由本地规则引擎生成，只做参考；涉及真实转账，请第一时间拨 110 / 96110。
                </p>
              </div>

              {/* 扫描时的红线 */}
              {scanning ? (
                <motion.div
                  initial={{ top: '8%', opacity: 0 }}
                  animate={{ top: ['8%', '92%'], opacity: [0, 0.9, 0] }}
                  transition={{ duration: 0.9, ease: 'easeInOut' }}
                  className="pointer-events-none absolute inset-x-0 h-[2px] bg-[#C81E1E]/70 shadow-[0_0_12px_2px_rgba(200,30,30,0.4)]"
                  aria-hidden="true"
                />
              ) : null}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/** 空白态的手绘镜子（纯 SVG，避免空白） */
function MirrorDoodle() {
  return (
    <svg viewBox="0 0 140 120" className="h-[118px] w-[140px]" aria-hidden="true">
      <ellipse cx="62" cy="52" rx="38" ry="44" fill="#FFFDF7" stroke="#B9A888" strokeWidth="2" />
      <ellipse cx="62" cy="52" rx="30" ry="36" fill="#F3EAD8" stroke="#D6CBB8" strokeWidth="1" />
      <path d="M44 34C50 26 60 22 68 24" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity="0.8" />
      <path d="M62 96v14M50 112h24" stroke="#B9A888" strokeWidth="3" strokeLinecap="round" />
      <path d="M96 60c8 6 14 16 16 26" stroke="#C81E1E" strokeWidth="2" strokeLinecap="round" strokeDasharray="4 5" />
      <path d="M112 86l6 4M112 86l1-7" stroke="#C81E1E" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
