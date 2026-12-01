import { motion } from 'framer-motion';
import { useEffect, useMemo } from 'react';
import { soundEngine } from '../utils/soundEngine';

type StampTone = 'cinnabar' | 'pine' | 'amber';
type StampSize = 'sm' | 'md' | 'lg';

interface CinnabarStampProps {
  /** 印章主字，4 字或 6 字最佳，自动排成 2 列竖读 */
  text: string;
  /** 顶部小号鉴定编号 */
  serial?: string;
  tone?: StampTone;
  size?: StampSize;
  /** 是否播放落章音效 */
  withSound?: boolean;
  /**
   * 是否播放「砸落」入场动画。
   * 已归档的结局在重新挂载时（切走页签再切回、切到别的案再切回来）
   * 不该再看起来像刚盖了一次章，此时传 false 直接定格到落定状态。
   */
  animateOnMount?: boolean;
  /** 落章延迟，毫秒 */
  delay?: number;
  className?: string;
}

const TONE_CLASS: Record<StampTone, string> = {
  cinnabar: 'stamp-cinnabar',
  pine: 'stamp-pine',
  amber: 'stamp-amber',
};

const SIZE_STYLE: Record<StampSize, { char: number; pad: string; serial: number }> = {
  sm: { char: 15, pad: '6px 10px 5px', serial: 7 },
  md: { char: 21, pad: '9px 14px 8px', serial: 8 },
  lg: { char: 28, pad: '13px 20px 12px', serial: 9.5 },
};

/**
 * 朱砂印章：双层红框 + 斑驳磨损 + 弹簧砸落。
 * 四字排 2×2、六字排 2×3，按传统印章「先右列后左列」竖读。
 */
export default function CinnabarStamp({
  text,
  serial,
  tone = 'cinnabar',
  size = 'md',
  withSound = true,
  animateOnMount = true,
  delay = 0,
  className = '',
}: CinnabarStampProps) {
  const chars = useMemo(() => text.replace(/\s/g, '').split(''), [text]);
  const cols = chars.length <= 3 ? 1 : 2;
  const rows = Math.ceil(chars.length / cols);
  const style = SIZE_STYLE[size];

  useEffect(() => {
    if (!withSound) return;
    const timer = window.setTimeout(() => {
      soundEngine.playStampThud();
    }, delay + 90);
    return () => window.clearTimeout(timer);
  }, [withSound, delay]);

  return (
    <motion.div
      initial={animateOnMount ? { scale: 2.4, opacity: 0, rotate: -18 } : false}
      animate={{ scale: 1, opacity: 0.92, rotate: -8 }}
      transition={{ type: 'spring', stiffness: 420, damping: 22, delay: delay / 1000 }}
      className={`stamp ${TONE_CLASS[tone]} ${className}`}
      style={{ padding: style.pad }}
      role="img"
      aria-label={`印章：${text}`}
    >
      <span className="stamp-bleed" aria-hidden="true" />
      <span className="stamp-ripple" aria-hidden="true" />
      <span className="stamp-noise" aria-hidden="true" />
      {serial ? (
        <span
          className="relative z-10 mb-[3px] font-black"
          style={{ fontSize: style.serial, letterSpacing: '0.12em', opacity: 0.85 }}
        >
          {serial}
        </span>
      ) : null}
      <span
        className="relative z-10 grid font-black"
        style={{
          gridTemplateRows: `repeat(${rows}, auto)`,
          gridAutoFlow: 'column',
          direction: 'rtl',
          gap: '1px 2px',
          fontSize: style.char,
          lineHeight: 1.12,
        }}
      >
        {chars.map((char, index) => (
          <span key={`${char}-${index}`} className="text-center">
            {char}
          </span>
        ))}
      </span>
    </motion.div>
  );
}
