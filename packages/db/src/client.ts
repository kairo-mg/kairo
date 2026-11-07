import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

// Client Supabase typé avec les types générés de la base (pnpm db:types).
// Il n'a AUCUNE session : on ne garde ni jeton ni cookie. Pour une lecture publique ou un appel de fonction,
// c'est ce qu'il faut. Les sessions des personnes connectées arrivent avec V02-01 (@supabase/ssr).
// On n'appelle pas cette fonction directement : l'adresse d'une base ne se trouve que par getCell (règle 9).
export function createDbClient(url: string, key: string) {
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export type DbClient = ReturnType<typeof createDbClient>;
