import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

interface RedPenUnderlineProps {
  children: ReactNode;
  className?: string;
  color?: string;
  thickness?: number;
  /** 是否播放入场描线动画 */
  animate?: boolean;
  /** 双线（更像真红笔来回划两道） */
  double?: boolean;
}

/**
 * 手绘感红色波浪下划线：SVG 路径 + 归一化 pathLength 描线动画，宽度自适应。
 */
export function RedPenUnderline({
  children,
  className = '',
  color = '#C81E1E',
  thickness = 2.2,
  animate = true,
  double = false,
}: RedPenUnderlineProps) {
  return (
    <span className={`relative inline-block ${className}`}>
      <span className="relative z-10">{children}</span>
      <svg
        className="redpen-svg pointer-events-none absolute inset-x-[-2px] bottom-[-5px] h-[9px] w-[calc(100%+4px)]"
        viewBox="0 0 200 10"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <motion.path
          d="M1 6.4 C 16 2.1, 31 8.6, 47 5.2 S 79 2.4, 95 5.9 S 128 8.9, 145 5.1 S 178 2.6, 199 6.2"
          fill="none"
          stroke={color}
          strokeWidth={thickness}
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={animate ? '1' : undefined}
          opacity={animate ? undefined : 0.92}
          initial={animate ? { strokeDashoffset: 1, opacity: 0 } : false}
          animate={animate ? { strokeDashoffset: 0, opacity: 0.92 } : undefined}
          transition={{ duration: 0.55, ease: 'easeInOut' }}
        />
        {double ? (
          <motion.path
            d="M2 8.2 C 24 4.6, 48 9.4, 70 6.6 S 102 4.1, 126 7.6 S 168 8.8, 198 5.4"
            fill="none"
            stroke={color}
            strokeWidth={thickness * 0.6}
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray={animate ? '1' : undefined}
            opacity={animate ? undefined : 0.55}
            initial={animate ? { strokeDashoffset: 1 } : false}
            animate={animate ? { strokeDashoffset: 0 } : undefined}
            transition={{ duration: 0.5, delay: 0.12, ease: 'easeInOut' }}
          />
        ) : null}
      </svg>
    </span>
  );
}

interface RedPenCircleProps {
  children: ReactNode;
  className?: string;
  color?: string;
  active?: boolean;
}

/**
 * 手绘红圈：双椭圆交叉，像法医在证物上圈了一笔。
 */
export function RedPenCircle({ children, className = '', color = '#C81E1E', active = true }: RedPenCircleProps) {
  return (
    <span className={`relative inline-block ${className}`}>
      <span className="relative z-10">{children}</span>
      {active ? (
        <svg
          className="redpen-svg pointer-events-none absolute inset-[-6px] h-[calc(100%+12px)] w-[calc(100%+12px)]"
          viewBox="0 0 120 60"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <motion.ellipse
            cx="60"
            cy="30"
            rx="56"
            ry="27"
            fill="none"
            stroke={color}
            strokeWidth="2.1"
            strokeLinecap="round"
            transform="rotate(-1.6 60 30)"
            pathLength={1}
            strokeDasharray="1"
            initial={{ strokeDashoffset: 1, opacity: 0 }}
            animate={{ strokeDashoffset: 0, opacity: 0.9 }}
            transition={{ duration: 0.6, ease: 'easeInOut' }}
          />
          <motion.ellipse
            cx="61"
            cy="29.2"
            rx="53"
            ry="24.5"
            fill="none"
            stroke={color}
            strokeWidth="1.1"
            opacity={0.5}
            transform="rotate(1.2 60 30)"
            pathLength={1}
            strokeDasharray="1"
            initial={{ strokeDashoffset: 1 }}
            animate={{ strokeDashoffset: 0 }}
            transition={{ duration: 0.55, delay: 0.1 }}
          />
        </svg>
      ) : null}
    </span>
  );
}

interface BreachMarkProps {
  /** 破绽透视眼是否开启 */
  active: boolean;
  /** 红笔批注标签 */
  tags?: string[];
  /** 大白话备注（作为 title 与读屏文本） */
  note?: string;
  /** 标签靠右还是靠左 */
  align?: 'left' | 'right';
  children: ReactNode;
  className?: string;
  /** 标签是否显示在下方（避免顶部被裁切） */
  below?: boolean;
  /** 标签是否参与文档流（聊天气泡用，避免遮挡上下消息） */
  inline?: boolean;
}

/**
 * 破绽透视眼：开启后给诈骗话术套上红色虚线框 + 手绘批注标签。
 */
export function BreachMark({
  active,
  tags = [],
  note,
  align = 'left',
  children,
  className = '',
  below = false,
  inline = false,
}: BreachMarkProps) {
  return (
    <span className={`${inline ? 'block' : 'inline-block'} ${className}`}>
      <span className="breach-outline inline-block" data-on={active} title={note}>
        {children}
      </span>
      {active && tags.length > 0 ? (
        inline ? (
          <span className="mt-1 flex flex-wrap gap-1">
            {tags.map((tag) => (
              <span key={tag} className="breach-tag">
                <span aria-hidden="true">⚠</span>
                {tag}
              </span>
            ))}
          </span>
        ) : (
          <span
            className={`pointer-events-none absolute z-30 flex flex-col gap-1 ${
              align === 'right' ? 'right-0 items-end' : 'left-0 items-start'
            }`}
            style={below ? { top: 'calc(100% + 5px)' } : { bottom: 'calc(100% + 5px)' }}
          >
            {tags.map((tag) => (
              <span key={tag} className="breach-tag">
                <span aria-hidden="true">⚠</span>
                {tag}
              </span>
            ))}
          </span>
        )
      ) : null}
    </span>
  );
}

/** 静态红色批注箭头（指向某处证物） */
export function RedPenArrow({ className = '', flip = false }: { className?: string; flip?: boolean }) {
  return (
    <svg
      className={`pointer-events-none ${className}`}
      viewBox="0 0 90 46"
      fill="none"
      aria-hidden="true"
      style={{ transform: flip ? 'scaleX(-1)' : undefined }}
    >
      <path
        d="M3 40C14 39 22 31 30 24C38 17 47 10 61 7"
        stroke="#C81E1E"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path d="M60 7L52 4M60 7L56 15" stroke="#C81E1E" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}
