export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans:    ['DM Sans', 'sans-serif'],
        display: ['Fraunces', 'serif'],
      },
      colors: {
        gold:  { 50:'#fdf8ec', 100:'#faefd0', 200:'#f5d98a', 300:'#f0c060', 400:'#e8b84b', 500:'#c17f24', 600:'#a06518', 700:'#7a4d10' },
        dark:  { 50:'#2a2a2a', 100:'#222', 200:'#1a1a1a', 300:'#141414', 400:'#0f0f0f', 500:'#0a0a0a' },
        zinc:  { 700:'#3f3f46', 800:'#27272a', 900:'#18181b' },
      },
    },
  },
  plugins: [],
}
