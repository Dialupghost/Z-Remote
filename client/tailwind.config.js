/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        xbox: '#107C10',
        'xbox-light': '#16a616',
        'xbox-dark': '#0e5a0e',
        surface: '#121212',
        'surface-2': '#1e1e1e',
        'surface-3': '#2a2a2a',
      },
      fontFamily: {
        display: ['Outfit', 'system-ui', 'sans-serif'],
      },
      animation: {
        'pulse-soft': 'pulseSoft 2s infinite',
        'press': 'press 0.12s ease-out',
      },
      keyframes: {
        pulseSoft: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.7' },
        },
        press: {
          '0%': { transform: 'scale(1)' },
          '50%': { transform: 'scale(0.92)' },
          '100%': { transform: 'scale(1)' },
        }
      }
    }
  },
  plugins: []
}
