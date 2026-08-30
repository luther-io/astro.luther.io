#!/usr/bin/env node
import Parser from "rss-parser";

const FEED_URL = "https://api.linklog.app/vidluther/feed";
const API_BASE = "https://api.getmatter.com/public/v1";
const TAG_NAME = "linklog";
const SAVE_INTERVAL_MS = 6500;
const TAG_INTERVAL_MS = 2500;
const SETTLE_MS = 90000;
const MAX_RETRIES = 3;

const MATTER_CANONICAL_OVERRIDES = new Map([
  [
    "https://docs.astro.build/en/guides/migrate-to-astro/from-wordpress/",
    "https://docs.astro.build/ar/guides/migrate-to-astro/from-wordpress/",
  ],
  [
    "https://kudelskisecurity.com/research/how-we-exploited-coderabbit-from-a-simple-pr-to-rce-and-write-access-on-1m-repositories",
    "https://research.kudelskisecurity.com/2025/08/19/how-we-exploited-coderabbit-from-a-simple-pr-to-rce-and-write-access-on-1m-repositories/",
  ],
  [
    "https://support.apple.com/en-in/guide/mac-help/mh14112/mac",
    "https://support.apple.com/guide/mac-help/work-in-multiple-spaces-mh14112/mac",
  ],
]);

const dryRun = process.argv.slice(2).includes("--dry-run");

try {
  process.loadEnvFile();
} catch {}

const token = process.env.MATTER_API_TOKEN;
if (!token) {
  console.error("Error: MATTER_API_TOKEN is not set (checked .env and environment).");
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function normalizeUrl(url) {
  try {
    const parsed = new URL(url);
    return `${parsed.hostname.replace(/^www\./, "")}${parsed.pathname.replace(/\/+$/, "")}`;
  } catch {
    return url;
  }
}

async function fetchFeed() {
  const response = await fetch(FEED_URL, {
    headers: { "User-Agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) {
    throw new Error(`Feed request failed: ${response.status} ${response.statusText}`);
  }
  const parser = new Parser();
  return parser.parseString(await response.text());
}

async function matterPost(path, body) {
  let lastError = null;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(`${API_BASE}${path}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(60000),
      });

      if (response.status === 429) {
        const retryAfterMs = Number(response.headers.get("Retry-After")) * 1000 || 15000;
        console.warn(
          `  rate limited, waiting ${Math.round(retryAfterMs / 1000)}s (attempt ${attempt}/${MAX_RETRIES})`,
        );
        await sleep(retryAfterMs);
        continue;
      }

      if (response.status === 404 && attempt < MAX_RETRIES) {
        await sleep(10000);
        continue;
      }

      if (!response.ok) {
        return { ok: false, status: response.status, detail: await response.text() };
      }

      return { ok: true, status: response.status, data: await response.json() };
    } catch (error) {
      lastError = error;
      await sleep(attempt * 2000);
    }
  }
  return { ok: false, status: 0, detail: lastError?.message ?? "exhausted retries" };
}

async function fetchLibrary() {
  const byUrl = new Map();
  const byNormalizedUrl = new Map();
  let cursor = null;
  for (let page = 0; page < 30; page++) {
    const url = new URL(`${API_BASE}/items`);
    url.searchParams.set("limit", "100");
    if (cursor) url.searchParams.set("cursor", cursor);
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) {
      throw new Error(`Library fetch failed: ${response.status} ${response.statusText}`);
    }
    const data = await response.json();
    for (const item of data.results ?? []) {
      byUrl.set(item.url, item);
      byNormalizedUrl.set(normalizeUrl(item.url), item);
    }
    if (!data.has_more) break;
    cursor = data.next_cursor;
  }
  return { byUrl, byNormalizedUrl };
}

function matchLibraryItem(url, library) {
  return (
    library.byUrl.get(url) ??
    library.byUrl.get(MATTER_CANONICAL_OVERRIDES.get(url) ?? "") ??
    library.byNormalizedUrl.get(normalizeUrl(url)) ??
    library.byNormalizedUrl.get(
      MATTER_CANONICAL_OVERRIDES.has(url) ? normalizeUrl(MATTER_CANONICAL_OVERRIDES.get(url)) : "",
    ) ??
    null
  );
}

const hasLinklogTag = (item) =>
  (item.tags ?? []).some((tag) => tag.name.toLowerCase() === TAG_NAME);

async function tagItem(item, id) {
  const tag = await matterPost(`/items/${id}/tags`, { name: TAG_NAME });
  if (tag.ok) {
    console.log(`  tagged: ${item.title}`);
    return true;
  }
  console.error(`  TAG FAILED (${tag.status}): ${item.title} — ${item.url}`);
  return false;
}

const feed = await fetchFeed();

const seenUrls = new Set();
const items = [];
let skipped = 0;
for (const entry of feed.items || []) {
  const url = entry.link?.trim();
  if (!url || !/^https?:\/\//.test(url)) {
    skipped++;
    console.warn(`Skipping (no valid URL): ${entry.title ?? "untitled"}`);
    continue;
  }
  if (seenUrls.has(url)) continue;
  seenUrls.add(url);
  items.push({
    url,
    title: entry.title || "Untitled",
    date: new Date(entry.isoDate || entry.pubDate || 0),
  });
}

items.sort((a, b) => a.date - b.date);

console.log(
  `Feed fetched: ${items.length} unique items` +
    (skipped ? `, ${skipped} skipped` : "") +
    (dryRun ? " — DRY RUN, no writes" : ""),
);

if (dryRun) {
  for (const [index, item] of items.entries()) {
    console.log(
      `[${String(index + 1).padStart(2, "0")}/${items.length}] ${item.date.toISOString().slice(0, 10)}  ${item.title}  ${item.url}`,
    );
  }
  process.exit(0);
}

const saveFailures = [];

async function saveItem(item) {
  const save = await matterPost("/items", { url: item.url, status: "queue" });
  if (save.ok) {
    console.log(`  ${save.status === 201 ? "saved" : "exists"}: ${item.title}`);
    return true;
  }
  const detail = `${save.status}: ${save.detail}`;
  saveFailures.push(`${item.title} — ${detail}`);
  console.error(`  SAVE FAILED: ${item.title} (${detail})`);
  return false;
}

let library = await fetchLibrary();
let toSave = items.filter((item) => !matchLibraryItem(item.url, library));
console.log(
  `Phase 1: saving ${toSave.length} items (${items.length - toSave.length} already in library)`,
);
for (const [index, item] of toSave.entries()) {
  await saveItem(item);
  if (index < toSave.length - 1) await sleep(SAVE_INTERVAL_MS);
}

if (toSave.length > 0) {
  console.log(
    "Phase 2: waiting for Matter's background content extraction and URL canonicalization to settle",
  );
  await sleep(SETTLE_MS);
}

library = await fetchLibrary();
const toTag = items.filter((item) => {
  const existing = matchLibraryItem(item.url, library);
  return existing !== null && !hasLinklogTag(existing);
});
toSave = items.filter((item) => matchLibraryItem(item.url, library) === null);
console.log(
  `Phase 3: tagging ${toTag.length} items, retrying ${toSave.length} that vanished after save`,
);
for (const [index, item] of toTag.entries()) {
  await tagItem(item, matchLibraryItem(item.url, library).id);
  if (index < toTag.length - 1) await sleep(TAG_INTERVAL_MS);
}

const retried = [];
for (const [index, item] of toSave.entries()) {
  if (await saveItem(item)) retried.push(item);
  if (index < toSave.length - 1) await sleep(SAVE_INTERVAL_MS);
}

if (retried.length > 0) {
  console.log("Phase 4: waiting for retry extraction to settle");
  await sleep(SETTLE_MS);
  library = await fetchLibrary();
  const recovered = retried.filter((item) => matchLibraryItem(item.url, library) !== null);
  console.log(
    `Phase 4: ${recovered.length} recovered, ${retried.length - recovered.length} failed again`,
  );
  for (const [index, item] of recovered.entries()) {
    const existing = matchLibraryItem(item.url, library);
    if (!hasLinklogTag(existing)) {
      await tagItem(item, existing.id);
      if (index < recovered.length - 1) await sleep(TAG_INTERVAL_MS);
    }
  }
}

library = await fetchLibrary();
const tagged = [];
const untagged = [];
const extractionFailed = [];
for (const item of items) {
  const existing = matchLibraryItem(item.url, library);
  if (existing && hasLinklogTag(existing)) tagged.push(item);
  else if (existing) untagged.push(item);
  else extractionFailed.push(item);
}

console.log(
  `\nFinal: ${tagged.length}/${items.length} in Matter library tagged "${TAG_NAME}", ` +
    `${extractionFailed.length} not ingestible by Matter, ${untagged.length} present but untagged.` +
    (saveFailures.length ? ` ${saveFailures.length} save errors.` : ""),
);
if (extractionFailed.length > 0) {
  console.error("\nMatter could not extract these URLs (saved, then silently dropped):");
  for (const item of extractionFailed) {
    console.error(`  - ${item.title} — ${item.url}`);
  }
}
if (untagged.length > 0) {
  console.error("\nPresent but untagged:");
  for (const item of untagged) {
    console.error(`  - ${item.title} — ${item.url}`);
  }
}
if (saveFailures.length > 0) {
  console.error("\nSave errors:");
  for (const failure of saveFailures) console.error(`  - ${failure}`);
}
if (tagged.length < items.length) {
  console.error("\nRe-run the script to retry — already-tagged items are skipped.");
  process.exit(1);
}
