/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './client/src/**/*.{js,ts,jsx,tsx}'],
  theme: { extend: { colors: { civic: { teal: '#63e5cc', navy: '#090e1b' } } } },
  plugins: [],
};
