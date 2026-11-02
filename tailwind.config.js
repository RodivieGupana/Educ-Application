/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#15323a',
        cream: '#fbfaf3',
        leaf: '#0f766e',
        sun: '#fbbf24'
      },
      boxShadow: { card: '0 18px 45px -24px rgba(15, 118, 110, .35)' }
    }
  },
  plugins: []
}
