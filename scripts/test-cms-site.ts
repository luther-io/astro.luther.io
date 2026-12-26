import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import sharp from "sharp";
import { generatePhotoOgImage } from "../src/lib/og.ts";
import { shortenTitle } from "../src/lib/content-utils.ts";
import { formatCaptureLocalWallClock, presentPhotoExif } from "../src/lib/photo-exif.ts";
import { selectRelatedPosts } from "../src/lib/related-posts.ts";
import { selectHomeFeatures, streamContext } from "../src/lib/home.ts";
import type { FeedItem } from "../src/lib/feed.ts";

const feedItem = (kind: FeedItem["kind"], overrides: Partial<FeedItem> = {}): FeedItem => ({
  kind,
  hasTitle: true,
  title: `${kind} title`,
  date: new Date(0),
  href: `/${kind}/item/`,
  tags: [],
  readMinutes: 1,
  ...overrides,
});

test("homepage features pick the newest item of each type and omit empty slots", () => {
  const newest = new Date("2026-12-09");
  const older = new Date("2026-12-08");
  const items = [
    feedItem("note", { date: newest }),
    feedItem("photo", { date: newest, photos: [{ src: "/cover.jpg", alt: "Cover" }] }),
    feedItem("article", { date: older }),
  ];
  const features = selectHomeFeatures(items);
  assert.equal(features.article?.kind, "article");
  assert.equal(features.photo?.kind, "photo");
  assert.deepEqual(selectHomeFeatures([feedItem("article")]), {
    article: feedItem("article"),
    photo: undefined,
  });
});

test("stream rows name what a reply answers and where a bookmark points", () => {
  const reply = feedItem("reply", { referenceDomain: "example.org" });
  const bookmark = feedItem("bookmark", { referenceDomain: "dbshare.town" });
  assert.equal(streamContext(reply), "in reply to example.org");
  assert.equal(streamContext(bookmark), "dbshare.town ↗");
  assert.equal(streamContext(feedItem("article")), undefined);
});

test("explicit article choices take precedence and keep the author's order", () => {
  const local = (slug: string, tags: string[]): FeedItem => ({
    kind: "article",
    href: `/articles/${slug}/`,
    title: slug,
    tags,
    date: new Date(0),
    hasTitle: true,
    readMinutes: 1,
  });
  const current = local("current", ["shared"]);
  const first = local("first", []);
  const second = local("second", []);
  const items = [current, first, local("tag-match", ["shared"]), second];
  assert.deepEqual(
    selectRelatedPosts(items, current.href, current.tags, [second.href, current.href, first.href]),
    [second, first],
  );
});

test("luther.io renders CMS permalinks, titles and social cards", async (t) => {
  const site = "https://luther.io";
  const token = randomUUID();
  const target = "https://example.org/posts/42";
  const imageTarget = "https://example.net/gallery";
  const summaryTarget = "https://example.com/with-summary";
  const bookmarkSummary = "A bookmark with a CMS description.";
  const replyText = "My rendered reply.";
  const syndicated = "https://bsky.app/profile/luther.io/post/3abc";
  const cases = [
    { section: "articles", title: "Authored title", props: { name: ["Authored title"] } },
    { section: "notes", title: "Note · 8 Dec 2026", props: {} },
    { section: "photos", title: "A rendered body.", props: { name: [" "], summary: [" "] } },
    {
      section: "photos",
      title: "Red Fort",
      props: { name: ["Red Fort"], summary: ["Evening light"] },
    },
    {
      section: "bookmarks",
      title: "Bookmarked example.org",
      text: "A rendered body. One Two",
      props: {
        "bookmark-of": [target],
        content: ["A **rendered** body.\n\n- One\n- Two"],
        syndication: [syndicated],
      },
    },
    {
      section: "replies",
      title: `Regarding ${target}`,
      text: replyText,
      props: { "in-reply-to": [target], content: ["My **rendered** reply."] },
    },
    ...Array.from({ length: 10 }, () => ({
      section: "notes",
      title: "Note · 8 Dec 2026",
      props: {},
    })),
    { section: "articles", title: "Article · 8 Dec 2026", props: {} },
    {
      section: "bookmarks",
      title: "Bookmarked example.net",
      text: "",
      props: { "bookmark-of": [imageTarget], content: ["![Chart](https://example.net/chart.png)"] },
    },
    {
      section: "bookmarks",
      title: "A link worth keeping",
      text: "",
      props: {
        name: ["A link worth keeping"],
        "bookmark-of": [summaryTarget],
        summary: [bookmarkSummary],
        content: [],
      },
    },
  ];
  const image = await sharp({ create: { width: 8, height: 8, channels: 3, background: "red" } })
    .png()
    .toBuffer();
  let endpoint: string;
  let articleSlug = "cms-detail-check-0";
  const slugFor = (index: number): string =>
    index === 0 ? articleSlug : `cms-detail-check-${index === 2 ? 0 : index}`;
  const server = createServer((req, res) => {
    const url = new URL(req.url!, endpoint);
    if (/^\/(image|fort(-w\d+)?)\.png$/.test(url.pathname)) {
      res.writeHead(200, { "Content-Type": "image/png" }).end(image);
      return;
    }
    res.setHeader("Content-Type", "application/json");
    if (req.headers.authorization !== `Bearer ${token}`) {
      res.writeHead(403).end();
      return;
    }
    if (url.searchParams.get("q") === "config") {
      res.end(
        JSON.stringify({ destination: [{ uid: site }], "media-endpoint": `${endpoint}/media` }),
      );
      return;
    }
    if (url.pathname === "/media" && url.searchParams.get("q") === "source") {
      const items = [
        { url: `${endpoint}/image.png`, location: null },
        {
          url: `${endpoint}/fort.png`,
          // Sideways, as the CMS reports some rotated photos; the resized files are upright.
          width: 4000,
          height: 3000,
          variants: Object.fromEntries(
            [480, 960, 1200, 1600].map((width) => [
              width,
              { url: `${endpoint}/fort-w${width}.png`, width, height: Math.round((width * 4) / 3) },
            ]),
          ),
          exif: { capturedAt: "2026-12-08T09:05:00", tzOffset: "+05:30" },
          location: {
            city: "New Delhi",
            region: "Delhi",
            country: "India",
            countryCode: "IN",
            attribution: "© OpenStreetMap contributors",
            lat: 28.65432,
            lon: 77.23456,
          },
        },
      ];
      res.end(
        JSON.stringify({
          items,
          paging: { limit: 100, offset: 0, total: items.length, hasMore: false },
        }),
      );
      return;
    }
    const items = cases.map(({ section, props }, index) => {
      const slug = slugFor(index);
      const media = { value: `${endpoint}/image.png`, alt: "Test photo" };
      return {
        type: ["h-entry"],
        properties: {
          uid: [`uid-${index}`],
          "mp-slug": [slug],
          "post-status": ["published"],
          published: [`2026-12-08T12:${String(index).padStart(2, "0")}:00Z`],
          updated: ["2026-12-09T08:45:12+05:30"],
          url: [`${site}/${section}/${slug}/`],
          content: ["A **rendered** body."],
          category: [index === 0 || index === 2 ? "fixture-pair" : "fixture-writing"],
          ...props,
          ...(section === "photos"
            ? {
                photo: index === 2 ? [media] : [{ ...media, value: `${endpoint}/fort.png` }, media],
              }
            : {}),
        },
      };
    });
    res.end(
      JSON.stringify({
        items,
        paging: { limit: 100, offset: 0, total: items.length, hasMore: false },
      }),
    );
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  endpoint = `http://127.0.0.1:${address.port}`;
  const output = await mkdtemp(join(tmpdir(), "cms-site-"));
  t.after(() => rm(output, { recursive: true, force: true }));
  const astro = (args: string[], extraEnv: NodeJS.ProcessEnv = {}) =>
    promisify(execFile)("pnpm", ["exec", "astro", ...args], {
      env: {
        ...process.env,
        NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --import=${new URL("./fixtures/books-only.ts", import.meta.url).href}`,
        MB_APP_TOKEN: token,
        MPCMS_SITE: site,
        MPCMS_URL: endpoint,
        MPCMS_TOKEN: token,
        SITE_URL: site,
        ...extraEnv,
      },
    });
  const build = () => astro(["build", "--outDir", output]);
  const { stdout, stderr } = await build();
  await astro(["check", "--noSync"]);
  assert.doesNotMatch(stdout + stderr, /Unexpected Micro\.blog request/);
  const books = await readFile(join(output, "books/index.html"), "utf8");
  assert.match(books, /Fixture bookshelf book/);
  assert.deepEqual(
    [...books.matchAll(/<section id="([^"]+)" aria-labelledby="heading-/g)].map(
      (match) => match[1],
    ),
    ["reading", "to-read", "finished"],
  );
  assert.match(books, /Read in 2025/);
  assert.doesNotMatch(books, /Fixture custom shelf/);
  assert.match(
    await readFile(join(output, "articles/linkblog/index.html"), "utf8"),
    /Starting a Linkblog/,
  );
  const retired = "/articles/2026-11-14-short-workout-today-too-much/";
  await assert.rejects(readFile(join(output, retired, "index.html")), { code: "ENOENT" });
  assert.ok(!(await readFile(join(output, "_redirects"), "utf8")).includes(retired));
  const [rss, articleRss, indexText, fullText] = await Promise.all(
    ["rss.xml", "articles/rss.xml", "llms.txt", "llms-full.txt"].map((file) =>
      readFile(join(output, file), "utf8"),
    ),
  );
  assert.match(rss, /<link>https:\/\/luther\.io\/projects\/[^<]+<\/link>/);
  assert.match(articleRss, /<link>https:\/\/luther\.io\/articles\/linkblog\/<\/link>/);
  assert.doesNotMatch(articleRss, /<link>https:\/\/luther\.io\/projects\//);
  for (const [index, { section, title, text = "A rendered body." }] of cases.entries()) {
    const path = `/${section}/${slugFor(index)}/`;
    const url = `${site}${path}`;
    // Feeds and llms.txt link a bookmark to the bookmarked page; its own page is the guid.
    const link = section === "bookmarks" ? (cases[index].props["bookmark-of"]?.[0] ?? url) : url;
    const rssItem = rss.split("<item>").find((item) => item.includes(`<link>${link}</link>`));
    assert.ok(rssItem?.includes(`<title>${title}</title>`), path);
    assert.equal(articleRss.includes(`<link>${link}</link>`), section === "articles", path);
    assert.ok(indexText.includes(`[${title}](${link})`), path);
    assert.ok(fullText.includes(`## ${title}\n${link}\n\n${text}\n`), path);
    if (section === "bookmarks")
      assert.ok(rssItem?.includes(`<guid isPermaLink="false">${url}</guid>`), path);
    const html = await readFile(join(output, path, "index.html"), "utf8");
    const post = Array.from(
      html.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g),
      (match) => JSON.parse(match[1]),
    ).find((item) => item.url === url);
    assert.ok(post, path);
    assert.equal(post.datePublished, `2026-12-08T12:${String(index).padStart(2, "0")}:00Z`, path);
    assert.equal(post.dateModified, "2026-12-09T08:45:12+05:30", path);
    assert.ok(html.includes(`<title>${title}</title>`), path);
    assert.ok(html.includes(`<meta property="og:title" content="${title}"`), path);
    assert.match(html, /<meta property="og:description" content="[^"]+"/, path);
    assert.ok(html.includes(`rel="canonical" href="${site}${path}"`), path);
    assert.ok(html.includes(`property="og:image" content="${site}${path}og.png"`), path);
    assert.equal((await sharp(join(output, path, "og.png")).metadata()).width, 1200);
    if (text.includes("rendered")) assert.ok(html.includes("<strong>rendered</strong>"), path);
    const related = html.match(/Related posts\s*<\/h2>([\s\S]*?)<\/ol>/)?.[1];
    assert.ok(related, path);
    assert.ok(!related.includes(`href="${path}"`), path);
    if (index === 0 || index === 2) {
      const otherSection = index === 0 ? "photos" : "articles";
      assert.ok(related.includes(`href="/${otherSection}/${slugFor(index)}/"`), path);
    }
    // Every post has one main heading; untitled ones use their derived title.
    const headings = html.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/g) ?? [];
    assert.equal(headings.length, 1, path);
    if (index && section !== "photos") {
      const headingText = headings[0]
        .replace(/<[^>]+>/g, "")
        .replace(/\s+/g, " ")
        .trim();
      assert.ok(headingText.includes(title), path);
    }
    if (section === "replies") assert.ok(html.includes(`href="${target}"`));
    if (section === "bookmarks" || section === "replies") {
      const reference = cases[index].props[section === "bookmarks" ? "bookmark-of" : "in-reply-to"];
      const mf2 = section === "bookmarks" ? "u-bookmark-of" : "u-in-reply-to";
      assert.match(html, /<article class="h-entry\b/, path);
      assert.match(html, new RegExp(`href="${reference?.[0]}"[^>]*class="${mf2}\\b`), path);
      assert.ok(html.includes(`class="u-url`) && html.includes(`href="${url}"`), path);
      assert.match(html, /<time class="dt-published" datetime="2026-12-08T12:\d\d:00Z"/, path);
      const syndication = (cases[index].props as { syndication?: string[] }).syndication;
      assert.equal(html.includes(`href="${syndicated}" rel="syndication"`), !!syndication, path);
    }
    // The hero frame and the enlarged dialog both carry the selected photo's alt.
    if (section === "photos") {
      const frames = post.associatedMedia ?? [post];
      assert.equal(frames.length, index === 2 ? 1 : 2);
      for (const frame of frames) {
        assert.equal(frame["@type"], "ImageObject");
        assert.equal(frame.license, `${site}/licensing/`);
        assert.equal(frame.acquireLicensePage, `${site}/licensing/#request`);
      }
      assert.ok(html.includes('href="/licensing/"'), path);
      assert.equal(html.split('alt="Test photo"').length - 1, 2);
      assert.match(html, /data-photo-description[^>]*>\s*Test photo\s*</, path);
      if (index === 2) {
        assert.doesNotMatch(html, /New Delhi|openstreetmap\.org|<a\b[^>]*data-location-credit/i);
        const expectedCard = await generatePhotoOgImage({
          title: "A rendered body.",
          description: "1 photo · 8 Dec 2026",
          category: "Photo",
          photos: [`${endpoint}/image.png`],
        });
        assert.ok((await readFile(join(output, path, "og.png"))).equals(expectedCard), path);
      } else {
        assert.match(html, /<p[^>]*>\s*Evening light\s*<\/p>/);
        const hero = html.match(/<img[^>]*data-gallery-image[^>]*>/)?.[0] ?? "";
        assert.ok(hero.includes(`${endpoint}/fort-w1200.png 1200w`), "srcset has the 1200px size");
        assert.match(hero, /style="width:\s*min\(100%, 70vh \* 0\.75\d*\)/);
        const heroSizes = hero.match(/sizes="([^"]*)"/)?.[1] ?? "";
        assert.match(heroSizes, /calc\(70vh \* 0\.75\d*\)/);
        assert.doesNotMatch(heroSizes, /\b(min|max|clamp)\(/, "Safari ignores these in sizes");
        assert.match(
          html,
          /data-exif-captured[^>]*>\s*Taken 8 Dec 2026, 09:05 in New Delhi, Delhi, India\s*</,
        );
        assert.match(
          html,
          /href="https:\/\/www\.openstreetmap\.org\/copyright"[^>]*>\s*© OpenStreetMap contributors\s*<\/a>/,
        );
        assert.doesNotMatch(html, /28\.65432|77\.23456/);
      }
    }
  }
  const photoIndex = await readFile(join(output, "photos/index.html"), "utf8");
  assert.ok(
    photoIndex.includes(`${endpoint}/fort-w1200.png 1200w`),
    "Photos lists the 1200px size",
  );
  const licensing = await readFile(join(output, "licensing/index.html"), "utf8");
  assert.match(licensing, /id="request"/);
  assert.match(licensing, /href="mailto:/);
  const homeHtml = await readFile(join(output, "index.html"), "utf8");
  assert.match(homeHtml, /Hi, I’m Vid Luther/);
  assert.match(homeHtml, /posthog\.init/);
  assert.doesNotMatch(homeHtml, /googletagmanager|gtag/);
  assert.match(homeHtml, /aria-label="Featured"/);
  const permalink = (index: number) => `href="/${cases[index].section}/${slugFor(index)}/"`;
  assert.ok(homeHtml.includes(permalink(cases.length - 1)), "Latest links a bookmark to its page");
  assert.ok(homeHtml.includes(bookmarkSummary), "Latest shows the bookmark summary");
  const homePage2 = await readFile(join(output, "2/index.html"), "utf8");
  assert.match(homePage2, /data-context="reply"/);
  assert.ok(homePage2.includes(replyText), "Latest shows an excerpt of the reply");
  assert.match(homePage2, /data-context="bookmark"/);
  assert.ok(homePage2.includes(permalink(4)), "Latest links a bookmark to its page");
  assert.ok(homePage2.includes("A rendered body. One Two"), "Latest falls back to bookmark notes");
  const bookmarksHtml = await readFile(join(output, "bookmarks/index.html"), "utf8");
  const bookmarkRows = bookmarksHtml.match(/<ol\b[\s\S]*?<\/ol>/)?.[0] ?? "";
  assert.ok(bookmarkRows.includes(permalink(4)), "bookmark rows link to their permalink");
  assert.ok(bookmarkRows.includes(`href="${target}"`), "and keep the bookmarked link");
  assert.ok(bookmarkRows.includes("example.org/posts/42"));
  assert.ok(
    bookmarkRows.includes("<strong>rendered</strong>"),
    "bookmark notes render in the list",
  );
  assert.ok(
    bookmarkRows.includes("<li>One</li>") &&
      bookmarkRows.includes(":list-disc") &&
      bookmarkRows.includes(":max-w-full"),
  );
  assert.ok(bookmarkRows.includes(`href="${imageTarget}"`));
  assert.ok(bookmarkRows.includes('src="https://example.net/chart.png"'), "image-only notes stay");
  assert.ok(
    bookmarkRows.includes(bookmarkSummary),
    "Bookmarks archive shows the summary when notes are absent",
  );
  assert.ok(
    (await readFile(join(output, "replies/index.html"), "utf8")).includes(replyText),
    "Replies archive shows the reply excerpt",
  );
  for (const archive of ["", "articles", "notes", "photos", "bookmarks", "replies"]) {
    const html = await readFile(join(output, archive, "index.html"), "utf8");
    const expected = cases
      .map(({ section }, index) => ({ section, href: `/${section}/${slugFor(index)}/` }))
      .filter(({ section }) => !archive || section === archive)
      .reverse();
    const pages = [html];
    if (expected.length > 10)
      pages.push(await readFile(join(output, archive, "2/index.html"), "utf8"));
    const rows =
      archive === "photos"
        ? pages.join("")
        : pages
            .map((page) =>
              [...page.matchAll(/<ol\b[\s\S]*?<\/ol>/g)].map((match) => match[0]).join(""),
            )
            .join("");
    const urls = [...rows.matchAll(/href="(\/[^"]+\/cms-detail-check-\d+\/)"/g)].map((m) => m[1]);
    assert.deepEqual(
      [...new Set(urls)],
      expected.map(({ href }) => href),
    );
    if (archive === "articles")
      assert.ok(
        rows.includes("/articles/") && /href="\/articles\/(?!cms-detail-check-)/.test(rows),
      );
  }
  for (const [slug, owner] of [
    ["linkblog", 'local Article "linkblog"'],
    ["cms-detail-check-16", 'CMS article "uid-16"'],
  ]) {
    articleSlug = slug;
    await assert.rejects(build, (error: Error) => {
      for (const expected of [`/articles/${slug}/`, 'CMS article "uid-0"', owner]) {
        assert.ok(error.message.includes(expected), `Missing collision diagnostic: ${expected}`);
      }
      return true;
    });
  }
  articleSlug = "cms-detail-check-0";
  await assert.rejects(
    astro(["build", "--outDir", output], { BOOKS_FIXTURE_INVALID_PAGE: "1" }),
    /returned malformed bookshelf data/,
  );
});

test("presentPhotoExif formats camera details and capture-local time while omitting absent fields", () => {
  assert.deepEqual(
    presentPhotoExif({
      make: "Canon",
      model: "Canon EOS R5",
      lens: "RF50mm F1.2 L USM",
      focalLengthMm: 50,
      aperture: 1.8,
      shutterSpeed: "1/500",
      iso: 160,
      capturedAt: "2026-11-15T09:05:00",
      tzOffset: "+05:30",
    }),
    {
      camera: "Canon EOS R5 · RF50mm F1.2 L USM",
      settings: "50 mm · ƒ/1.8 · 1/500 s · ISO 160",
      capturedDisplay: "15 Nov 2026, 09:05",
    },
  );
  assert.equal(
    formatCaptureLocalWallClock("2026-11-15T17:30:00", undefined),
    "15 Nov 2026, 17:30 (camera time)",
  );
  assert.equal(presentPhotoExif({}), undefined);
  assert.equal(presentPhotoExif(null), undefined);
});

test("shortenTitle keeps short captions and cuts long ones at a word boundary", () => {
  assert.equal(shortenTitle("Elephanta Caves"), "Elephanta Caves");
  const long =
    "Sunrise over Lake Pichola from the hotel, with the City Palace on the far shore and boats below";
  assert.equal(
    shortenTitle(long),
    "Sunrise over Lake Pichola from the hotel, with the City Palace on the…",
  );
  assert.equal(shortenTitle("a".repeat(80)), `${"a".repeat(70)}…`);
  assert.equal(shortenTitle(`${"a".repeat(69)}😀😀`), `${"a".repeat(69)}…`);
  assert.equal(shortenTitle("Two\n  lines"), "Two lines");
});
