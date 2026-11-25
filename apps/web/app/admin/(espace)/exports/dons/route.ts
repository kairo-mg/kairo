import type { NextRequest } from "next/server";
import { exporter } from "../../../../../lib/exports/route";

// V07-09 · L'export Excel des dons d'une période (trésorier, pasteur, super admin : le donateur seulement si le rôle le
// permet ; journalisé par la base)
export async function POST(request: NextRequest) {
  return exporter(request, "dons");
}
