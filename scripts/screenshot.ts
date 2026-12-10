// Screenshots built pages with Playwright, for eyeballing a slice against the
// MagicPath handoff and for the overflow checks.
//
//   node scripts/screenshot.ts                        # home at 1440 and 390
//   node scripts/screenshot.ts /articles/ /photos/    # chosen paths
//   node scripts/screenshot.ts --width 1440,390,320 /photos/
//
// It serves ./dist through `astro preview` unless --base points at a server
// that is already running. Images land in ./screenshots (gitignored).
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { preview } from "astro";
import { chromium } from "playwright";
import type { Browser } from "playwright";

const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
};
const widths = (flag("--width") ?? "1440,390").split(",").map(Number);
const outDir = flag("--out") ?? "screenshots";
const base = flag("--base");
const paths = args.filter(
  (arg, index) => !arg.startsWith("--") && !args[index - 1]?.startsWith("--"),
);
const pages = paths.length ? paths : ["/"];

const slug = (path: string): string =>
  path.replace(/^\/|\/$/g, "").replace(/[^a-z0-9]+/gi, "-") || "home";

let server: Awaited<ReturnType<typeof preview>> | undefined;
let browser: Browser | undefined;

try {
  // Astro returns a listening server that this script owns.
  if (!base) server = await preview({ server: { host: "127.0.0.1", port: 0 }, logLevel: "silent" });
  const origin = server ? `http://127.0.0.1:${server.port}` : base;
  await mkdir(outDir, { recursive: true });
  browser = await chromium.launch();
  for (const width of widths) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    for (const path of pages) {
      await page.goto(new URL(path, origin).href, { waitUntil: "load", timeout: 30_000 });
      await page.evaluate(() => document.fonts.ready);
      await page.locator('img[loading="lazy"]').evaluateAll((images) => {
        for (const image of images as HTMLImageElement[]) image.loading = "eager";
      });
      await page.waitForFunction(
        () => [...document.images].every((image) => image.complete),
        null,
        {
          timeout: 15_000,
        },
      );
      const file = join(outDir, `${slug(path)}-${width}.png`);
      await page.screenshot({ path: file, fullPage: true });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      console.log(`${file}${overflow > 0 ? `  OVERFLOW ${overflow}px` : ""}`);
    }
    await page.close();
  }
} finally {
  try {
    await browser?.close();
  } finally {
    await server?.stop();
  }
}
