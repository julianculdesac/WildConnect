export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        maroon: '#7A1C2A',
        wildcat: {
          maroon: '#7A1C2A',
          maroonHover: '#631521',
          maroonTint: '#F4E6E8',
          gold: '#D99B26',
          goldTint: '#F6EEDB',
          canvas: '#E2E5EB',
          surface: '#F3F5F8',
          recessed: '#E8ECF1',
          border: '#CBD2DC',
          borderStrong: '#BDC5D1',
          ink: '#1E2430',
          muted: '#4E5969',
        },
      },
    },
  },
  plugins: [],
};
