export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace']
      },
      colors: {
        ink: '#0F172A',
        muted: '#475569',
        canvas: '#F4F6F9',
        brand: {
          DEFAULT: '#07213E',
          navy: '#07213E',
          hover: '#0D3158',
          tint: '#EBF0F6',
          gold: '#DCA83B',
          'gold-soft': '#FDF6E7'
        }
      },
      boxShadow: {
        soft: '0 8px 24px rgba(7, 33, 62, 0.06)'
      }
    }
  },
  plugins: []
};
