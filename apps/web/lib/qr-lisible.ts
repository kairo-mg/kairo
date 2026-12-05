import QRCode, { type QRCodeMaskPattern } from "qrcode";
import { BinaryBitmap, HybridBinarizer, QRCodeReader, RGBLuminanceSource } from "@zxing/library";

// Le lecteur de l'application (zxing, @zxing/browser) ne trouve pas certains QR pourtant valides : selon le motif, sa
// DÉTECTION échoue à chaque image, de près comme de loin, alors que le décodage seul les lit tous (environ 1 QR sur 15
// en image nette ; encore 1 sur 130 avec une caméra qui bouge, mesuré sur des jetons aléatoires). Le jeton ne change pas : on
// choisit un autre des 8 masques du QR (le dessin change, pas le contenu), et on vérifie avec le même lecteur.
// Vu au deuxième scan de pointage.spec.ts (CI de #156) ; mesuré : chaque jeton difficile a au moins 5 masques lisibles.
const MASQUES: QRCodeMaskPattern[] = [0, 1, 2, 3, 4, 5, 6, 7];
// Plusieurs tailles de module : la carte est tenue plus ou moins près de la caméra
const ECHELLES = [6, 8, 10];
const CORRECTION = "M";

export function lisibleParLeScanner(texte: string, qr: QRCode.QRCode, marge: number): boolean {
  const n = qr.modules.size;
  const cote = n + 2 * marge;
  return ECHELLES.every((echelle) => {
    const largeur = cote * echelle;
    const pixels = new Uint8ClampedArray(largeur * largeur).fill(255);
    for (let ligne = 0; ligne < n; ligne++)
      for (let colonne = 0; colonne < n; colonne++) {
        if (!qr.modules.data[ligne * n + colonne]) continue;
        for (let i = 0; i < echelle; i++) {
          const debut = ((ligne + marge) * echelle + i) * largeur + (colonne + marge) * echelle;
          pixels.fill(0, debut, debut + echelle);
        }
      }
    try {
      const image = new BinaryBitmap(
        new HybridBinarizer(new RGBLuminanceSource(pixels, largeur, largeur)),
      );
      return new QRCodeReader().decode(image).getText() === texte;
    } catch {
      return false;
    }
  });
}

// Le QR choisi : masque par défaut s'il est lisible, sinon le premier masque lisible (sans masque lisible, jamais vu :
// le masque par défaut).
export function qrLisible(texte: string, marge: number): QRCode.QRCode {
  const options = { errorCorrectionLevel: CORRECTION } as const;
  const auto = QRCode.create(texte, options);
  if (lisibleParLeScanner(texte, auto, marge)) return auto;
  for (const masque of MASQUES) {
    if (masque === auto.maskPattern) continue;
    const autre = QRCode.create(texte, { ...options, maskPattern: masque });
    if (lisibleParLeScanner(texte, autre, marge)) return autre;
  }
  return auto;
}

// Le SVG d'un QR que le lecteur de l'application sait lire
export async function svgQrLisible(texte: string, marge: number): Promise<string> {
  const qr = qrLisible(texte, marge);
  return QRCode.toString(texte, {
    type: "svg",
    margin: marge,
    errorCorrectionLevel: CORRECTION,
    ...(qr.maskPattern === undefined ? {} : { maskPattern: qr.maskPattern }),
  });
}
