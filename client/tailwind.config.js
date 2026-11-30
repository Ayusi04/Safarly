/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Adventure brand palette
        pine: {
          DEFAULT: '#173B32',
          light: '#1F5244',
          dark: '#0F2820',
          50:  '#EBF4F1',
          100: '#C8E4DC',
        },
        sand: {
          DEFAULT: '#F5F1E8',
          soft:   '#FBF9F4',
          border: '#E8E0CC',
          dark:   '#D4C9B0',
        },
        orange: {
          brand:  '#D87543',
          light:  '#E8955F',
          dark:   '#B85D2A',
          soft:   '#FBF0E9',
        },
        gold: {
          brand:  '#E6B85C',
          light:  '#EEC97A',
          dark:   '#C89A3A',
          soft:   '#FDF5E4',
        },
        // Semantic states
        success: { DEFAULT: '#1F5244', soft: '#EBF4F1' },
        warning: { DEFAULT: '#B85D2A', soft: '#FBF0E9' },
        error:   { DEFAULT: '#B91C1C', soft: '#FEE2E2' },
        // Neutrals
        ink:     '#0F1C18',
        slate:   '#52606D',
        mist:    '#8896A3',
        // Legacy aliases kept so existing imports don't break
        ivory: {
          DEFAULT: '#F5F1E8',
          soft:    '#FBF9F4',
          border:  '#E8E0CC',
        },
        forest: {
          DEFAULT: '#173B32',
          light:   '#1F5244',
          dark:    '#0F2820',
        },
        charcoal:   '#0F1C18',
        slateMuted: '#52606D',
        sage:        { DEFAULT: '#1F5244', soft: '#EBF4F1' },
        amberTone:   { DEFAULT: '#B85D2A', soft: '#FBF0E9' },
        terracotta:  { DEFAULT: '#B91C1C', soft: '#FEE2E2' },
      },
      fontFamily: {
        display: ['"Playfair Display"', 'Georgia', 'serif'],
        sans:    ['Inter', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        '2xs': ['0.625rem', { lineHeight: '1rem' }],
      },
      backgroundImage: {
        'hero-pattern': "linear-gradient(135deg, #173B32 0%, #1F5244 50%, #0F2820 100%)",
        'orange-gold':  "linear-gradient(135deg, #D87543 0%, #E6B85C 100%)",
        'pine-fade':    "linear-gradient(to bottom, rgba(23,59,50,0.0) 0%, rgba(23,59,50,0.85) 100%)",
      },
      boxShadow: {
        'card':     '0 2px 12px 0 rgba(15,28,24,0.08)',
        'card-lg':  '0 8px 32px 0 rgba(15,28,24,0.12)',
        'card-xl':  '0 16px 48px 0 rgba(15,28,24,0.16)',
        'orange':   '0 4px 20px 0 rgba(216,117,67,0.35)',
        'pine':     '0 4px 20px 0 rgba(23,59,50,0.3)',
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
        '4xl': '2rem',
      },
      animation: {
        'fade-up':    'fadeUp 0.5s ease-out forwards',
        'fade-in':    'fadeIn 0.4s ease-out forwards',
        'pulse-slow': 'pulse 3s cubic-bezier(0.4,0,0.6,1) infinite',
      },
      keyframes: {
        fadeUp: {
          '0%':   { opacity: '0', transform: 'translateY(16px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        fadeIn: {
          '0%':   { opacity: '0' },
          '100%': { opacity: '1' },
        },
      },
    },
  },
  plugins: [],
};
