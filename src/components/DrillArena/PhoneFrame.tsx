import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

export interface PhonePushBanner {
  kind: 'danger' | 'safe';
  app: string;
  title: string;
  body: string;
}

interface PhoneFrameProps {
  children: ReactNode;
  /** 来电震动 */
  ringing?: boolean;
  /** 中招红光警报 */
  alarm?: boolean;
  /** 状态栏文字颜色 */
  statusTone?: 'dark' | 'light';
  /** 与剧本匹配的状态栏时间（不传则使用本机时间） */
  statusTime?: string;
  /** 屏幕背景（露出前的底色） */
  screenBackground?: string;
  /** 机身下方的一行小字 */
  caption?: string;
  /** 结局时从屏幕顶部弹下的高仿真系统通知（银行扣款 / 反诈中心拦截） */
  pushBanner?: PhonePushBanner | null;
  screenClassName?: string;
}

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 20_000);
    return () => window.clearInterval(timer);
  }, []);
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

/**
 * 桌面实体仿真手机：深空灰双层边框、听筒刘海、状态栏、侧键、震动与红光警报。
 * 所有装饰均为纯 CSS，无外部图片。
 */
export default function PhoneFrame({
  children,
  ringing = false,
  alarm = false,
  statusTone = 'dark',
  statusTime,
  screenBackground,
  caption,
  pushBanner = null,
  screenClassName = '',
}: PhoneFrameProps) {
  const liveTime = useClock();
  const time = statusTime ?? liveTime;
  const light = statusTone === 'light';

  return (
    <div className="relative flex w-full flex-col items-center">
      {/* 舞台暖光氛围背光 + 桌面投影 */}
      <div
        className="pointer-events-none absolute -inset-x-4 top-6 h-[86%] rounded-full opacity-55 blur-2xl"
        style={{
          background: alarm
            ? 'radial-gradient(circle, rgba(200,30,30,0.28), transparent 68%)'
            : 'radial-gradient(circle, rgba(255,248,230,0.85), transparent 70%)',
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-4 left-1/2 h-9 w-[78%] -translate-x-1/2 rounded-[50%] bg-[#3a2c18]/25 blur-[14px]"
        aria-hidden="true"
      />

      <div className={`phone-shell ${ringing ? 'phone-shaking' : ''} ${alarm ? 'phone-alarm' : ''}`}>
        {/* 侧键 */}
        <span className="phone-side-key phone-side-key--left" style={{ top: 96, height: 26 }} aria-hidden="true" />
        <span className="phone-side-key phone-side-key--left" style={{ top: 150, height: 52 }} aria-hidden="true" />
        <span className="phone-side-key phone-side-key--left" style={{ top: 214, height: 52 }} aria-hidden="true" />
        <span className="phone-side-key" style={{ top: 172, height: 84 }} aria-hidden="true" />

        <div className="phone-screen" style={screenBackground ? { background: screenBackground } : undefined}>
          {/* 状态栏 */}
          <div className={`phone-statusbar ${light ? 'text-white' : 'text-[#1c1917]'}`}>
            <span className="t-mono pl-1 text-[11.5px] font-bold">{time}</span>
            <span className="flex items-center gap-1.5 pr-1">
              <span className="flex items-end gap-[1.5px]" aria-hidden="true">
                <i className="block w-[2.5px] rounded-sm bg-current" style={{ height: 3, opacity: 0.6 }} />
                <i className="block w-[2.5px] rounded-sm bg-current" style={{ height: 5, opacity: 0.75 }} />
                <i className="block w-[2.5px] rounded-sm bg-current" style={{ height: 7 }} />
                <i className="block w-[2.5px] rounded-sm bg-current" style={{ height: 9 }} />
              </span>
              <span className="text-[10px] font-black tracking-tight">5G</span>
              <span className="relative flex h-[11px] w-[22px] items-center rounded-[3px] border border-current/60 px-[1.5px]">
                <i className="block h-[6px] w-[13px] rounded-[1px] bg-current" />
                <i className="absolute -right-[3px] top-1/2 h-[4px] w-[2px] -translate-y-1/2 rounded-r-sm bg-current" />
              </span>
            </span>
          </div>

          {/* 刘海 */}
          <div className="phone-notch" aria-hidden="true" />

          {/* 顶部高仿真 iOS 通知横幅（银行扣款警报 / 国家反诈中心拦截） */}
          <AnimatePresence>
            {pushBanner ? (
              <motion.div
                key={`${pushBanner.kind}-${pushBanner.title}`}
                initial={{ y: -80, opacity: 0, scale: 0.94 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                exit={{ y: -60, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 380, damping: 24 }}
                className={`pointer-events-none absolute inset-x-2.5 top-[38px] z-[48] rounded-[14px] border px-3 py-2 text-white shadow-[0_12px_28px_-8px_rgba(0,0,0,0.55)] backdrop-blur-md ${
                  pushBanner.kind === 'danger' ? 'border-[#FCA5A5]/60' : 'border-[#86EFAC]/60'
                }`}
                style={{
                  background:
                    pushBanner.kind === 'danger' ? 'rgba(43, 9, 9, 0.94)' : 'rgba(6, 46, 24, 0.94)',
                }}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="flex items-center gap-1.5 text-[10.5px] font-bold opacity-90">
                    {pushBanner.kind === 'danger' ? (
                      <AlertTriangle size={12} className="text-[#F87171]" strokeWidth={2.8} />
                    ) : (
                      <ShieldCheck size={12} className="text-[#4ADE80]" strokeWidth={2.8} />
                    )}
                    {pushBanner.app}
                  </span>
                  <span className="text-[10px] opacity-65">现在</span>
                </div>
                <p className="mt-0.5 text-[12px] font-black leading-snug">{pushBanner.title}</p>
                <p className="mt-0.5 text-[10.5px] leading-snug opacity-85">{pushBanner.body}</p>
              </motion.div>
            ) : null}
          </AnimatePresence>

          {/* 屏幕内容 */}
          <div className={`relative min-h-0 flex-1 overflow-hidden ${screenClassName}`}>{children}</div>

          {/* 屏幕玻璃反光 */}
          <div
            className="pointer-events-none absolute inset-0 z-[22]"
            style={{
              background:
                'linear-gradient(118deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.04) 18%, transparent 34%, transparent 100%)',
            }}
            aria-hidden="true"
          />

          <div className="phone-home-bar" aria-hidden="true" />

          {alarm ? (
            <div
              className="pointer-events-none absolute inset-0 z-[23]"
              style={{
                background:
                  'radial-gradient(circle at 50% 50%, transparent 58%, rgba(200,30,30,0.16) 100%)',
              }}
              aria-hidden="true"
            />
          ) : null}
        </div>
      </div>

      {caption ? (
        <p className="mt-5 max-w-[340px] text-center text-[12.5px] leading-relaxed text-[#7d6f5b]">{caption}</p>
      ) : null}
    </div>
  );
}
