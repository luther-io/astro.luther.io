/**
 * Absolute URL for a site path — dev-server aware.
 *
 * The site config (SITE_URL) always points at https://luther.io, even under
 * `astro dev`, so anything built from `import.meta.env.SITE` resolves to the
 * production origin locally. This helper keeps dev pointing at the dev server.
 */
export function absoluteUrl(path: string): string {
  const base = import.meta.env.DEV
    ? "http://localhost:4321/"
    : (import.meta.env.SITE ?? "https://luther.io/");
  return new URL(path, base).href;
}
