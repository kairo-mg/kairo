// Lit la largeur et la hauteur d'un fichier PNG sans le décoder : elles sont écrites dans l'en-tête IHDR,
// aux octets 16 à 23 (deux nombres de 4 octets, en gros-boutiste).
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function dimensionsPng(octets) {
  if (octets.length < 24 || !octets.subarray(0, 8).equals(SIGNATURE)) {
    throw new Error("Ce fichier n'est pas un PNG");
  }
  return { largeur: octets.readUInt32BE(16), hauteur: octets.readUInt32BE(20) };
}
