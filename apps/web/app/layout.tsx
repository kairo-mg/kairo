import type { ReactNode } from "react";
import "./globals.css";

// Le thème de la communauté et les textes arrivent avec V01-10 et V01-11
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
