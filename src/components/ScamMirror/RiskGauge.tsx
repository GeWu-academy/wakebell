import { motion } from 'framer-motion';
import type { RiskLevel } from '../../types';

interface RiskGaugeProps {
  score: number;
  level: RiskLevel;
  label: string;
}

const CX = 110;
const CY = 104;
const R = 80;

const TONE: Record<RiskLevel, { main: string; glow: string }> = {
  high: { main: '#C81E1E', glow: 'rgba(200,30,30,0.28)' },
  medium: { main: '#B45309', glow: 'rgba(180,83,9,0.26)' },
  low: { main: '#15803D', glow: 'rgba(21,128,61,0.24)' },
};

function polar(radius: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: CX + radius * Math.cos(rad), y: CY - radius * Math.sin(rad) };
}

function arcPath(fromDeg: number, toDeg: number, radius: number) {
  const start = polar(radius, fromDeg);
  const end = polar(radius, toDeg);
  const large = Math.abs(fromDeg - toDeg) > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${large} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

const angleOf = (score: number) => 180 - (Math.max(0, Math.min(100, score)) / 100) * 180;

/**
 * 老式半圆指针风险仪表盘：绿 → 琥珀 → 朱砂三段弧 + 弹簧指针。
 * 完全自绘 SVG，无第三方图表库。
 */
export default function RiskGauge({ score, level, label }: RiskGaugeProps) {
  const clamped = Math.max(0, Math.min(100, score));
  // 指针垂直向上绘制：0 分指向最左 (-90°)，50 分竖直向上 (0°)，100 分指向最右 (+90°)
  const rotation = (clamped / 100) * 180 - 90;
  const tone = TONE[level];

  return (
    <div className="relative">
      <svg viewBox="0 0 220 176" className="h-auto w-full max-w-[260px]" role="img" aria-label={`风险评分 ${score} 分，${label}`}>
        <defs>
          <linearGradient id="gaugeFace" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFDF7" />
            <stop offset="70%" stopColor="#F6EFE0" />
            <stop offset="100%" stopColor="#EBE0CB" />
          </linearGradient>
          <filter id="needleShadow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="1.2" stdDeviation="1.2" floodColor="#3a2c18" floodOpacity="0.35" />
          </filter>
        </defs>

        {/* 底盘 */}
        <path d={arcPath(180, 0, R + 15)} fill="none" stroke="#C9B99F" strokeWidth="1" opacity="0.7" />

        {/* 三段弧 */}
        <path d={arcPath(180, 135, R)} fill="none" stroke="#15803D" strokeWidth="15" strokeLinecap="butt" opacity="0.92" />
        <path d={arcPath(135, 72, R)} fill="none" stroke="#D9A21B" strokeWidth="15" strokeLinecap="butt" opacity="0.92" />
        <path d={arcPath(72, 0, R)} fill="none" stroke="#C81E1E" strokeWidth="15" strokeLinecap="butt" opacity="0.92" />

        {/* 内圈装饰 */}
        <path d={arcPath(180, 0, R - 12)} fill="none" stroke="#D6CBB8" strokeWidth="1" opacity="0.9" />
        <path d={arcPath(180, 0, R - 12)} fill="none" stroke="#8a7a62" strokeWidth="0.6" strokeDasharray="1 5" opacity="0.45" />

        {/* 刻度 */}
        {Array.from({ length: 11 }).map((_, i) => {
          const s = i * 10;
          const a = angleOf(s);
          const outer = polar(R - 19, a);
          const inner = polar(R - (i % 5 === 0 ? 28 : 24), a);
          return (
            <line
              key={s}
              x1={outer.x}
              y1={outer.y}
              x2={inner.x}
              y2={inner.y}
              stroke={i % 5 === 0 ? '#57534E' : '#9a8a70'}
              strokeWidth={i % 5 === 0 ? 1.6 : 1}
              strokeLinecap="round"
            />
          );
        })}

        <text x={CX - R - 4} y={CY + 14} textAnchor="middle" fontSize="9" fill="#8a7a62" fontFamily="ui-monospace, monospace">
          0
        </text>
        <text x={CX + R + 4} y={CY + 14} textAnchor="middle" fontSize="9" fill="#8a7a62" fontFamily="ui-monospace, monospace">
          100
        </text>

        {/* 指针：外层平移到圆心，内层放入对称透明圆保证 Framer Motion 旋转中心恒为 (0, 0) */}
        <g transform={`translate(${CX}, ${CY})`}>
          <motion.g
            initial={{ rotate: -90 }}
            animate={{ rotate: rotation }}
            transition={{ type: 'spring', stiffness: 62, damping: 13, mass: 0.9 }}
            style={{ originX: 0.5, originY: 0.5 }}
          >
            <circle cx={0} cy={0} r={R - 10} fill="transparent" pointerEvents="none" />
            <path
              d={`M -4.6 0 L 0 ${-(R - 12)} L 4.6 0 Z`}
              fill={tone.main}
              stroke="#6b1010"
              strokeOpacity="0.25"
              strokeWidth="0.5"
              filter="url(#needleShadow)"
            />
            <circle cx={0} cy={0} r="7.5" fill="#F8F1E1" stroke={tone.main} strokeWidth="2" />
            <circle cx={0} cy={0} r="2.6" fill={tone.main} />
          </motion.g>
        </g>

        {/* 读数 */}
        <text
          x={CX}
          y={CY + 50}
          textAnchor="middle"
          fontSize="34"
          fontWeight="900"
          fill={tone.main}
          fontFamily='"Songti SC", Georgia, serif'
        >
          {score}
        </text>
        <text x={CX} y={CY + 63} textAnchor="middle" fontSize="8" fill="#8a7a62" letterSpacing="2">
          风险评分 / 100
        </text>
      </svg>

      <div className="mt-1 text-center">
        <span
          className="font-song inline-block rounded-[2px] border px-2 py-0.5 text-[12px] font-black tracking-wider"
          style={{ color: tone.main, borderColor: `${tone.main}55`, background: `${tone.main}0D` }}
        >
          {label}
        </span>
      </div>
    </div>
  );
}
