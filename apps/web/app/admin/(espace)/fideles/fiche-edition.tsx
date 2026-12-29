import { personneFoyerSchema, type PersonneFoyer } from "@kairo/core";
import { Icon } from "@kairo/ui/components/icon";
import { getTranslations } from "next-intl/server";
import { cache } from "react";
import { journaliserErreur } from "../../../../lib/journal";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { FormulaireAdmin } from "../formulaire-admin";
import {
  ajouterEnfantAuFoyer,
  creerFoyer,
  dissoudreFoyer,
  modifierFicheAdmin,
  retirerDuDepartement,
  retirerDuFoyer,
} from "./fiche-edition-actions";

// Lot H1 · Corriger la fiche d'un fidèle et gérer son foyer (accueil, pasteur, super admin ; la base décide de tout,
// admin_person_household et ses fonctions). Lu une fois par requête (cache) pour les deux blocs de la page.
// Chaque formulaire du foyer porte une clé : après « Créer son foyer », React ne doit pas réutiliser ce formulaire (et
// son message « fait ») pour « Ajouter au foyer », qui prend sa place.
const lire = cache(async (eglise: string, membershipId: string): Promise<PersonneFoyer | null> => {
  const supabase = await getServerSupabase();
  if (supabase === null) return null;
  const { data, error } = await supabase.rpc("admin_person_household", {
    p_church: eglise,
    p_membership: membershipId,
  });
  if (error !== null) {
    journaliserErreur("fideles.edition_illisible", error, "admin_person_household");
    return null;
  }
  const lu = personneFoyerSchema.safeParse(data);
  if (!lu.success) {
    journaliserErreur("fideles.edition_illisible", { code: "forme" }, "admin_person_household");
    return null;
  }
  return lu.data;
});

const CHAMP =
  "h-button w-full min-w-0 rounded-field border border-input bg-background px-3 text-item font-normal text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:bg-muted disabled:text-muted-foreground";
const ETIQUETTE = "flex flex-col gap-1.5 text-small font-semibold text-foreground";

async function messagesCommuns() {
  const tf = await getTranslations("admin.formulaires");
  return {
    refus: tf("erreurRefus"),
    technique: tf("erreurTechnique"),
    enCours: tf("enCours"),
  };
}

// « Modifier la fiche » : un panneau qui s'ouvre sous le nom (comme « Archiver ou supprimer »)
export async function ModifierFiche({
  eglise,
  membershipId,
  nom,
}: {
  eglise: string;
  membershipId: string;
  nom: string;
}) {
  const [donnees, t, communs] = await Promise.all([
    lire(eglise, membershipId),
    getTranslations("admin.fideles.edition"),
    messagesCommuns(),
  ]);
  if (donnees === null || !donnees.can_edit) return null;
  const { person: p, can_edit_private: prive } = donnees;
  return (
    <details className="open:order-last open:w-full">
      <summary
        data-touche="contour"
        className="flex min-h-button w-fit cursor-pointer list-none items-center gap-2 rounded-button border border-border bg-card px-4 text-small font-semibold text-primary"
      >
        <Icon name="edit" className="size-4" />
        {t("ouvrir")}
      </summary>
      <section
        aria-labelledby="fiche-edition"
        className="mt-3 flex flex-col gap-4 rounded-card border border-card-line bg-card p-5"
      >
        <h2 id="fiche-edition" className="text-title font-semibold text-foreground">
          {t("titre", { nom })}
        </h2>
        <FormulaireAdmin
          action={modifierFicheAdmin}
          bouton={t("enregistrer")}
          reinitialiser={false}
          messages={{
            ...communs,
            succes: t("succes"),
            formulaire: t("erreurFormulaire"),
            deja: t("deja"),
            lie: t("lie"),
          }}
        >
          <input type="hidden" name="membershipId" value={membershipId} />
          {prive && <input type="hidden" name="prive" value="oui" />}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={ETIQUETTE}>
              {t("prenom")}
              <input
                name="firstName"
                required
                maxLength={100}
                autoComplete="off"
                defaultValue={p.first_name}
                className={CHAMP}
              />
            </label>
            <label className={ETIQUETTE}>
              {t("nom")}
              <input
                name="lastName"
                required
                maxLength={100}
                autoComplete="off"
                defaultValue={p.last_name}
                className={CHAMP}
              />
            </label>
            <label className={ETIQUETTE}>
              {t("telephone")}
              <input
                name="phone"
                type="tel"
                inputMode="tel"
                maxLength={20}
                autoComplete="off"
                defaultValue={p.phone ?? ""}
                className={CHAMP}
              />
            </label>
            <div className="flex flex-col gap-1.5">
              <label className={ETIQUETTE}>
                {t("courriel")}
                {/* Le courriel d'un compte s'affiche sans se modifier ; il est renvoyé tel quel (la base le revérifie) */}
                <input
                  name="email"
                  type="email"
                  inputMode="email"
                  maxLength={254}
                  autoComplete="off"
                  defaultValue={p.email ?? ""}
                  readOnly={p.has_account}
                  aria-describedby={p.has_account ? "fiche-edition-compte" : undefined}
                  className={CHAMP}
                />
              </label>
              {p.has_account && (
                <span
                  id="fiche-edition-compte"
                  className="text-meta font-normal text-muted-foreground"
                >
                  {t("courrielCompte")}
                </span>
              )}
            </div>
            {prive && (
              <>
                <label className={ETIQUETTE}>
                  {t("sexe")}
                  <select
                    id="fiche-edition-sexe"
                    name="sex"
                    defaultValue={p.sex ?? ""}
                    className={CHAMP}
                  >
                    <option value="">{t("sexeNon")}</option>
                    <SexeOptions />
                  </select>
                </label>
                <label className={ETIQUETTE}>
                  {t("naissance")}
                  <input
                    name="birthDate"
                    type="date"
                    defaultValue={p.birth_date ?? ""}
                    className={CHAMP}
                  />
                </label>
              </>
            )}
          </div>
          <p className="text-small text-muted-foreground">{t("aide")}</p>
        </FormulaireAdmin>
      </section>
    </details>
  );
}

async function SexeOptions() {
  const t = await getTranslations("admin.fideles.sexes");
  return (
    <>
      <option value="female">{t("female")}</option>
      <option value="male">{t("male")}</option>
    </>
  );
}

// La gestion du foyer, sous la liste de ses membres (carte « Foyer » de la fiche)
export async function GererFoyer({
  eglise,
  membershipId,
  personId,
  nom,
}: {
  eglise: string;
  membershipId: string;
  personId: string;
  nom: string;
}) {
  const [donnees, t, tf, communs] = await Promise.all([
    lire(eglise, membershipId),
    getTranslations("admin.fideles.foyerGestion"),
    getTranslations("admin.formulaires"),
    messagesCommuns(),
  ]);
  if (donnees === null || !donnees.can_edit) return null;
  const sonFoyer = donnees.households.find((h) => h.responsible_person_id === personId);

  if (sonFoyer === undefined) {
    // Un enfant d'un foyer n'en crée pas un (la base refuse aussi un mineur) : rien à proposer
    const estEnfant = donnees.households.some((h) =>
      h.members.some((m) => m.person_id === personId && m.relation === "child"),
    );
    if (estEnfant) return null;
    return (
      <div className="flex flex-col gap-2 border-t border-border pt-3">
        <p className="text-small text-muted-foreground">{t("creerAide", { nom })}</p>
        <FormulaireAdmin
          key="creer"
          action={creerFoyer}
          bouton={t("creer")}
          variant="outline"
          reinitialiser={false}
          messages={{
            ...communs,
            succes: t("cree"),
            formulaire: t("majeur"),
            deja: t("dejaResponsable"),
            lie: communs.technique,
          }}
        >
          <input type="hidden" name="membershipId" value={membershipId} />
        </FormulaireAdmin>
      </div>
    );
  }

  const enfants = sonFoyer.members.filter((m) => m.relation === "child");
  // Replié par défaut : la carte « Foyer » garde sa hauteur dans la grille de la fiche
  return (
    <details className="group border-t border-border pt-1">
      <summary className="flex min-h-button cursor-pointer items-center gap-2 text-small font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
        <Icon name="users" className="size-4" />
        {t("gerer")}
      </summary>
      <div className="flex min-w-0 flex-col gap-4 pt-3">
        {enfants.length > 0 && (
          <FormulaireAdmin
            key="retirer"
            action={retirerDuFoyer}
            bouton={t("retirer")}
            confirmation={{ bouton: tf("confirmerRetrait"), annuler: tf("annuler") }}
            variant="outline"
            enLigne
            messages={{
              ...communs,
              succes: t("retire"),
              formulaire: communs.technique,
              deja: communs.technique,
              lie: t("responsableReste"),
            }}
          >
            <input type="hidden" name="membershipId" value={membershipId} />
            <label className={`${ETIQUETTE} min-w-0 flex-1`}>
              {t("retirerTitre")}
              <select id="foyer-retrait" name="ligne" required defaultValue="" className={CHAMP}>
                <option value="" disabled>
                  {t("choisirEnfant")}
                </option>
                {enfants.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.first_name} {m.last_name}
                  </option>
                ))}
              </select>
            </label>
          </FormulaireAdmin>
        )}

        <FormulaireAdmin
          key="ajouter"
          action={ajouterEnfantAuFoyer}
          bouton={t("ajouterBouton")}
          messages={{
            ...communs,
            succes: t("ajoute"),
            formulaire: t("erreurAjout"),
            deja: t("dejaDansFoyer"),
            lie: communs.technique,
          }}
        >
          <input type="hidden" name="membershipId" value={membershipId} />
          <h3 className="text-item font-bold text-foreground">{t("ajouter")}</h3>
          {donnees.candidates.length === 0 ? (
            <p className="text-small text-muted-foreground">{t("aucunCandidat")}</p>
          ) : (
            <label className={ETIQUETTE}>
              {t("enfant")}
              <select id="foyer-enfant" name="enfant" required defaultValue="" className={CHAMP}>
                <option value="" disabled>
                  {t("choisir")}
                </option>
                {donnees.candidates.map((c) => (
                  <option key={c.membership_id} value={c.membership_id}>
                    {c.last_name} {c.first_name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="flex items-start gap-3 text-small text-foreground">
            <input
              type="checkbox"
              name="accord"
              value="oui"
              required
              className="mt-0.5 size-5 shrink-0 accent-primary"
            />
            {t("accord")}
          </label>
        </FormulaireAdmin>

        <details className="rounded-card border border-border">
          <summary className="flex min-h-button cursor-pointer items-center gap-2 px-4 text-small font-semibold text-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            <Icon name="archive" className="size-4" />
            {t("dissoudre")}
          </summary>
          <div className="flex flex-col gap-3 border-t border-border p-4">
            <p className="text-small text-muted-foreground">{t("dissoudreAide")}</p>
            <FormulaireAdmin
              key="dissoudre"
              action={dissoudreFoyer}
              bouton={t("dissoudre")}
              variant="destructive"
              reinitialiser={false}
              messages={{
                ...communs,
                succes: t("dissous"),
                formulaire: communs.technique,
                deja: communs.technique,
                lie: communs.technique,
              }}
            >
              <input type="hidden" name="membershipId" value={membershipId} />
              <label className="flex items-start gap-3 text-small text-foreground">
                <input
                  type="checkbox"
                  name="confirmation"
                  value="oui"
                  required
                  className="mt-0.5 size-5 shrink-0 accent-primary"
                />
                {t("dissoudreConfirmer")}
              </label>
            </FormulaireAdmin>
          </div>
        </details>
      </div>
    </details>
  );
}

// Lot H2 · Retirer la personne d'un de ses départements (replié ; rien si elle n'en a aucun)
export async function RetirerDuDepartement({
  membershipId,
  departements,
}: {
  membershipId: string;
  departements: { id: string; name: string }[];
}) {
  if (departements.length === 0) return null;
  const [t, communs] = await Promise.all([
    getTranslations("admin.fideles.departementRetrait"),
    messagesCommuns(),
  ]);
  return (
    <details className="border-t border-border pt-1">
      <summary className="flex min-h-button cursor-pointer items-center gap-2 text-small font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
        <Icon name="users" className="size-4" />
        {t("ouvrir")}
      </summary>
      <div className="flex min-w-0 flex-col gap-2 pt-3">
        <p className="text-small text-muted-foreground">{t("aide")}</p>
        <FormulaireAdmin
          action={retirerDuDepartement}
          bouton={t("bouton")}
          variant="outline"
          messages={{
            ...communs,
            succes: t("fait"),
            formulaire: communs.technique,
            deja: communs.technique,
            lie: communs.technique,
          }}
        >
          <input type="hidden" name="membershipId" value={membershipId} />
          <label className={ETIQUETTE}>
            {t("departement")}
            <select
              id="departement-retrait"
              name="departement"
              required
              defaultValue=""
              className={CHAMP}
            >
              <option value="" disabled>
                {t("choisir")}
              </option>
              {departements.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
        </FormulaireAdmin>
      </div>
    </details>
  );
}
