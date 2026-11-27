/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        desk: '#F4EFE6',
        paper: '#FCF9F2',
        folder: '#E8DFCE',
        ink: {
          line: '#D6CBB8',
          DEFAULT: '#1C1917',
          soft: '#57534E',
        },
        cinnabar: {
          DEFAULT: '#C81E1E',
          soft: '#FEE2E2',
          deep: '#9B1C1C',
        },
        pine: '#15803D',
        amber: {
          mark: '#B45309',
          highlight: '#FEF08A',
        },
      },
      fontFamily: {
        song: ['"Songti SC"', 'STSong', '"Noto Serif SC"', 'SimSun', 'Georgia', 'serif'],
        sans: ['"PingFang SC"', '"Hiragino Sans GB"', '"Microsoft YaHei"', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      boxShadow: {
        desk: '0 2px 3px rgba(28,25,23,0.06), 0 18px 40px -18px rgba(28,25,23,0.28)',
      },
    },
  },
  plugins: [],
};
