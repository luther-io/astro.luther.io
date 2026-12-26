// Exercises the photo gallery against a built site: `pnpm run build` first.
//
//   node --test scripts/test-gallery.ts
//
// It serves ./dist on a private preview port and drives the Red Fort gallery,
// the ISA's four-photo test case.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { preview } from "astro";
import { chromium } from "playwright";
import type { Browser } from "playwright";

let base: string;
let browser: Browser;
let server: Awaited<ReturnType<typeof preview>> | undefined;

before(async () => {
  server = await preview({ server: { host: "127.0.0.1", port: 0 }, logLevel: "silent" });
  base = `http://127.0.0.1:${server.port}`;
  browser = await chromium.launch();
});

after(async () => {
  try {
    await browser?.close();
  } finally {
    await server?.stop();
  }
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
  assert.ok((await hero.getAttribute("alt"))?.trim(), "the main photo has alt text");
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

  await page.locator("footer a").first().focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await text(), await label(1), "arrow keys outside the gallery leave it alone");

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

test("the enlarged view shows the photo while its sharper file downloads", async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(`${base}/photos/red-fort-new-delhi/`, { waitUntil: "load" });
  // At this size the page shows the 480px file; hold back the larger ones.
  await page.route(/-w(960|1200|1600)\.webp$/, () => {});
  await page.locator("[data-gallery-open]").click();
  await page.waitForFunction(
    () => document.querySelector<HTMLImageElement>("[data-dialog-image]")!.naturalWidth > 0,
    undefined,
    { timeout: 3000 },
  );
  await page.close();
});
