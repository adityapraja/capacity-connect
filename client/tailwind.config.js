/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Warm Professionalism earthy accents (Deep Moss Green & Rich Mahogany)
        primary: {
          50: '#fbf6f0',
          100: '#efe6d8',
          200: '#d8cebe',
          400: '#6e7a67',
          600: '#2e3a2f',
          700: '#2e3a2f',
          800: '#232d24',
          900: '#5c3822',
        },
        // Warm paper-toned surfaces
        surface: {
          DEFAULT: '#fcf8f1',
          subtle: '#f5efe6',
          muted: '#efe6d8',
          border: '#d7cbbb',
        },
        ink: {
          DEFAULT: '#1f1b16',
          muted: '#61564a',
          subtle: '#7e7365',
        },
        // Semantic status only
        success: {
          50: '#eef5ef',
          100: '#d4e4d6',
          600: '#2e5c3e',
          700: '#244a32',
        },
        warning: {
          50: '#fbf4e6',
          100: '#f3e3c3',
          600: '#9a5b13',
          700: '#7c480d',
        },
        danger: {
          50: '#faece9',
          100: '#f3d2cb',
          600: '#9e3324',
          700: '#82271b',
          800: '#681d13',
        },
      },
      fontFamily: {
        sans: [
          'var(--font-inter)',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'sans-serif',
        ],
        mono: ['var(--font-jetbrains-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        card: 'inset 0 1px 0 rgba(255, 255, 255, 0.75), 0 1px 2px rgba(31, 27, 22, 0.04)',
        modal: 'inset 0 1px 0 rgba(255, 255, 255, 0.75), 0 16px 32px -12px rgba(31, 27, 22, 0.14)',
      },
      borderRadius: {
        card: '1.75rem',
        control: '0.75rem',
      },
    },
  },
  plugins: [],
};
