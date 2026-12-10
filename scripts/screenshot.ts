// Screenshots built pages with Playwright, for eyeballing a slice against the
// MagicPath handoff and for the overflow checks.
//
//   node scripts/screenshot.ts                        # home at 1440 and 390
//   node scripts/screenshot.ts /articles/ /photos/    # chosen paths
//   node scripts/screenshot.ts --width 1440,390,320 /photos/
//
// It serves ./dist through `astro preview` unless --base points at a server
// that is already running. Images land in ./screenshots (gitignored).
import { spawn, spawnSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
};
const widths = (flag("--width") ?? "1440,390").split(",").map(Number);
const outDir = flag("--out") ?? "screenshots";
const base = flag("--base") ?? "http://localhost:4321";
const paths = args.filter(
  (arg, index) => !arg.startsWith("--") && !args[index - 1]?.startsWith("--"),
);
const pages = paths.length ? paths : ["/"];

const slug = (path: string): string =>
  path.replace(/^\/|\/$/g, "").replace(/[^a-z0-9]+/gi, "-") || "home";

async function reachable(url: string): Promise<boolean> {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
}

let startedServer = false;
const ownServer = !(await reachable(base));
if (ownServer) {
  // `astro preview` daemonizes itself, so it is stopped with `preview stop` below.
  spawn("pnpm", ["exec", "astro", "preview", "--port", String(new URL(base).port)], {
    stdio: "ignore",
  });
  startedServer = true;
  const deadline = Date.now() + 30_000;
  while (!(await reachable(base))) {
    if (Date.now() > deadline) throw new Error(`astro preview did not start at ${base}`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

try {
  await mkdir(outDir, { recursive: true });
  const browser = await chromium.launch();
  for (const width of widths) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    for (const path of pages) {
      await page.goto(new URL(path, base).href, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      const file = join(outDir, `${slug(path)}-${width}.png`);
      await page.screenshot({ path: file, fullPage: true });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      console.log(`${file}${overflow > 0 ? `  OVERFLOW ${overflow}px` : ""}`);
    }
    await page.close();
  }
  await browser.close();
} finally {
  if (startedServer) spawnSync("pnpm", ["exec", "astro", "preview", "stop"], { stdio: "ignore" });
}
