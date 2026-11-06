// Tailwind 4 passe par PostCSS ; sa configuration se fait dans le CSS (@theme), pas dans un fichier JS
const config = {
  plugins: { "@tailwindcss/postcss": {} },
};

export default config;
