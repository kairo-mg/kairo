import { createHmac } from "node:crypto";

// Le code d'une application d'authentification (RFC 6238 : HMAC-SHA1, 30 secondes, 6 chiffres), calculé par le test
// comme le ferait le téléphone. Pour les tests de parcours seulement.
function base32(texte: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const caractere of texte.replace(/=+$/, "").toUpperCase()) {
    const valeur = alphabet.indexOf(caractere);
    if (valeur < 0) throw new Error("clé TOTP invalide");
    bits += valeur.toString(2).padStart(5, "0");
  }
  const octets = [];
  for (let i = 0; i + 8 <= bits.length; i += 8)
    octets.push(Number.parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(octets);
}

export function codeTotp(secret: string, instant = Date.now()): string {
  const compteur = Buffer.alloc(8);
  compteur.writeBigUInt64BE(BigInt(Math.floor(instant / 1000 / 30)));
  const hmac = createHmac("sha1", base32(secret)).update(compteur).digest();
  const decalage = hmac[hmac.length - 1]! & 0xf;
  const nombre = (hmac.readUInt32BE(decalage) & 0x7fffffff) % 1_000_000;
  return nombre.toString().padStart(6, "0");
}

// Un code FAUX à coup sûr : différent des codes acceptés (fenêtre courante et voisines). Un code fixe comme « 000000 »
// peut, une fois sur des centaines de milliers, être le bon.
export function codeTotpFaux(secret: string, instant = Date.now()): string {
  const valables = new Set([-1, 0, 1].map((d) => codeTotp(secret, instant + d * 30_000)));
  for (let n = 0; ; n++) {
    const code = n.toString().padStart(6, "0");
    if (!valables.has(code)) return code;
  }
}
