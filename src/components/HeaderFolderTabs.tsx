import { PhoneCall, ScanSearch, ShieldCheck, Type, Volume2, VolumeX } from 'lucide-react';
import type { TabKey } from '../types';

interface HeaderFolderTabsProps {
  tab: TabKey;
  onTabChange: (tab: TabKey) => void;
  elderMode: boolean;
  onToggleElder: () => void;
  voiceOn: boolean;
  onToggleVoice: () => void;
  passed: number;
  activeCaseIndex: number;
}

const TABS: { key: TabKey; no: string; label: string; short: string; Icon: typeof PhoneCall }[] = [
  { key: 'drill', no: '01', label: '实战演练场', short: '演练场', Icon: PhoneCall },
  { key: 'mirror', no: '02', label: '话术照妖镜', short: '照妖镜', Icon: ScanSearch },
  { key: 'talisman', no: '03', label: '家庭护身符', short: '护身符', Icon: ShieldCheck },
];

export default function HeaderFolderTabs({
  tab,
  onTabChange,
  elderMode,
  onToggleElder,
  voiceOn,
  onToggleVoice,
  passed,
  activeCaseIndex,
}: HeaderFolderTabsProps) {
  const archiveLabel =
    tab === 'drill'
      ? `纸质档案 · 第 0${activeCaseIndex} 案`
      : tab === 'mirror'
        ? '纸质档案 · 照妖鉴'
        : '纸质档案 · 平安符';

  return (
    <header className="head-kraft no-print sticky top-0 z-40">
      <div className="mx-auto w-full max-w-[1480px] px-3 sm:px-6">
        {/* 上排：Logo 印章 + 标题 + 拟物开关 */}
        <div className="flex items-center justify-between gap-2 py-2 sm:gap-3 sm:py-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {/* 朱砂方块印章 Logo */}
            <div
              className="relative flex h-[46px] w-[46px] flex-none items-center justify-center rounded-[3px] border-[2.5px] border-[#9d1515] bg-[#b81a1a] text-[#fdf6ec] shadow-[0_3px_7px_-3px_rgba(110,20,20,0.8)] sm:h-[52px] sm:w-[52px]"
              style={{ transform: 'rotate(-4deg)' }}
              aria-hidden="true"
            >
              <span
                className="font-song grid text-[17px] font-black leading-[1.02] sm:text-[19px]"
                style={{ writingMode: 'vertical-rl', letterSpacing: '0.08em' }}
              >
                醒钟
              </span>
              <span className="pointer-events-none absolute inset-[3px] rounded-[1px] border border-[#fdf6ec]/[0.45]" />
            </div>

            <div className="min-w-0 flex-1 max-w-[620px]">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <h1 className="t-h1 truncate text-[#1c1917]">醒钟</h1>
                <span className="font-song hidden text-[13px] font-bold tracking-[0.18em] text-[#8a6a4a] sm:inline">
                  WAKEBELL
                </span>
                <span className="hidden rounded-sm border border-[#b9a888] bg-[#f6efe0]/70 px-1.5 py-[1px] text-[10.5px] font-bold tracking-wider text-[#6b5a44] md:inline">
                  银发防诈实景剧场
                </span>
              </div>

              {/* 横向无缝滚动警示条（鼠标悬停自动暂停阅读） */}
              <div
                className="header-marquee t-xs mt-0.5 text-[#6b6152]"
                aria-label="家里那部手机 · 四场实景演练，练一次，少一次被坑"
              >
                <div className="header-marquee-track" aria-hidden="true">
                  {[0, 1].map((dup) => (
                    <span key={dup} className="inline-flex items-center gap-6 pr-10">
                      <span>家里那部手机 · 四场实景演练，练一次，少一次被坑</span>
                      <span className="text-[#8B1A1A]">
                        保命铁律：要验证码的＝骗子 · 让开屏幕共享的＝骗子 · 叫别告诉家人的＝骗子
                      </span>
                      <span>遇事慢三秒 · 先打亲人原号码核实 · 认准全国反诈专线 96110</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 拟物双开关 */}
          <div className="flex flex-none items-center gap-2 sm:gap-4">
            <SwitchControl
              icon={elderMode ? <Type size={14} strokeWidth={2.6} /> : <Type size={14} strokeWidth={2.2} />}
              label="长辈超大字"
              shortLabel="超大字"
              checked={elderMode}
              onChange={onToggleElder}
              hint="正文放大到 21px"
            />
            <SwitchControl
              icon={voiceOn ? <Volume2 size={14} strokeWidth={2.4} /> : <VolumeX size={14} strokeWidth={2.4} />}
              label="语音朗读"
              shortLabel="语音"
              checked={voiceOn}
              onChange={onToggleVoice}
              hint="慢速中文播报"
            />
            <div className="hidden text-right lg:block">
              <div className="t-xs text-[#7a6d5a]">识破战绩</div>
              <div className="font-song text-[17px] font-black leading-tight text-[#9b1c1c]">
                {passed}
                <span className="text-[12px] text-[#8a7a62]"> / 4 关</span>
              </div>
            </div>
          </div>
        </div>

        {/* 下排：牛皮纸档案夹耳标 */}
        <nav aria-label="模块切换" className="relative -mb-px overflow-x-auto overflow-y-hidden thin-scroll">
          <div className="tabstrip min-w-max pr-3">
            {TABS.map(({ key, no, label, short, Icon }) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  className="folder-tab"
                  data-active={active}
                  onClick={() => onTabChange(key)}
                  aria-current={active ? 'page' : undefined}
                >
                  <span
                    className={`font-mono text-[11.5px] font-bold tracking-tight ${
                      active ? 'text-[#b32020]' : 'text-[#8d7f69]'
                    }`}
                  >
                    {no}
                  </span>
                  <span className="hidden sm:block">
                    <Icon size={15} strokeWidth={2.3} className={active ? 'text-[#8a3a1a]' : 'text-[#7c705e]'} />
                  </span>
                  <span className="hidden sm:inline">{label}</span>
                  <span className="sm:hidden">{short}</span>
                  {key === 'drill' ? (
                    <span
                      className={`ml-0.5 inline-flex h-[16px] min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-black ${
                        passed >= 4 ? 'bg-[#15803D] text-white' : 'bg-[#c9b99f] text-[#4a3f2f]'
                      }`}
                    >
                      {passed}
                    </span>
                  ) : null}
                </button>
              );
            })}
            <span className="ml-2 hidden select-none items-center gap-1.5 self-center pb-2 text-[11.5px] text-[#8a7a62] sm:inline-flex">
              {archiveLabel}
            </span>
          </div>
        </nav>
      </div>
    </header>
  );
}

interface SwitchControlProps {
  icon: React.ReactNode;
  label: string;
  shortLabel: string;
  hint: string;
  checked: boolean;
  onChange: () => void;
}

function SwitchControl({ icon, label, shortLabel, hint, checked, onChange }: SwitchControlProps) {
  return (
    <button
      type="button"
      onClick={onChange}
      role="switch"
      aria-checked={checked}
      aria-label={`${label}，${checked ? '已开启' : '已关闭'}`}
      className="group flex flex-col items-center gap-0.5 rounded-[3px] px-1 py-0.5 text-left transition-colors hover:bg-[#e0d5bf]/50 sm:flex-row sm:gap-2 sm:py-1"
      title={hint}
    >
      <span
        className={`flex items-center gap-1 whitespace-nowrap text-[11px] font-bold leading-none sm:text-[12.5px] ${
          checked ? 'text-[#8f1414]' : 'text-[#5f5445]'
        }`}
      >
        {icon}
        <span className="hidden sm:inline">{label}</span>
        <span className="sm:hidden">{shortLabel}</span>
      </span>
      <span className="skeuo-switch" data-on={checked}>
        <span className="skeuo-knob" />
      </span>
    </button>
  );
}
