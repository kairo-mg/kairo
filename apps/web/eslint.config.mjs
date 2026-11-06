// @ts-check
import nextVitals from "eslint-config-next/core-web-vitals";
import rootConfig from "../../eslint.config.mjs";

// ESLint ne cherche qu'une seule config : on part de celle de Next, puis on ajoute celle de la racine.
// L'ordre compte : la nôtre passe en dernier pour garder le parser TypeScript.
const config = [...nextVitals, ...rootConfig, { ignores: [".next/**", "next-env.d.ts"] }];

export default config;
