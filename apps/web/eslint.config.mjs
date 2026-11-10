// @ts-check
import nextVitals from "eslint-config-next/core-web-vitals";
import rootConfig from "../../eslint.config.mjs";

// ESLint ne cherche qu'une seule config : on part de celle de Next, puis on ajoute celle de la racine.
// L'ordre compte : la nôtre passe en dernier pour garder le parser TypeScript.
const config = [
  ...nextVitals,
  ...rootConfig,
  { ignores: [".next/**", "next-env.d.ts"] },
  // Règle 14 : aucun texte en dur dans les composants, tout passe par next-intl (fr.json).
  // ignoreProps : sans cela, la règle signalerait aussi className. Les textes dans les ATTRIBUTS (aria-label, alt, title,
  // placeholder) ne sont donc PAS couverts ici : le script de contrôle de V01-13 s'en charge.
  {
    files: ["**/*.tsx"],
    rules: { "react/jsx-no-literals": ["error", { noStrings: true, ignoreProps: true }] },
  },
];

export default config;
