import { toPng } from 'html-to-image';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  Download,
  KeyRound,
  Loader2,
  Mic,
  Phone,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { useApp } from '../../App';
import type { TalismanForm, TalismanStyle } from '../../types';
import { soundEngine } from '../../utils/soundEngine';
import { useVoicePrint } from '../../utils/voicePrintStore';
import VoiceCloneRecorder from '../VoiceCloneRecorder';

const PRESETS = [
  {
    label: '宠物名字',
    question: '家里第一只小狗叫什么？',
    answer: '旺财',
    reminder: '答不上来，声音再像也立刻挂电话！',
  },
  {
    label: '童年小名',
    question: '我小时候的小名叫什么？',
    answer: '豆包',
    reminder: '这个名字只有自家人知道，答错就是假的。',
  },
  {
    label: '老家门牌号',
    question: '老家老屋的门牌号是多少？',
    answer: '302',
    reminder: '门牌号外人查不到，答不上来就挂断。',
  },
];

const TO_OPTIONS = ['妈妈', '爸爸', '奶奶', '爷爷'];

const STYLE_META: Record<TalismanStyle, { name: string; desc: string; bg: string; ring: string; text: string }> = {
  red: {
    name: '朱砂平安红',
    desc: '故宫朱红 + 鎏金内框',
    bg: 'linear-gradient(160deg,#A82020,#8E1414 60%,#7A0F0F)',
    ring: '#E8C07A',
    text: '#FBF6EB',
  },
  calendar: {
    name: '暖玉老黄历',
    desc: '宣纸底 + 朱砂回纹',
    bg: 'linear-gradient(160deg,#FBF6E9,#F4EBD8 60%,#EADFC6)',
    ring: '#C81E1E',
    text: '#2B2119',
  },
};

export default function SafetyTalisman() {
  const { passedCount, quizConfig, setQuizConfig, resetCase, jumpToScenario } = useApp();
  const [form, setForm] = useState<TalismanForm>(() => ({
    to: quizConfig?.forWho ? (quizConfig.forWho.startsWith('给') ? quizConfig.forWho : `给${quizConfig.forWho}`) : '给最爱的妈妈',
    question: quizConfig?.secretQuestion || PRESETS[0].question,
    reminder: PRESETS[0].reminder,
    phone: quizConfig?.guardianPhone || '138-0013-8000',
    phoneNote: '儿子小宇（有事直接打这个）',
    style: 'red',
  }));
  const customVoice = useVoicePrint();
  const [recorderOpen, setRecorderOpen] = useState(false);
  const [kidName, setKidName] = useState(() => quizConfig?.kidName || '豆豆');
  const [secretAnswer, setSecretAnswer] = useState(() => quizConfig?.secretAnswer || '旺财');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copyError, setCopyError] = useState(false);

  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });

  const posterRef = useRef<HTMLDivElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);

  /* 预览按容器宽度等比缩放，导出仍取 360×640 原始节点 */
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const width = el.clientWidth;
      setScale(Math.min(1, width / 360));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!exported) return;
    const timer = window.setTimeout(() => setExported(false), 6000);
    return () => window.clearTimeout(timer);
  }, [exported]);

  useEffect(() => {
    if (!copiedLink) return;
    const timer = window.setTimeout(() => setCopiedLink(false), 4500);
    return () => window.clearTimeout(timer);
  }, [copiedLink]);

  useEffect(() => {
    setCopiedLink(false);
  }, [form.to, form.question, form.phone, kidName, secretAnswer]);

  const update = <K extends keyof TalismanForm>(key: K, value: TalismanForm[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setExported(false);
  };

  const handlePosterMove = (e: ReactMouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: Number((-ny * 9).toFixed(2)), ry: Number((nx * 10).toFixed(2)) });
  };

  const handlePosterLeave = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  const buildQuizUrl = () => {
    const base = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
    const params = new URLSearchParams({
      for: form.to || '妈妈',
      kid: kidName.trim() || '豆豆',
      secret: secretAnswer.trim() || '旺财',
      q: form.question || '家里第一只小狗叫什么？',
      phone: form.phone || '138-0013-8000',
    });
    return `${base}?${params.toString()}`;
  };

  const copyQuizUrl = async () => {
    const url = buildQuizUrl();
    setCopyError(false);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      setCopiedLink(false);
      setCopyError(true);
      soundEngine.playAlertBeep();
      return;
    }
    setCopiedLink(true);
    soundEngine.playSuccessChime();
  };

  const launchCustomQuizNow = () => {
    const config = {
      forWho: form.to || '妈妈',
      kidName: kidName.trim() || '豆豆',
      secretAnswer: secretAnswer.trim() || '旺财',
      secretQuestion: form.question || '家里第一只小狗叫什么？',
      guardianPhone: form.phone || '138-0013-8000',
    };
    setQuizConfig(config);
    // 同步写回 URL，与「复制专属链接」行为一致：刷新后 readInitialQuizConfig 能读回同一份定制，
    // 否则只存在内存里，一刷新就退回默认考卷。使用与退出清除相同的 5 个参数 key。
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('for', config.forWho);
      url.searchParams.set('kid', config.kidName);
      url.searchParams.set('secret', config.secretAnswer);
      url.searchParams.set('q', config.secretQuestion);
      url.searchParams.set('phone', config.guardianPhone);
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    }
    resetCase('case01');
    jumpToScenario('case01');
  };

  const exportPng = async () => {
    const node = posterRef.current;
    if (!node || exporting) return;
    setExporting(true);
    setError(null);
    try {
      const dataUrl = await toPng(node, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: form.style === 'red' ? '#9B1C1C' : '#F7F1E3',
        width: 360,
        height: 640,
      });
      const link = document.createElement('a');
      const safeName = form.to.replace(/[\\/:*?"<>|\s]/g, '') || '家人';
      link.download = `醒钟平安符-${safeName}.png`;
      link.href = dataUrl;
      link.click();
      setExported(true);
      soundEngine.playSuccessChime();
    } catch {
      setError('导出失败：请改用手机截图保存，或换一个浏览器再试。');
    } finally {
      setExporting(false);
    }
  };

  const badgeText =
    passedCount > 0 ? `已通过防诈实战演练 ${passedCount} / 4 关` : '家庭专属防骗护身符';

  return (
    <div className="mx-auto w-full max-w-[1480px] px-3 py-4 sm:px-6 sm:py-6">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="t-h2 flex items-center gap-2 text-[#241f1a]">
            <span className="inline-block h-[18px] w-[4px] bg-[#C81E1E]" />
            家庭专属「防骗护身符 & 子女出题器」
          </h2>
          <p className="t-sm mt-0.5 text-[#6b6154]">
            既能存成爸妈手机的 9:16 锁屏平安符，也能把家里真暗号编成一套专属防诈考题发给长辈实战。
          </p>
        </div>
        <div className="t-xs inline-flex items-center gap-1.5 rounded-[3px] border border-[#15803D]/[0.35] bg-[#F0FDF4] px-2.5 py-1.5 font-bold text-[#116230]">
          <ShieldCheck size={12} strokeWidth={2.8} />
          纯本地生成 · URL 零后端定制 · 隐私不出设备
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,446px)_minmax(0,1fr)] lg:items-start">
        {/* ---------------- 左：定制面板 + 专属考卷生成器 ---------------- */}
        <div className="space-y-4">
          <section className="paper-sheet serrated relative px-3 pb-3 pt-3.5 sm:px-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="t-h3 flex items-center gap-1.5 text-[#3f3a33]">
                <span className="inline-block h-[13px] w-[3px] bg-[#C81E1E]" />
                护身符三项定制
              </h3>
              <span className="t-xs rounded-[2px] bg-[#FEF08A]/70 px-1.5 py-0.5 font-bold text-[#7C2D12]">
                实时同步右侧锁屏图
              </span>
            </div>

            {/* 壹 · 称呼 */}
            <div className="mb-3">
              <label htmlFor="talisman-to" className="t-sm mb-1 flex items-center gap-1.5 font-black text-[#3f3a33]">
                <span className="font-song flex h-[19px] w-[19px] items-center justify-center rounded-full bg-[#C81E1E] text-[11px] font-black text-white">
                  壹
                </span>
                这张符，送给谁
              </label>
              <input
                id="talisman-to"
                value={form.to}
                onChange={(event) => update('to', event.target.value)}
                className="paper-field"
                placeholder="给最爱的妈妈"
                maxLength={18}
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {TO_OPTIONS.map((who) => (
                  <button
                    key={who}
                    type="button"
                    onClick={() => update('to', `给最爱的${who}`)}
                    className={`t-xs rounded-full border px-2.5 py-1 font-bold transition-colors ${
                      form.to === `给最爱的${who}`
                        ? 'border-[#C81E1E] bg-[#C81E1E] text-white'
                        : 'border-[#c9b99f] bg-[#FBF6EA] text-[#6b5a44] hover:border-[#C81E1E]/50'
                    }`}
                  >
                    {who}
                  </button>
                ))}
              </div>
            </div>

            {/* 贰 · 暗号 */}
            <div className="mb-3">
              <div className="t-sm mb-1 flex items-center justify-between gap-2 font-black text-[#3f3a33]">
                <span className="flex items-center gap-1.5">
                  <span className="font-song flex h-[19px] w-[19px] items-center justify-center rounded-full bg-[#C81E1E] text-[11px] font-black text-white">
                    贰
                  </span>
                  家庭专属防 AI 暗号
                </span>
                <KeyRound size={13} className="text-[#8a7a62]" />
              </div>
              <input
                value={form.question}
                onChange={(event) => update('question', event.target.value)}
                className="paper-field"
                placeholder="只有自家人知道的小事"
                maxLength={30}
                aria-label="暗号问题"
              />
              <input
                value={form.reminder}
                onChange={(event) => update('reminder', event.target.value)}
                className="paper-field mt-1.5 text-[0.94em]"
                placeholder="答不上来，声音再像也立刻挂电话！"
                maxLength={34}
                aria-label="暗号提醒"
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      update('question', preset.question);
                      update('reminder', preset.reminder);
                      setSecretAnswer(preset.answer);
                    }}
                    className={`t-xs rounded-full border px-2.5 py-1 font-bold transition-colors ${
                      form.question === preset.question
                        ? 'border-[#B45309] bg-[#FEF08A] text-[#7C2D12]'
                        : 'border-[#c9b99f] bg-[#FBF6EA] text-[#6b5a44] hover:border-[#B45309]/60'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 叁 · 电话 */}
            <div className="mb-3">
              <label htmlFor="talisman-phone" className="t-sm mb-1 flex items-center gap-1.5 font-black text-[#3f3a33]">
                <span className="font-song flex h-[19px] w-[19px] items-center justify-center rounded-full bg-[#C81E1E] text-[11px] font-black text-white">
                  叁
                </span>
                遇事第一核实电话
              </label>
              <div className="phone-row">
                <input
                  id="talisman-phone"
                  value={form.phone}
                  onChange={(event) => update('phone', event.target.value)}
                  className="paper-field paper-field-phone font-mono"
                  placeholder="138-0013-8000"
                  maxLength={24}
                />
                <input
                  value={form.phoneNote}
                  onChange={(event) => update('phoneNote', event.target.value)}
                  className="paper-field min-w-0 flex-1"
                  placeholder="儿子小宇（有事直接打这个）"
                  maxLength={28}
                  aria-label="电话备注"
                />
              </div>
            </div>

            {/* 纸面样式 */}
            <div className="mb-3">
              <p className="t-sm mb-1 font-black text-[#3f3a33]">纸面样式</p>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(STYLE_META) as TalismanStyle[]).map((key) => {
                  const meta = STYLE_META[key];
                  const active = form.style === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => update('style', key)}
                      className={`flex items-center gap-2 rounded-[3px] border p-2 text-left transition-all ${
                        active
                          ? 'border-[#C81E1E] bg-[#FEF6F6] shadow-[0_4px_10px_-8px_rgba(160,20,20,0.9)]'
                          : 'border-[#c9b99f] bg-[#FBF6EA] hover:border-[#a89372]'
                      }`}
                      aria-pressed={active}
                    >
                      <span
                        className="h-9 w-7 flex-none rounded-[1px] border"
                        style={{ background: meta.bg, borderColor: meta.ring }}
                      />
                      <span className="min-w-0">
                        <span className="t-xs block font-black text-[#3f3a33]">{meta.name}</span>
                        <span className="t-xs block truncate text-[#8a7a62]">{meta.desc}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={exportPng}
              disabled={exporting}
              className="btn btn-cinnabar w-full"
            >
              {exporting ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  正在生成高清图…
                </>
              ) : (
                <>
                  <Download size={18} strokeWidth={2.8} />
                  一键保存为手机锁屏壁纸（PNG）
                </>
              )}
            </button>

            {exported ? (
              <p className="fade-up t-sm mt-2 flex items-start gap-1.5 rounded-[2px] border border-[#15803D]/[0.35] bg-[#F0FDF4] px-2.5 py-1.5 font-bold leading-relaxed text-[#116230]">
                <Check size={14} className="mt-[3px] flex-none" strokeWidth={3} />
                已保存高清护身符！可直接发进家族群，或设为长辈手机锁屏。
              </p>
            ) : null}

            {error ? (
              <p className="t-sm mt-2 rounded-[2px] border border-[#C81E1E]/[0.35] bg-[#FEF2F2] px-2.5 py-1.5 text-[#8B1A1A]">
                {error}
              </p>
            ) : null}
          </section>

          {/* ---------------- 子女出题器：定制专属防诈考卷链接 ---------------- */}
          <section className="paper-sheet relative border-[#c99a52]/60 bg-gradient-to-b from-[#FFFDF7] to-[#FBF3E2] px-3 pb-3.5 pt-3 sm:px-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="t-h3 flex items-center gap-1.5 text-[#7C2D12]">
                <Target size={16} className="text-[#C81E1E]" strokeWidth={2.6} />
                给爸妈出一套「专属防诈考题」
              </h3>
              <span className="t-xs rounded-[2px] border border-[#C81E1E]/30 bg-[#FEF2F2] px-1.5 py-0.5 font-bold text-[#991B1B]">
                零后端 · 链接传情
              </span>
            </div>
            <p className="t-xs mb-2.5 leading-relaxed text-[#5b462a]">
              填入晚辈小名与暗号真答案，生成一条专属考卷链接发进家庭群。爸妈点开后，剧本里的假孙子会直接用这个小名打招呼，只有问出真暗号才能一招破局！
            </p>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="quiz-kid-name" className="t-xs mb-1 block font-bold text-[#4a3a26]">孙辈 / 子女小名</label>
                <input
                  id="quiz-kid-name"
                  value={kidName}
                  onChange={(e) => setKidName(e.target.value)}
                  className="paper-field"
                  placeholder="豆豆"
                  maxLength={10}
                />
              </div>
              <div>
                <label htmlFor="quiz-secret-answer" className="t-xs mb-1 block font-bold text-[#4a3a26]">真暗号答案（仅家人知）</label>
                <input
                  id="quiz-secret-answer"
                  value={secretAnswer}
                  onChange={(e) => setSecretAnswer(e.target.value)}
                  className="paper-field"
                  placeholder="旺财"
                  maxLength={14}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setRecorderOpen(true)}
              className={`btn mt-2.5 w-full px-3 text-[13.5px] ${
                customVoice ? 'border-[#15803D]/50 bg-[#F0FDF4] text-[#116230]' : 'btn-amber'
              }`}
              style={{ minHeight: 40 }}
            >
              <Mic size={15} strokeWidth={2.6} />
              {customVoice
                ? `已录入真声样本（${customVoice.durationSec}″）· 点此重录`
                : '进阶：录一段你的真声塞进考题微信语音里'}
            </button>

            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={copyQuizUrl}
                className={`btn w-full px-3 text-[13.5px] ${copiedLink ? 'btn-pine' : copyError ? 'btn-amber' : 'btn-ghost'}`}
              >
                {copiedLink ? <Check size={15} strokeWidth={2.8} /> : copyError ? <AlertTriangle size={15} strokeWidth={2.5} /> : <Copy size={15} strokeWidth={2.5} />}
                {copiedLink ? '链接已复制！' : copyError ? '复制失败，点此重试' : '复制专属考卷链接'}
              </button>
              <button type="button" onClick={launchCustomQuizNow} className="btn btn-pine w-full px-3 text-[13.5px]">
                立即长辈视角试玩
                <ArrowRight size={15} strokeWidth={2.6} />
              </button>
            </div>

            {copiedLink ? (
              <p role="status" className="fade-up t-xs mt-2 rounded-[2px] border border-[#15803D]/35 bg-[#F0FDF4] px-2.5 py-1.5 font-bold text-[#116230]">
                专属考卷链接已复制到剪贴板，粘贴发给爸妈即可直接开考！
              </p>
            ) : copyError ? (
              <p role="alert" className="fade-up t-xs mt-2 rounded-[2px] border border-[#C81E1E]/35 bg-[#FEF2F2] px-2.5 py-1.5 font-bold text-[#991B1B]">
                复制失败，请检查浏览器剪贴板权限后重试，或手动复制页面地址。
              </p>
            ) : null}
          </section>
        </div>

        {/* ---------------- 右：3D 鎏金视差护身符预览 ---------------- */}
        <section className="min-w-0">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="t-sm font-bold text-[#3f3a33]">实时预览 · 9:16 烫金锁屏比例（移动鼠标感受立体光泽）</span>
            <span className="t-xs text-[#8a7a62]">360 × 640 · 导出 720 × 1280</span>
          </div>

          <div
            className="relative rounded-[4px] border border-[#c9b99f] p-4 sm:p-6"
            style={{
              background:
                'radial-gradient(120% 90% at 30% 0%, #EFE6D5, #E4D8C1 60%, #D8CAB0 100%)',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.6)',
            }}
          >
            <div
              ref={wrapRef}
              onMouseMove={handlePosterMove}
              onMouseLeave={handlePosterLeave}
              className="relative mx-auto w-full"
              style={{ maxWidth: 360, height: 640 * scale, perspective: 950 }}
            >
              <span
                className="tape z-20 hidden sm:block"
                style={{ top: -11, left: -14, width: 78, height: 22, transform: 'rotate(-26deg)' }}
                aria-hidden="true"
              />
              <span
                className="tape z-20 hidden sm:block"
                style={{ top: -11, right: -14, width: 78, height: 22, transform: 'rotate(24deg)' }}
                aria-hidden="true"
              />
              <div
                style={{
                  width: 360,
                  height: 640,
                  transform: `scale(${scale}) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
                  transformOrigin: 'top left',
                  transition: tilt.rx === 0 && tilt.ry === 0 ? 'transform 0.45s cubic-bezier(0.22,1,0.36,1)' : 'transform 0.08s linear',
                }}
              >
                <div
                  style={{
                    width: 360,
                    height: 640,
                    position: 'relative',
                    boxShadow: '0 22px 48px -18px rgba(40,26,10,0.68)',
                  }}
                >
                  {/* 屏幕预览专用鎏金流光层（位于 posterRef 外，不影响 PNG 纯净导出） */}
                  <div className="talisman-shimmer" aria-hidden="true" />
                  <div
                    ref={posterRef}
                    className="exporting"
                    style={{
                      width: 360,
                      height: 640,
                      position: 'relative',
                      overflow: 'hidden',
                    }}
                  >
                    <TalismanPoster form={form} badgeText={badgeText} passedCount={passedCount} />
                  </div>
                </div>
              </div>
            </div>

            <p className="t-xs mt-3 text-center text-[#7a6a52]">
              点左侧红色按钮即可下载高清无损 PNG；鼠标移入海报可预览烫金光泽。
            </p>
          </div>

          {/* 使用建议 */}
          <div className="paper-sheet mt-4 px-3 py-2.5 sm:px-4">
            <h4 className="t-sm flex items-center gap-1.5 font-black text-[#3f3a33]">
              <Sparkles size={13} className="text-[#B45309]" />
              这张符，怎么用才真的有用
            </h4>
            <ul className="t-sm mt-1 space-y-1 text-[#4a4034]">
              <li>① 存成爸妈手机的锁屏：每次亮屏都看见三条铁律，比你说十遍管用。</li>
              <li>② 先用左侧「专属防诈考题」发链接考考爸妈，练完再把平安符设成锁屏，印象深十倍。</li>
              <li>③ 暗号只用一次就换：在群里说过的暗号，等于没有暗号。</li>
            </ul>
          </div>
        </section>
      </div>

      <VoiceCloneRecorder open={recorderOpen} onClose={() => setRecorderOpen(false)} />
    </div>
  );
}

/* ==========================================================================
   9:16 新中式老黄历护身符（含中部「百诈不侵」铜钱祥云镇宅纹章）
   纯 HTML + 内联 SVG，html-to-image 可 100% 无损导出
   ========================================================================== */

function TalismanPoster({
  form,
  badgeText,
  passedCount,
}: {
  form: TalismanForm;
  badgeText: string;
  passedCount: number;
}) {
  const red = form.style === 'red';

  const theme = red
    ? {
        bg: 'linear-gradient(165deg,#A82020 0%,#9B1C1C 42%,#8A1414 72%,#7A0F0F 100%)',
        ink: '#FBF6EB',
        sub: '#EFD5B4',
        accent: '#E8C07A',
        frame: '#FBF6EB',
        ruleBg: 'rgba(0,0,0,0.16)',
        ruleBorder: 'rgba(251,246,235,0.22)',
        boxBg: 'rgba(251,246,235,0.10)',
        boxBorder: '#E8C07A',
        phoneBg: '#FBF6EB',
        phoneInk: '#9B1C1C',
        sealBg: '#FBF6EB',
        sealInk: '#9B1C1C',
      }
    : {
        bg: 'linear-gradient(165deg,#FBF6E9 0%,#F7F1E3 45%,#F1E8D4 78%,#EADFC6 100%)',
        ink: '#2B2119',
        sub: '#6b5a44',
        accent: '#C81E1E',
        frame: '#C81E1E',
        ruleBg: 'rgba(200,30,30,0.055)',
        ruleBorder: 'rgba(200,30,30,0.22)',
        boxBg: 'rgba(200,30,30,0.05)',
        boxBorder: '#C81E1E',
        phoneBg: '#FFFFFF',
        phoneInk: '#9B1C1C',
        sealBg: '#C81E1E',
        sealInk: '#FBF6EB',
      };

  const toText = form.to || '给最爱的家人';
  const questionText = form.question || '家里第一只小狗叫什么？';
  const reminderText = form.reminder || '答不上来，声音再像也立刻挂电话！';
  const phoneText = form.phone || '138-0013-8000';
  const phoneNoteText = form.phoneNote || '儿子小宇（有事直接打这个）';

  const toFontSize = toText.length > 12 ? 17 : toText.length > 8 ? 19 : 21;
  const questionFontSize = questionText.length > 18 ? 12.5 : 14;
  const phoneFontSize = phoneText.length > 16 ? 17 : phoneText.length > 13 ? 19 : 22;

  return (
    <div
      style={{
        width: 360,
        height: 640,
        position: 'relative',
        background: theme.bg,
        color: theme.ink,
        fontFamily: '"Songti SC","STSong","Noto Serif SC","SimSun",Georgia,serif',
        fontSize: 12,
        lineHeight: 1.3,
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      {/* 纸纹 */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          opacity: red ? 0.075 : 0.05,
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(0,0,0,0.5) 0 1px, transparent 1px 4px), repeating-linear-gradient(90deg, rgba(0,0,0,0.5) 0 1px, transparent 1px 4px)',
          pointerEvents: 'none',
        }}
        aria-hidden="true"
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: red
            ? 'radial-gradient(80% 55% at 50% 0%, rgba(255,220,180,0.18), transparent 62%)'
            : 'radial-gradient(80% 55% at 50% 0%, rgba(255,255,255,0.7), transparent 62%)',
          pointerEvents: 'none',
        }}
        aria-hidden="true"
      />

      {/* 大字水印 */}
      <div
        style={{
          position: 'absolute',
          right: -22,
          bottom: 132,
          fontSize: 180,
          fontWeight: 900,
          lineHeight: 1,
          color: theme.ink,
          opacity: 0.045,
          pointerEvents: 'none',
          fontFamily: '"Songti SC","STSong","SimSun",serif',
        }}
        aria-hidden="true"
      >
        醒
      </div>

      {/* 双线边框 */}
      <div
        style={{
          position: 'absolute',
          inset: 10,
          border: `2px solid ${theme.frame}`,
          opacity: red ? 0.9 : 0.85,
        }}
        aria-hidden="true"
      />
      <div
        style={{
          position: 'absolute',
          inset: 15,
          border: `0.8px solid ${theme.frame}`,
          opacity: 0.6,
        }}
        aria-hidden="true"
      />

      {/* 回纹四角 */}
      <Fret color={theme.accent} style={{ top: 18, left: 18 }} rotate={0} />
      <Fret color={theme.accent} style={{ top: 18, right: 18 }} rotate={90} />
      <Fret color={theme.accent} style={{ bottom: 18, right: 18 }} rotate={180} />
      <Fret color={theme.accent} style={{ bottom: 18, left: 18 }} rotate={270} />

      {/* 内容 */}
      <div
        style={{
          position: 'relative',
          height: '100%',
          padding: '26px 28px 24px',
          display: 'flex',
          flexDirection: 'column',
          boxSizing: 'border-box',
        }}
      >
        {/* 题头 */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', paddingLeft: 14, paddingRight: 10 }}>
          <div>
            <div style={{ fontSize: 8.5, letterSpacing: '0.36em', opacity: 0.72, marginBottom: 3 }}>
              家 庭 防 诈 档 案 馆
            </div>
            <div style={{ fontSize: 23, fontWeight: 900, letterSpacing: '0.08em', lineHeight: 1.12 }}>
              醒钟 · 平安符
            </div>
            <div
              style={{
                marginTop: 4,
                fontSize: 9.5,
                letterSpacing: '0.16em',
                color: theme.accent,
                fontWeight: 700,
              }}
            >
              宜核实 · 忌轻信 · 忌转账
            </div>
          </div>

          <div
            style={{
              flex: 'none',
              width: 42,
              height: 42,
              marginTop: 2,
              border: `2px solid ${theme.sealBg}`,
              color: theme.sealInk,
              background: theme.sealBg,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              fontSize: 9,
              fontWeight: 900,
              lineHeight: 1.2,
              letterSpacing: '0.08em',
              transform: 'rotate(-7deg)',
              boxShadow: red ? '0 2px 8px rgba(0,0,0,0.25)' : '0 2px 8px rgba(160,20,20,0.25)',
            }}
          >
            醒钟
            <br />
            平安
          </div>
        </div>

        <div style={{ height: 1, background: theme.frame, opacity: 0.45, margin: '7px 0 8px' }} />

        {/* 专属寄语 + 战绩 */}
        <div>
          <div style={{ fontSize: toFontSize, fontWeight: 900, letterSpacing: '0.03em', lineHeight: 1.2, wordBreak: 'break-word' }}>
            {toText}
          </div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              marginTop: 4,
              padding: '2px 8px',
              border: `1px solid ${theme.accent}`,
              color: theme.accent,
              fontSize: 9.5,
              letterSpacing: '0.05em',
              fontWeight: 700,
              background: red ? 'rgba(232,192,122,0.10)' : 'rgba(200,30,30,0.05)',
            }}
          >
            <span style={{ fontSize: 10 }}>★</span>
            {badgeText}
          </div>
        </div>

        {/* 三条铁律 */}
        <div style={{ marginTop: 8 }}>
          <div style={{ fontSize: 8.5, letterSpacing: '0.28em', opacity: 0.65, marginBottom: 3 }}>
            三 条 保 命 铁 律
          </div>
          {[
            { no: '一', text: '要短信验证码的 ＝ 骗子' },
            { no: '二', text: '让开屏幕共享的 ＝ 骗子' },
            { no: '三', text: '叫别告诉家人的 ＝ 骗子' },
          ].map((rule) => (
            <div
              key={rule.no}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '4.5px 8px',
                marginBottom: 3.5,
                background: theme.ruleBg,
                border: `0.8px solid ${theme.ruleBorder}`,
              }}
            >
              <span
                style={{
                  flex: 'none',
                  width: 15,
                  height: 15,
                  borderRadius: 999,
                  background: theme.accent,
                  color: red ? '#8A1414' : '#FBF6EB',
                  fontSize: 9,
                  fontWeight: 900,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {rule.no}
              </span>
              <span style={{ fontSize: 13, fontWeight: 900, letterSpacing: '0.02em', lineHeight: 1.22 }}>{rule.text}</span>
            </div>
          ))}
        </div>

        {/* 家庭暗号 */}
        <div
          style={{
            marginTop: 6,
            padding: '6.5px 10px 7px',
            border: `1.5px dashed ${theme.boxBorder}`,
            background: theme.boxBg,
          }}
        >
          <div
            style={{
              fontSize: 8.5,
              letterSpacing: '0.24em',
              color: theme.accent,
              fontWeight: 800,
              marginBottom: 2,
            }}
          >
            家 庭 专 属 暗 号
          </div>
          <div style={{ fontSize: questionFontSize, fontWeight: 900, lineHeight: 1.3, wordBreak: 'break-word' }}>
            {questionText}
          </div>
          <div style={{ fontSize: 9.5, marginTop: 2.5, color: theme.sub, lineHeight: 1.35, wordBreak: 'break-word' }}>
            {reminderText}
          </div>
        </div>

        {/* 中部镇宅铜钱祥云纹章（填满视觉重心，强化新中式仪式感） */}
        <div
          style={{
            margin: 'auto 0',
            padding: '4px 0',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ width: 38, height: 1, background: theme.accent, opacity: 0.55 }} />
            <GuardianMedallion accent={theme.accent} red={red} />
            <span style={{ width: 38, height: 1, background: theme.accent, opacity: 0.55 }} />
          </div>
          <div
            style={{
              marginTop: 3,
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 8.5,
              letterSpacing: '0.22em',
              color: theme.accent,
              fontWeight: 800,
              opacity: 0.9,
            }}
          >
            {[0, 1, 2, 3].map((idx) => (
              <span key={idx} style={{ opacity: idx < passedCount ? 1 : 0.32 }}>
                ★
              </span>
            ))}
            <span style={{ marginLeft: 3 }}>百 诈 不 侵 · 阖 家 岁 安</span>
          </div>
        </div>

        {/* 电话 */}
        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 8.5,
              letterSpacing: '0.22em',
              opacity: 0.72,
              marginBottom: 3.5,
            }}
          >
            <Phone size={10} strokeWidth={2.6} />
            遇 事 第 一 核 实 电 话
          </div>
          <div
            style={{
              background: theme.phoneBg,
              color: theme.phoneInk,
              padding: '6.5px 10px 6px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
            }}
          >
            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                style={{
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                  fontSize: phoneFontSize,
                  fontWeight: 900,
                  letterSpacing: '0.01em',
                  lineHeight: 1.08,
                  wordBreak: 'break-all',
                }}
              >
                {phoneText}
              </div>
              <div style={{ fontSize: 9.5, marginTop: 2, opacity: 0.85, letterSpacing: '0.03em', lineHeight: 1.25, wordBreak: 'break-word' }}>
                {phoneNoteText}
              </div>
            </div>
            <div
              style={{
                flex: 'none',
                width: 24,
                height: 24,
                borderRadius: 999,
                border: `1.5px solid ${theme.phoneInk}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                opacity: 0.8,
              }}
            >
              <Phone size={12} strokeWidth={2.4} />
            </div>
          </div>

          <div
            style={{
              marginTop: 5,
              textAlign: 'center',
              fontSize: 9,
              letterSpacing: '0.05em',
              color: theme.sub,
              lineHeight: 1.3,
            }}
          >
            遇事慢三秒，先打亲人原号码 · 110 / 96110
          </div>
        </div>

        {/* 页脚编号 */}
        <div
          style={{
            marginTop: 5,
            paddingLeft: 14,
            paddingRight: 14,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: 7.5,
            letterSpacing: '0.14em',
            opacity: 0.55,
          }}
        >
          <span>NO. 2026 · 醒钟制</span>
          <span>WAKEBELL FAMILY SEAL</span>
        </div>
      </div>
    </div>
  );
}

/** 传统外圆内方铜钱平安纹章（内联 SVG） */
function GuardianMedallion({ accent, red }: { accent: string; red: boolean }) {
  return (
    <svg viewBox="0 0 44 44" width="38" height="38" aria-hidden="true">
      <circle
        cx="22"
        cy="22"
        r="19.5"
        fill={red ? 'rgba(232,192,122,0.12)' : 'rgba(200,30,30,0.06)'}
        stroke={accent}
        strokeWidth="1.3"
      />
      <circle cx="22" cy="22" r="16" fill="none" stroke={accent} strokeWidth="0.7" strokeDasharray="2 2" opacity="0.75" />
      <rect
        x="15.5"
        y="15.5"
        width="13"
        height="13"
        fill="none"
        stroke={accent}
        strokeWidth="1.3"
        transform="rotate(45 22 22)"
      />
      <text
        x="22"
        y="10.2"
        textAnchor="middle"
        fontSize="6"
        fontWeight="900"
        fill={accent}
        fontFamily='"Songti SC",serif'
      >
        守
      </text>
      <text
        x="22"
        y="37.8"
        textAnchor="middle"
        fontSize="6"
        fontWeight="900"
        fill={accent}
        fontFamily='"Songti SC",serif'
      >
        护
      </text>
      <text
        x="8.2"
        y="24.2"
        textAnchor="middle"
        fontSize="6"
        fontWeight="900"
        fill={accent}
        fontFamily='"Songti SC",serif'
      >
        平
      </text>
      <text
        x="35.8"
        y="24.2"
        textAnchor="middle"
        fontSize="6"
        fontWeight="900"
        fill={accent}
        fontFamily='"Songti SC",serif'
      >
        安
      </text>
    </svg>
  );
}

function Fret({
  color,
  style,
  rotate,
}: {
  color: string;
  style: React.CSSProperties;
  rotate: number;
}) {
  return (
    <svg
      viewBox="0 0 28 28"
      width="20"
      height="20"
      style={{ position: 'absolute', transform: `rotate(${rotate}deg)`, opacity: 0.72, ...style }}
      aria-hidden="true"
    >
      <path
        d="M1 1h26v7H9v6h12v6H9v5H1z"
        fill="none"
        stroke={color}
        strokeWidth="1.4"
        strokeLinejoin="miter"
      />
    </svg>
  );
}
