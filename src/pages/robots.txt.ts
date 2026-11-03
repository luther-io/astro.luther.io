import type { APIContext } from "astro";

export function GET({ site }: APIContext): Response {
  const sitemapURL = new URL("sitemap-index.xml", site ?? new URL("https://luther.io"));

  return new Response(`User-agent: *\nAllow: /\nSitemap: ${sitemapURL.href}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
