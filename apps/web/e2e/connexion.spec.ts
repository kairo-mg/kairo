import { expect, test } from "./fixtures";

// V01-17 · La page de connexion des fidèles, vide, aux couleurs de l'église.
// Les textes attendus viennent de fr.json : un texte changé là doit être changé ici aussi.

test.describe("connexion des fidèles", () => {
  test("l'accueil mène à la connexion", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/connexion$/);
  });

  test("Vases d'honneur : son nom, son logo et le titre, sans indexation", async ({ page }) => {
    const reponse = await page.goto("/connexion");
    expect(reponse?.status()).toBe(200);
    expect(reponse?.headers()["x-robots-tag"]).toBe("noindex, nofollow");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

    await expect(page).toHaveTitle("Se connecter · Vases d'honneur");
    await expect(page.getByRole("heading", { level: 1, name: "Se connecter" })).toBeVisible();
    await expect(
      page.getByText(
        "Utilisez le compte créé dans votre église Vases d'honneur. Nous vous envoyons un code de connexion par courriel.",
      ),
    ).toBeVisible();

    // Le logo vient du stockage de la base, et il est réellement chargé (pas une image cassée)
    const logo = page.getByRole("img", { name: "Logo de Vases d'honneur" });
    await expect(logo).toBeVisible();
    await expect
      .poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);

    await expect(page).toHaveScreenshot("connexion-vdh.png");
  });

  test("Église test : une autre communauté, une autre apparence, aucun logo", async ({ page }) => {
    await page.goto("http://eglise-test.localhost:3000/connexion");
    await expect(
      page.getByText(
        "Utilisez le compte créé dans votre église Église test. Nous vous envoyons un code de connexion par courriel.",
      ),
    ).toBeVisible();
    await expect(page.getByRole("img")).toHaveCount(0);
    await expect(page).toHaveScreenshot("connexion-eglise-test.png");
  });

  test("une adresse inconnue ne montre aucune église", async ({ page }) => {
    // Le titre confirme l'écran d'erreur ; une ressource annexe ne doit pas retarder cette vérification.
    await page.goto("http://inconnu.localhost:3000/connexion", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { level: 1, name: "Adresse inconnue" })).toBeVisible();
  });
});
