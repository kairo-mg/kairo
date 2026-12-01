import { Icon } from "@kairo/ui/components/icon";
import { getTranslations } from "next-intl/server";
import { FormulaireAdmin } from "../formulaire-admin";
import { corrigerAnnonce, retirerAnnonce } from "./correction-actions";

// Lot H2 · Sous une annonce envoyée : « Corriger » (titre et texte) et « Retirer » (avec confirmation). Deux panneaux
// repliés, comme « Renommer » et « Archiver » des groupes. La base décide (edit_sent_message, withdraw_message).
const CHAMP =
  "w-full min-w-0 rounded-field border border-input bg-background px-3 text-item font-normal text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring";

export async function CorrectionAnnonce({
  messageId,
  titre,
  texte,
}: {
  messageId: string;
  titre: string;
  texte: string;
}) {
  const [t, tf] = await Promise.all([
    getTranslations("admin.messages.correction"),
    getTranslations("admin.formulaires"),
  ]);
  const messages = (succes: string) => ({
    succes,
    formulaire: t("erreurFormulaire"),
    refus: t("erreurRefus"),
    deja: tf("erreurTechnique"),
    lie: tf("erreurTechnique"),
    technique: tf("erreurTechnique"),
    enCours: tf("enCours"),
  });
  return (
    <div className="flex flex-wrap gap-2">
      <details className="w-full">
        <summary
          aria-label={t("corrigerNom", { titre })}
          className="flex h-button w-fit cursor-pointer list-none items-center gap-1.5 rounded-button border border-border bg-background px-3 text-small font-medium text-foreground hover:bg-muted"
        >
          <Icon name="edit" className="size-4" />
          {t("corriger")}
        </summary>
        <div className="mt-2">
          <FormulaireAdmin
            action={corrigerAnnonce}
            bouton={t("enregistrer")}
            reinitialiser={false}
            messages={messages(t("corrigeeFait"))}
          >
            <input type="hidden" name="messageId" value={messageId} />
            <label className="flex flex-col gap-1.5 text-small font-semibold text-foreground">
              {t("titre")}
              <input
                name="titre"
                required
                maxLength={120}
                defaultValue={titre}
                className={`${CHAMP} h-button`}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-small font-semibold text-foreground">
              {t("texte")}
              <textarea
                name="texte"
                required
                maxLength={5000}
                rows={6}
                defaultValue={texte}
                className={`${CHAMP} py-2`}
              />
            </label>
            <p className="text-small text-muted-foreground">{t("aideCorriger")}</p>
          </FormulaireAdmin>
        </div>
      </details>
      <details className="w-full">
        <summary
          aria-label={t("retirerNom", { titre })}
          className="flex h-button w-fit cursor-pointer list-none items-center gap-1.5 rounded-button border border-destructive/40 bg-background px-3 text-small font-medium text-destructive hover:bg-destructive/10"
        >
          <Icon name="archive" className="size-4" />
          {t("retirer")}
        </summary>
        <div className="mt-2 flex flex-col gap-2">
          <p className="text-small text-muted-foreground">{t("aideRetirer")}</p>
          <FormulaireAdmin
            action={retirerAnnonce}
            bouton={t("retirerBouton")}
            variant="destructive"
            reinitialiser={false}
            messages={messages(t("retiree"))}
          >
            <input type="hidden" name="messageId" value={messageId} />
            <label className="flex items-start gap-3 text-small text-foreground">
              <input
                type="checkbox"
                name="confirmation"
                value="oui"
                required
                className="mt-0.5 size-5 shrink-0 accent-primary"
              />
              {t("confirmer")}
            </label>
          </FormulaireAdmin>
        </div>
      </details>
    </div>
  );
}
