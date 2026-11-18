import { createConnection, createServer, type Server } from "node:net";

// Relais des tests de parcours (globalSetup de playwright.config.ts).
//
// Le problème : les tests tournent dans le conteneur Playwright, l'application et Supabase sur la machine. Or les
// navigateurs envoient EUX-MÊMES « localhost », « 127.0.0.1 » et « *.localhost » vers leur propre machine (le
// conteneur), sans lire le fichier hosts. Chromium a une option pour l'éviter, WebKit non.
//
// La solution : dans le conteneur, on écoute sur les ports de l'application (3000) et de Supabase (54321), et on
// renvoie chaque connexion telle quelle vers la machine (KAIRO_PASSERELLE, posée par scripts/run-in-playwright.mjs).
// C'est un simple tuyau : l'en-tête Host reste « vdh.localhost:3000 », donc la communauté est toujours reconnue.
// Hors du conteneur (KAIRO_PASSERELLE absente), rien n'est fait.
// 3000 = application, 54321 = Supabase (API, stockage), 54324 = Mailpit (courriels de test, V02-07)
const PORTS = [3000, 54321, 54324] as const;

function ecouter(serveur: Server, port: number, adresse: string): Promise<boolean> {
  return new Promise((resolve) => {
    serveur.once("error", () => resolve(false)); // ::1 absent du conteneur, par exemple
    serveur.listen(port, adresse, () => resolve(true));
  });
}

export default async function relais(): Promise<() => Promise<void>> {
  const passerelle = process.env.KAIRO_PASSERELLE;
  if (!passerelle) return async () => {};

  const serveurs: Server[] = [];
  for (const port of PORTS) {
    for (const adresse of ["127.0.0.1", "::1"]) {
      const serveur = createServer((entree) => {
        const sortie = createConnection({ host: passerelle, port });
        entree.pipe(sortie).pipe(entree);
        entree.on("error", () => sortie.destroy());
        sortie.on("error", () => entree.destroy());
      });
      if (await ecouter(serveur, port, adresse)) serveurs.push(serveur);
    }
  }
  if (serveurs.length === 0)
    throw new Error("Relais : aucun port n'a pu être ouvert dans le conteneur");

  return async () => {
    await Promise.all(serveurs.map((s) => new Promise((resolve) => s.close(resolve))));
  };
}
