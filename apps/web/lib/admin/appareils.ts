// V02-16 · Reconnaître un appareil à partir de son « user agent » (la signature que le navigateur envoie), pour la liste
// « Mes appareils ». Volontairement grossier : un navigateur et un système, assez pour se dire « c'est mon téléphone ».
// L'ordre compte : Edge et Samsung Internet se disent aussi « Chrome », Chrome se dit aussi « Safari », l'iPhone se dit
// « comme Mac OS X », Android se dit « Linux ».
export type Navigateur = "edge" | "samsung" | "firefox" | "chrome" | "safari" | "autre";
export type Systeme = "iphone" | "ipad" | "android" | "windows" | "macos" | "linux" | "autre";

export function decrireAppareil(userAgent: string | null | undefined): {
  navigateur: Navigateur;
  systeme: Systeme;
} {
  const ua = userAgent ?? "";
  const navigateur: Navigateur = /Edg(A|iOS)?\//.test(ua)
    ? "edge"
    : /SamsungBrowser\//.test(ua)
      ? "samsung"
      : /(Firefox|FxiOS)\//.test(ua)
        ? "firefox"
        : /(Chrome|CriOS)\//.test(ua)
          ? "chrome"
          : /Safari\//.test(ua)
            ? "safari"
            : "autre";
  const systeme: Systeme = /iPhone/.test(ua)
    ? "iphone"
    : /iPad/.test(ua)
      ? "ipad"
      : /Android/.test(ua)
        ? "android"
        : /Windows/.test(ua)
          ? "windows"
          : /Mac OS X|Macintosh/.test(ua)
            ? "macos"
            : /Linux/.test(ua)
              ? "linux"
              : "autre";
  return { navigateur, systeme };
}
