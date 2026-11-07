import type { ReactNode } from "react";
import { montserrat } from "./fonts";
import "./globals.css";

// Le thème de la communauté et les textes arrivent avec V01-10 et V01-11
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className={montserrat.variable}>
      <body>{children}</body>
    </html>
  );
}
