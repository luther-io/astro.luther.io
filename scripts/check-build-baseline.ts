// Compares a built site against the recorded pre-2027-redesign baseline.
//
//   node scripts/check-build-baseline.ts            # check ./dist against the baseline
//   node scripts/check-build-baseline.ts --update   # re-record the baseline from ./dist
//   node scripts/check-build-baseline.ts --update-feeds  # accept reviewed feed changes only
//   node scripts/check-build-baseline.ts --dist <dir> [--update]
//
// A baseline URL that no longer builds must be covered by a rule in the built
// `_redirects` file. Feeds must be byte-identical, and a changed feed is reported
// as a per-item diff.
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";

const FEEDS = ["rss.xml", "articles/rss.xml", "llms.txt", "llms-full.txt"];
const BASELINE = join(import.meta.dirname, "baseline", "site-baseline.json");

type FeedEntry = { sha256: string; items: string[] };
type Baseline = { urls: string[]; feeds: Record<string, FeedEntry> };
type RedirectRule = { pattern: RegExp; destination: string; status: string };

const redirectStatuses = new Set(["301", "302", "303", "307", "308"]);
const site = new URL(process.env.SITE_URL ?? "https://luther.io");

const args = process.argv.slice(2);
const update = args.includes("--update");
const updateFeeds = args.includes("--update-feeds");
const distIndex = args.indexOf("--dist");
const dist = distIndex === -1 ? "dist" : args[distIndex + 1];

async function walk(dir: string, root = dir): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((entry) => {
      const path = join(dir, entry.name);
      return entry.isDirectory() ? walk(path, root) : Promise.resolve([relative(root, path)]);
    }),
  );
  return files.flat().sort();
}

// `_astro/` holds content-hashed build output and `_redirects` is configuration,
// not a URL. Everything else the build emits is a public URL.
export function toUrl(file: string): string | null {
  if (file === "_redirects" || file.startsWith("_astro/")) return null;
  if (file === "index.html") return "/";
  if (file.endsWith("/index.html")) return `/${file.slice(0, -"index.html".length)}`;
  return `/${file}`;
}

function parseRedirectRules(text: string): RedirectRule[] {
  const rules: RedirectRule[] = [];
  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const [source, destination, status = "302", extra] = line.split(/\s+/);
    if (!source.startsWith("/") || /[?#]/.test(source) || !destination || extra) continue;
    if (!redirectStatuses.has(status) && status !== "200") continue;
    if (!/^(?:\/(?!\/)|https?:\/\/)/i.test(destination)) continue;

    const parts = source.split(/(\*|:[A-Za-z]\w*)/);
    const names = parts
      .filter((_, index) => index % 2 === 1)
      .map((part) => (part === "*" ? "splat" : part.slice(1)));
    if (new Set(names).size !== names.length) continue;
    if ([...destination.matchAll(/:([A-Za-z]\w*)/g)].some(([, name]) => !names.includes(name))) {
      continue;
    }
    const pattern = parts
      .map((part, index) => {
        if (index % 2 === 0) return RegExp.escape(part);
        if (part === "*") return "(?<splat>.*)";
        return `(?<${part.slice(1)}>[^/]+)`;
      })
      .join("");
    rules.push({ pattern: new RegExp(`^${pattern}$`), destination, status });
  }
  return rules;
}

function checkRedirect(
  url: string,
  rules: RedirectRule[],
  builtUrls: Set<string>,
): { target: string } | { error: string } {
  const visited = new Set<string>();
  let path = url;
  for (let hops = 0; hops <= 20; hops++) {
    if (visited.has(path)) return { error: `redirect loop at ${path}` };
    visited.add(path);

    const rule = rules.find(({ pattern }) => pattern.test(path));
    if (!rule) {
      if (builtUrls.has(path) || builtUrls.has(`${path}.html`)) return { target: path };
      // Cloudflare sends /dir to /dir/, and redirect rules apply again there.
      if (!path.endsWith("/") && builtUrls.has(`${path}/`)) {
        path = `${path}/`;
        continue;
      }
      const error =
        path === url ? "no valid redirect rule" : `redirect destination ${path} is missing`;
      return { error };
    }
    if (!redirectStatuses.has(rule.status))
      return { error: `${path} uses proxy status ${rule.status}` };

    const captures = rule.pattern.exec(path)?.groups;
    const destination = rule.destination.replace(
      /:([A-Za-z]\w*)/g,
      (_, name: string) => captures?.[name] ?? "",
    );
    const target = URL.parse(destination, site);
    if (!target) return { error: `invalid redirect destination ${destination}` };
    if (target.host !== site.host) return { target: target.href };
    path = target.pathname;
  }
  return { error: "redirect chain exceeds 20 hops" };
}

export function feedItems(url: string, text: string): string[] {
  if (url.endsWith("rss.xml")) {
    return [...text.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((match) => {
      const item = match[1];
      const title = item.match(/<title>(.*?)<\/title>/)?.[1] ?? "";
      const link = item.match(/<link>(.*?)<\/link>/)?.[1] ?? "";
      return `${title} -> ${link}`;
    });
  }
  const lines = text.split("\n");
  if (url === "llms.txt") return lines.filter((line) => line.startsWith("- ["));
  const items: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith("## ")) items.push(`${lines[i]} ${lines[i + 1] ?? ""}`.trim());
  }
  return items;
}

function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

function diffItems(oldItems: string[], newItems: string[]): string[] {
  const oldSet = new Set(oldItems);
  const newSet = new Set(newItems);
  return [
    ...oldItems.filter((item) => !newSet.has(item)).map((item) => `- ${item}`),
    ...newItems.filter((item) => !oldSet.has(item)).map((item) => `+ ${item}`),
  ];
}

async function read(file: string): Promise<string> {
  return readFile(join(dist, file), "utf8");
}

async function collect(): Promise<{ baseline: Baseline; feedsText: Record<string, string> }> {
  const files = await walk(dist);
  const urls = files.map(toUrl).filter((url): url is string => url !== null);
  const feeds: Record<string, FeedEntry> = {};
  const feedsText: Record<string, string> = {};
  for (const feed of FEEDS) {
    const text = await read(feed);
    feedsText[feed] = text;
    feeds[feed] = { sha256: sha256(text), items: feedItems(feed, text) };
  }
  return { baseline: { urls, feeds }, feedsText };
}

const { baseline: current } = await collect();

if (update) {
  await mkdir(dirname(BASELINE), { recursive: true });
  await writeFile(BASELINE, `${JSON.stringify(current, null, 2)}\n`);
  console.log(`Wrote ${relative(process.cwd(), BASELINE)} (${current.urls.length} URLs)`);
} else if (updateFeeds) {
  const baseline: Baseline = JSON.parse(await readFile(BASELINE, "utf8"));
  for (const feed of FEEDS) baseline.feeds[feed] = current.feeds[feed];
  await writeFile(BASELINE, `${JSON.stringify(baseline, null, 2)}\n`);
  console.log(`Updated feed hashes in ${relative(process.cwd(), BASELINE)}`);
} else {
  await stat(dist);
  const baseline: Baseline = JSON.parse(await readFile(BASELINE, "utf8"));
  const redirects = parseRedirectRules(await readFile(join(dist, "_redirects"), "utf8"));
  const currentSet = new Set(current.urls);
  const failures: string[] = [];

  for (const url of baseline.urls) {
    if (currentSet.has(url)) continue;
    const result = checkRedirect(url, redirects, currentSet);
    if ("target" in result) {
      console.log(`redirected: ${url} → ${result.target}`);
    } else {
      failures.push(`missing URL without a working redirect: ${url} (${result.error})`);
    }
  }

  const added = current.urls.filter((url) => !baseline.urls.includes(url));
  for (const url of added) console.log(`new URL (not in baseline): ${url}`);

  for (const feed of FEEDS) {
    const expected = baseline.feeds[feed];
    const actual = current.feeds[feed];
    if (!expected) {
      failures.push(`feed not in baseline: /${feed}`);
      continue;
    }
    if (!actual) {
      failures.push(`missing feed: /${feed}`);
      continue;
    }
    if (expected.sha256 === actual.sha256) continue;
    const diff = diffItems(expected.items, actual.items);
    failures.push(
      [
        `feed changed: /${feed}`,
        ...(diff.length ? diff : ["  (same item list; body content changed)"]).map(
          (line) => `  ${line}`,
        ),
      ].join("\n"),
    );
  }

  if (failures.length) {
    console.error(`\nBaseline check failed against ${dist}:\n\n${failures.join("\n")}\n`);
    console.error(
      "If the change is intentional, re-record with --update after reviewing the diff.",
    );
    process.exitCode = 1;
  } else {
    console.log(`Baseline check passed: ${current.urls.length} URLs, ${FEEDS.length} feeds.`);
  }
}
