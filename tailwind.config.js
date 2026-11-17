/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Nunito Sans', 'system-ui', 'sans-serif'],
        heading: ['Poppins', 'system-ui', 'sans-serif']
      },
      colors: {
        ink: '#15323a',
        navy: '#142d4e',
        cream: '#f6fafb',
        leaf: '#0f766e',
        science: '#0d9488',
        sky: '#38bdf8',
        purple: '#8b5cf6',
        sun: '#fbbf24'
      },
      boxShadow: {
        card: '0 18px 45px -24px rgba(15, 118, 110, .35)',
        student: '0 12px 34px -22px rgba(20, 45, 78, .28)',
        'student-hover': '0 20px 45px -24px rgba(13, 148, 136, .32)'
      }
    }
  },
  plugins: []
}
