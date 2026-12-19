import { Search } from 'lucide-react';
import type { UrlReport } from '../../types';

interface UrlDissectorProps {
  urls: UrlReport[];
}

const RISK_STYLE: Record<'safe' | 'warning' | 'critical', { box: string; text: string; dot: string; ring: string }> = {
  safe: { box: 'border-[#15803D]/[0.35] bg-[#F0FDF4]', text: 'text-[#116230]', dot: 'bg-[#15803D]', ring: 'border-[#15803D]/45 text-[#15803D]' },
  warning: { box: 'border-[#B45309]/40 bg-[#FFFBEB]', text: 'text-[#7C2D12]', dot: 'bg-[#B45309]', ring: 'border-[#B45309]/50 text-[#B45309]' },
  critical: { box: 'border-[#C81E1E]/40 bg-[#FEF2F2]', text: 'text-[#8B1A1A]', dot: 'bg-[#C81E1E]', ring: 'border-[#C81E1E]/[0.45] text-[#C81E1E]' },
};

/**
 * 放大镜域名解剖卡：把一条 URL 拆成 5 段彩色块，一眼看穿李鬼域名。
 */
export default function UrlDissector({ urls }: UrlDissectorProps) {
  if (urls.length === 0) return null;

  return (
    <div className="space-y-2.5">
      {urls.map((url, index) => {
        const danger = url.score >= 25;
        const safe = url.score === 0;
        const warning = !danger && !safe;
        const level: 'safe' | 'warning' | 'critical' = danger ? 'critical' : warning ? 'warning' : 'safe';
        return (
          <div
            key={`${url.raw}-${url.host}-${index}`}
            className="relative overflow-hidden rounded-[3px] border border-[#c9b99f] bg-[#FFFDF7]"
          >
            {/* 卡头 */}
            <div className="flex items-center gap-2 border-b border-[#e2d7c2] bg-[#F6EFE0] px-2.5 py-1.5">
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full border ${RISK_STYLE[level].box} ${RISK_STYLE[level].text}`}
              >
                <Search size={11} strokeWidth={3} />
              </span>
              <span className="t-sm font-black text-[#3f3a33]">放大镜 · 域名五段解剖</span>
              <span
                className={`t-xs ml-auto rounded-[2px] border px-1.5 py-[1px] font-black ${
                  danger
                    ? 'border-[#C81E1E]/40 bg-[#C81E1E] text-white'
                    : safe
                      ? 'border-[#15803D]/35 bg-[#DCFCE7] text-[#116230]'
                      : 'border-[#B45309]/40 bg-[#FEF08A] text-[#7C2D12]'
                }`}
              >
                {url.verdict}
              </span>
            </div>

            <div className="px-2.5 py-2">
              <p className="t-xs mb-1.5 break-all font-mono text-[#57534E]">
                原文：<span className="font-bold text-[#1c1917]">{url.raw}</span>
              </p>

              {/* 五段色块 */}
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-5">
                {url.segments.map((seg) => {
                  const style = RISK_STYLE[seg.risk];
                  return (
                    <div
                      key={seg.label}
                      className={`rounded-[2px] border px-1.5 py-1 ${style.box}`}
                      title={seg.note}
                    >
                      <div className="flex items-center gap-1">
                        <span className={`h-1.5 w-1.5 flex-none rounded-full ${style.dot}`} />
                        <span className={`text-[10px] font-black tracking-wide ${style.text}`}>{seg.label}</span>
                      </div>
                      <p className={`t-xs mt-0.5 break-all font-mono font-bold leading-snug ${style.text}`}>
                        {seg.value}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* 逐条风险点 */}
              <ul className="mt-2 space-y-1">
                {(url.issues.length > 0
                  ? url.issues
                  : [
                      url.verdict === '正规官方域名'
                        ? '该链接属于常见官方白名单域名，但涉及钱财仍建议从官方 App 自行进入。'
                        : '未发现典型钓鱼特征，但陌生链接仍建议从官方渠道重新进入。',
                    ]
                ).map((issue, index) => (
                  <li key={issue} className="flex gap-1.5">
                    <span
                      className={`font-song mt-[1px] flex h-[17px] w-[17px] flex-none items-center justify-center rounded-full border text-[10px] font-black ${RISK_STYLE[level].ring}`}
                    >
                      {index + 1}
                    </span>
                    <span className="t-xs leading-relaxed text-[#4a4034]">{issue}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        );
      })}
    </div>
  );
}
