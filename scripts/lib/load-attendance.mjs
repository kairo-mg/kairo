// Une vérification stricte évite d’exécuter une charge sur un aperçu ou une base hébergée.
export function isLocalUrl(value) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
      url.port === "54321" &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}
export function percentile(values, percentage) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil((sorted.length * percentage) / 100) - 1)];
}
