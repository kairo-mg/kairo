import { redirect } from "next/navigation";

// L'accueil mène à la connexion tant qu'il n'y a pas de session (V01-17). Avec V02-07, une personne connectée
// verra l'accueil de l'espace fidèle ; les autres, la connexion.
export default function HomePage() {
  redirect("/connexion");
}
