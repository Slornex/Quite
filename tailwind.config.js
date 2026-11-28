/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        chatBg: '#212121',
        sidebarBg: '#171717',
        chatInput: '#2f2f2f',
        chatHover: '#2a2a2a',
        borderDark: '#303030'
      }
    },
  },
  plugins: [],
}
