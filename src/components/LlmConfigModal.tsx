import { AnimatePresence, motion } from 'framer-motion';
import { Cpu, KeyRound, Loader2, Sparkles, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getLlmConfig, LLM_PRESETS, resolveChatEndpoint, saveLlmConfig } from '../utils/llmScamEngine';

interface LlmConfigModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * 真·大模型对线引擎配置弹窗：
 * 支持一键选智谱免费 glm-4-flash / 硅基流动免费 Qwen / DeepSeek / 阿里云百炼，
 * 填入 API Key 后全站四大剧本立刻切换为真人级大模型多角色接梗飙戏！
 */
export default function LlmConfigModal({ open, onClose }: LlmConfigModalProps) {
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState(LLM_PRESETS[0].baseUrl);
  const [model, setModel] = useState(LLM_PRESETS[0].model);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;

      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), a[href], select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.offsetParent !== null);
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (!dialog.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const cfg = getLlmConfig();
    setApiKey(cfg.apiKey);
    setBaseUrl(cfg.baseUrl);
    setModel(cfg.model);
    setStatusMsg(null);
  }, [open]);

  const testAndSave = async () => {
    const cleanKey = apiKey.trim();
    const cleanBase = baseUrl.trim().replace(/\/+$/, '');
    const cleanModel = model.trim();
    if (!cleanKey) {
      setStatusMsg({ ok: false, text: '请先粘贴 API Key' });
      return;
    }

    setTesting(true);
    setStatusMsg(null);
    try {
      const res = await fetch(resolveChatEndpoint(cleanBase), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cleanKey}`,
        },
        body: JSON.stringify({
          model: cleanModel,
          max_tokens: 64,
          messages: [{ role: 'user', content: '回复OK' }],
        }),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        setStatusMsg({
          ok: false,
          text: `连接未通过（HTTP ${res.status}）：请检查平台、模型名与 API Key 是否匹配。${errText.slice(0, 60)}`,
        });
        setTesting(false);
        return;
      }
      saveLlmConfig({ apiKey: cleanKey, baseUrl: cleanBase, model: cleanModel });
      setStatusMsg({ ok: true, text: '连接成功！四大剧本已激活真·大模型多角色实时飙戏！' });
      window.setTimeout(() => onClose(), 800);
    } catch {
      setStatusMsg({ ok: false, text: '网络或跨域请求失败，请确认接口地址正确（推荐使用智谱/DeepSeek/硅基流动）。' });
    } finally {
      setTesting(false);
    }
  };

  return (
    <AnimatePresence>
      {open ? (
        <div
          ref={dialogRef}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="配置真大模型实时对线引擎"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2 }}
            className="paper-sheet serrated relative max-h-[92vh] w-full max-w-[540px] overflow-y-auto px-4 pb-4 pt-5 sm:px-5"
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#d6cbb8] pb-2.5">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-[2px] bg-[#15803D] px-1.5 py-0.5 font-mono text-[10px] font-black tracking-wider text-white">
                    LIVE LLM ENGINE
                  </span>
                  <span className="t-xs font-bold text-[#8a7a62]">支持纯前端跨域直连 · 断网自动兜底</span>
                </div>
                <h3 className="t-h2 mt-1 text-[#1c1917]">激活「真·大模型」活人级接梗对线</h3>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={onClose}
                className="rounded-[3px] border border-[#c9b99f] bg-[#FBF6EA] p-1.5 text-[#57534E] hover:text-[#1c1917]"
                aria-label="关闭弹窗"
              >
                <X size={16} />
              </button>
            </div>

            <p className="t-xs mt-2.5 leading-relaxed text-[#57534E]">
              接入大模型后，无论是反讽吐槽（如“名额就一个不留给你家人？”）还是花式盘问，假孙子、假警官和群里 31 个托儿都会<strong className="text-[#8B1A1A]">逐字接你的梗实时飙戏</strong>！也可将 Key 写入项目根目录 <code className="rounded bg-[#efe7d8] px-1 font-mono">.env</code> 打包部署，评委点开无需任何配置。
            </p>

            {/* 一键选平台 */}
            <div className="mt-3">
              <p className="t-xs mb-1.5 font-black text-[#3f3a33]">1. 选择模型服务商（前两项官方提供永久免费模型）：</p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {LLM_PRESETS.map((p) => {
                  const active = baseUrl === p.baseUrl && model === p.model;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setBaseUrl(p.baseUrl);
                        setModel(p.model);
                        setStatusMsg(null);
                      }}
                      className={`rounded-[3px] border p-2 text-left transition-colors ${
                        active
                          ? 'border-[#C81E1E] bg-[#FEF2F2]'
                          : 'border-[#d6cbb8] bg-[#FFFDF8] hover:border-[#b9a17f]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="t-xs font-black text-[#2c221b]">{p.name}</span>
                        <span className="rounded-[2px] bg-[#FEF08A] px-1 py-[1px] text-[10px] font-bold text-[#7C2D12]">
                          {p.tag}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10.5px] leading-snug text-[#7a6a52]">{p.help}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 填写接口与 Key */}
            <div className="mt-3 space-y-2">
              <div>
                <label htmlFor="llm-api-key" className="t-xs mb-1 flex items-center gap-1 font-bold text-[#3f3a33]">
                  <KeyRound size={12} className="text-[#C81E1E]" />
                  2. API Key（仅保存在当前浏览器本地或 .env）
                </label>
                <input
                  id="llm-api-key"
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="sk-..."
                  className="paper-field font-mono text-[13px]"
                />
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label htmlFor="llm-base-url" className="t-xs mb-1 block font-bold text-[#57534E]">接口 Base URL</label>
                  <input
                    id="llm-base-url"
                    type="text"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    className="paper-field font-mono text-[12px]"
                  />
                </div>
                <div>
                  <label htmlFor="llm-model" className="t-xs mb-1 block font-bold text-[#57534E]">模型名称 Model</label>
                  <input
                    id="llm-model"
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    className="paper-field font-mono text-[12px]"
                  />
                </div>
              </div>
            </div>

            {statusMsg ? (
              <p
                className={`t-xs mt-2.5 rounded-[2px] border px-2.5 py-1.5 font-bold ${
                  statusMsg.ok
                    ? 'border-[#15803D]/40 bg-[#F0FDF4] text-[#116230]'
                    : 'border-[#C81E1E]/40 bg-[#FEF2F2] text-[#991B1B]'
                }`}
              >
                {statusMsg.text}
              </p>
            ) : null}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#d6cbb8] pt-3">
              <button
                type="button"
                onClick={() => {
                  saveLlmConfig(null);
                  setApiKey('');
                  setStatusMsg({ ok: true, text: '已清除自定义 Key，恢复本地离线规则引擎。' });
                }}
                className="t-xs inline-flex items-center gap-1 text-[#8a7a62] hover:text-[#8B1A1A]"
              >
                <Trash2 size={12} />
                清除已存 Key
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={testAndSave}
                  disabled={testing}
                  className="btn btn-cinnabar px-4 text-[14px]"
                  style={{ minHeight: 40 }}
                >
                  {testing ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      正在验证连通性…
                    </>
                  ) : (
                    <>
                      <Cpu size={15} />
                      验证并启用真 AI 对线
                    </>
                  )}
                </button>
              </div>
            </div>

            <p className="t-xs mt-2 flex items-center gap-1 text-[#8a7a62]">
              <Sparkles size={11} className="text-[#B45309]" />
              参赛打包提示：把 Key 放进 <code className="font-mono">VITE_LLM_API_KEY</code> 后执行 build，部署到 Qoder Sites 即默认满血开启！
            </p>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
