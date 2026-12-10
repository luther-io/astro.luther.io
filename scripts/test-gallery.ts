// Exercises the photo gallery against a built site: `pnpm run build` first.
//
//   node --test scripts/test-gallery.ts
//
// It serves ./dist through `astro preview` (unless one is already running) and
// drives the Red Fort gallery, the ISA's four-photo test case.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import type { Browser } from "playwright";

const base = "http://localhost:4321";
let browser: Browser;
let startedServer = false;

async function reachable(): Promise<boolean> {
  try {
    return (await fetch(base)).ok;
  } catch {
    return false;
  }
}

before(async () => {
  if (!(await reachable())) {
    spawn("pnpm", ["exec", "astro", "preview", "--port", "4321"], { stdio: "ignore" });
    startedServer = true;
    const deadline = Date.now() + 30_000;
    while (!(await reachable())) {
      if (Date.now() > deadline) throw new Error(`astro preview did not start at ${base}`);
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  if (startedServer) spawnSync("pnpm", ["exec", "astro", "preview", "stop"], { stdio: "ignore" });
});

test("gallery controls step through and enlarge the Red Fort frames", async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(`${base}/photos/red-fort-new-delhi/`, { waitUntil: "load" });

  const thumbs = page.locator("[data-thumb]");
  const count = await thumbs.count();
  assert.ok(count > 1, "the Red Fort gallery has several frames");

  const counter = page.locator("[data-gallery-counter]");
  const hero = page.locator("[data-gallery-image]");
  const dialog = page.locator("dialog[data-gallery-dialog]");
  const dialogImage = page.locator("[data-dialog-image]");
  const label = async (n: number) => `${n} / ${count}`;
  const text = async () => (await counter.textContent())?.trim();

  assert.equal(await text(), await label(1));
  const first = await hero.getAttribute("src");

  await thumbs.nth(1).click();
  assert.equal(await text(), await label(2));
  assert.notEqual(await hero.getAttribute("src"), first);
  assert.equal(await thumbs.nth(1).getAttribute("aria-pressed"), "true");

  await page.locator("[data-next]").click();
  assert.equal(await text(), await label(3));
  await page.locator("[data-prev]").click();
  assert.equal(await text(), await label(2));

  await page.keyboard.press("ArrowLeft");
  assert.equal(await text(), await label(1));
  await page.keyboard.press("ArrowLeft");
  assert.equal(await text(), await label(count), "arrow keys wrap around");
  await page.keyboard.press("ArrowRight");
  assert.equal(await text(), await label(1));

  await page.locator("[data-gallery-open]").click();
  assert.equal(await dialog.evaluate((d: HTMLDialogElement) => d.open), true);
  const enlarged = await dialogImage.getAttribute("src");
  await page.keyboard.press("ArrowRight");
  assert.equal(await text(), await label(2));
  assert.notEqual(await dialogImage.getAttribute("src"), enlarged);
  await page.keyboard.press("Escape");
  assert.equal(await dialog.evaluate((d: HTMLDialogElement) => d.open), false);

  const html = await page.content();
  assert.match(html, /Published /);

  await page.close();
});

test("a single photo post has no gallery controls", async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(`${base}/photos/details-of-today-s-bike-ride/`, { waitUntil: "load" });
  assert.equal(await page.locator("[data-thumb]").count(), 0);
  assert.equal(await page.locator("[data-prev]").count(), 0);
  assert.equal(await page.locator("[data-next]").count(), 0);
  await page.close();
});
