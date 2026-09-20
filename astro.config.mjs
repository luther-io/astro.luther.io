import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import robotsTxt from "astro-robots-txt";
import tailwindcss from "@tailwindcss/vite";

import mdx from "@astrojs/mdx";
import dotenv from "dotenv";
dotenv.config();

// https://astro.build/config
export default defineConfig({
  site: process.env.SITE_URL || "https://luther.io",
  compressHTML: true, // keep v6 whitespace behavior (v7 default is 'jsx')
  vite: {
    plugins: [tailwindcss()],
    build: {
      rolldownOptions: {
        // Astro marks MDX propagated-asset modules with a "use astro:head-inject" directive
        // that it reads itself; Rolldown's warning about it is noise.
        onLog(level, log, defaultHandler) {
          if (log.code === "MODULE_LEVEL_DIRECTIVE" && log.message.includes("astro:head-inject")) {
            return;
          }
          defaultHandler(level, log);
        },
      },
    },
  },
  integrations: [
    sitemap({
      filter: (page) => !page.includes("/astrowp/"),
    }),
    robotsTxt(),
    mdx(),
  ],
  markdown: {
    shikiConfig: {
      wrap: true,
    },
  },
  output: "static",
});
