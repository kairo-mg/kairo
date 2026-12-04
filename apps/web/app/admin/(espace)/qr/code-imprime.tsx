import { originFromHost } from "@kairo/core";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { FormulaireAdmin } from "../formulaire-admin";
import { regenererCodeImprime } from "./code-imprime-actions";

// Décision 36 · « Code à imprimer » : un QR FIXE pour l'affiche, le bulletin ou le site. Il ouvre la page publique de
// l'église et une DEMANDE d'inscription (validée par l'accueil), jamais un compte ni une présence. L'accueil le voit ; le
// pasteur et le super admin le créent ou le régénèrent (la base le vérifie aussi).
export async function CodeImprime({
  churchId,
  church,
  peutRegenerer,
}: {
  churchId: string;
  church: string;
  peutRegenerer: boolean;
}) {
  const [t, tf, supabase, entetes] = await Promise.all([
    getTranslations("admin.qr.imprime"),
    getTranslations("admin.formulaires"),
    getServerSupabase(),
    headers(),
  ]);
  const { data: actif } = supabase
    ? await supabase
        .from("church_public_codes")
        .select("code")
        .eq("church_id", churchId)
        .is("revoked_at", null)
        .maybeSingle()
    : { data: null };
  const origine = originFromHost(entetes.get("host"));
  const adresse = actif && origine ? `${origine}/q/${actif.code}` : null;
  const image = adresse
    ? `data:image/svg+xml;base64,${Buffer.from(
        await QRCode.toString(adresse, { type: "svg", margin: 2, errorCorrectionLevel: "M" }),
      ).toString("base64")}`
    : null;
  const messages = {
    succes: t("succes"),
    formulaire: tf("erreurFormulaire"),
    refus: tf("erreurRefus"),
    deja: tf("erreurTechnique"),
    lie: tf("erreurTechnique"),
    technique: tf("erreurTechnique"),
    enCours: tf("enCours"),
  };

  return (
    <section
      aria-labelledby="code-imprime"
      className="flex min-w-0 flex-col gap-3 rounded-card border border-card-line bg-card p-5"
    >
      <h2 id="code-imprime" className="text-title font-bold text-foreground">
        {t("titre")}
      </h2>
      <p className="text-copy text-muted-foreground">{t("texte")}</p>
      {image && adresse ? (
        <div className="flex flex-col items-center gap-3">
          {/* Une image SVG en ligne (data:), dessinée par le serveur */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={image}
            alt={t("image", { eglise: church })}
            width={224}
            height={224}
            className="size-56 rounded-card bg-white"
          />
          <p className="max-w-full text-center text-small break-all text-muted-foreground">
            {adresse}
          </p>
          <a
            href={image}
            download={t("fichier")}
            className="inline-flex h-button items-center justify-center rounded-button border border-border bg-card px-4 text-copy font-semibold text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {t("telecharger")}
          </a>
        </div>
      ) : (
        <p className="text-item text-muted-foreground">{t("aucun")}</p>
      )}
      {peutRegenerer ? (
        <>
          {image && <p className="text-small text-muted-foreground">{t("avertissement")}</p>}
          <FormulaireAdmin
            action={regenererCodeImprime}
            bouton={image ? t("regenerer") : t("creer")}
            messages={messages}
            variant={image ? "outline" : "default"}
          />
        </>
      ) : (
        <p className="text-small text-muted-foreground">{t("reserve")}</p>
      )}
    </section>
  );
}
