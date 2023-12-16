import { defineConfig } from 'astro/config';
import sitemap from "@astrojs/sitemap";
import robotsTxt from "astro-robots-txt";
import cloudflare from "@astrojs/cloudflare";

import tailwind from "@astrojs/tailwind";

// https://astro.build/config
export default defineConfig({
  site: 'https://luther.io',
  integrations: [sitemap(), robotsTxt(), tailwind()],
  markdown: {
    shikiConfig: {
      wrap: true
    }
  },
  output: "hybrid",
  adapter: cloudflare()
});