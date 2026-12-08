import type { NextRequest } from "next/server";
import { exporter } from "../../../../../lib/exports/route";

// V07-09 · L'export Excel des présences d'une période (le pasteur et le super admin ; journalisé par la base)
export async function POST(request: NextRequest) {
  return exporter(request, "presences");
}
