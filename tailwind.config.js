/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        void: '#05060f',
        nebula: {
          mind: '#6fb4ff',
          body: '#34d3b4',
          spirit: '#b496ff',
          vocation: '#ffbe69',
        },
      },
      borderRadius: {
        card: '16px',
        panel: '22px',
        sheet: '28px',
      },
      boxShadow: {
        'glow-soft': '0 8px 28px rgba(2, 3, 10, 0.35)',
        'glow-deep': '0 16px 44px rgba(2, 3, 10, 0.5)',
      },
      transitionTimingFunction: {
        spring: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      fontFamily: {
        sci: ['"HarmonyOS Sans"', '"PingFang SC"', 'system-ui', 'sans-serif'],
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(16px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'pulse-ring': {
          '0%': { transform: 'scale(0.8)', opacity: '0.7' },
          '100%': { transform: 'scale(2.2)', opacity: '0' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.5s ease-out both',
        'pulse-ring': 'pulse-ring 1.6s ease-out infinite',
      },
    },
  },
  plugins: [],
};
