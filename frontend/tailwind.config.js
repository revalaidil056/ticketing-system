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
        canvas: '#F8FAFC',
        brand: {
          DEFAULT: '#07213E',
          navy: '#07213E',
          hover: '#0D3159',
          tint: '#EBF0F6',
          gold: '#DCA83B',
          'gold-soft': '#FDF6E7'
        }
      },
      boxShadow: {
        soft: '0 1px 3px rgba(7, 33, 62, 0.05), 0 4px 12px rgba(7, 33, 62, 0.04)'
      }
    }
  },
  plugins: []
};
