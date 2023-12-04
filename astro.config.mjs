import { defineConfig } from 'astro/config';
import sitemap from "@astrojs/sitemap";
import robotsTxt from "astro-robots-txt";

import cloudflare from "@astrojs/cloudflare";

// https://astro.build/config
export default defineConfig({
  site: 'https://luther.io',
  integrations: [sitemap(), robotsTxt()],
  markdown: {
    shikiConfig: {
      wrap: true
    }
  },
  output: "hybrid",
  adapter: cloudflare()
});