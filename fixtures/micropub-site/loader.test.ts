import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const fixture = fileURLToPath(new URL(".", import.meta.url));
const cli = fileURLToPath(new URL("./bin/astro.mjs", import.meta.resolve("astro/package.json")));

const htmlBody =
  '<p>A reply with <code>code</code> and a <a href="#details">section link</a></p><h2 id="details">Details</h2><iframe src="https://www.youtube.com/embed/demo"></iframe><iframe src="https://other.example/embed/demo"></iframe><script>unwanted()</script>';
const target = "https://reference.example/article";
function fixtureProperties(path: string, site: string): Record<string, unknown[]> {
  const [section, slug] = path.split("/");
  const properties: Record<string, unknown[]> = {
    uid: [path],
    url: [`${site}/${path}/`],
    "mp-slug": [decodeURIComponent(slug)],
    published: ["2026-12-08T12:00:00Z"],
    updated: ["2026-12-08T18:00:00Z"],
    category: ["fixture"],
    "post-status": [path.endsWith("private-draft") ? "draft" : "published"],
  };
  switch (section) {
    case "articles":
      return {
        ...properties,
        name: [`An article from ${site}`],
        summary: ["Article summary"],
        content: ["Read this article."],
      };
    case "notes":
      return {
        ...properties,
        content: [
          "**Note** with [a link](https://example.org), ![alt](https://images.example/note.jpg), and ![second](https://other-images.example/note.jpg)",
        ],
      };
    case "photos":
      return {
        ...properties,
        photo: [
          { value: "http://localhost:8787/media-files/one.jpg", alt: "First image" },
          "https://images.example/two.jpg",
        ],
      };
    case "bookmarks":
      return { ...properties, "bookmark-of": [target] };
    case "replies":
      return {
        ...properties,
        url: [`https://former.example/${path}/`],
        "in-reply-to": [target],
        content: [{ html: htmlBody }],
      };
    default:
      return { ...properties, video: ["https://media.example/clip.mp4"], content: ["A clip"] };
  }
}

test("build a second Astro site using only the selected CMS destination", async (t) => {
  const token = randomUUID();
  const first = "https://first.example";
  const second = "https://second.example";
  const requests: URL[] = [];
  let destinations = [second];
  let published = ["articles/sample"];
  let pageSize = 100;
  let failure: "http" | "stalled" | "replaced" | undefined;
  let mediaItems: Record<string, unknown>[] | undefined;
  let serverOrigin = "http://127.0.0.1";
  const cms = createServer((req, res) => {
    const url = new URL(req.url!, serverOrigin);
    requests.push(url);
    res.setHeader("Content-Type", "application/json");
    if (req.headers.authorization !== `Bearer ${token}`) {
      res.writeHead(403).end();
    } else if (url.pathname === "/media" && url.searchParams.get("q") === "source" && mediaItems) {
      res.end(
        JSON.stringify({
          items: mediaItems,
          paging: { limit: 100, offset: 0, total: mediaItems.length, hasMore: false },
        }),
      );
    } else if (url.pathname !== "/micropub") {
      res.writeHead(403).end();
    } else if (url.searchParams.get("q") === "config") {
      res.end(
        JSON.stringify({
          ...(mediaItems ? { "media-endpoint": `${serverOrigin}/media` } : {}),
          destination: destinations.map((uid) => ({ uid })),
        }),
      );
    } else if (url.searchParams.get("q") === "source") {
      const site = url.searchParams.get("mp-destination") ?? first;
      const offset = Number(url.searchParams.get("offset"));
      if (offset > 0 && failure === "replaced") {
        published = [...published.slice(1), "notes/backdated"];
        failure = undefined;
      }
      // This token can read drafts if the loader does not explicitly request published posts.
      const paths =
        url.searchParams.get("post-status") === "published"
          ? published
          : [...published, "articles/private-draft"];
      if (offset > 0 && failure === "http") {
        res.writeHead(503).end();
        return;
      }
      const items = (
        offset > 0 && failure === "stalled" ? [] : paths.slice(offset, offset + pageSize)
      ).map((path) => ({
        type: ["h-entry"],
        properties: fixtureProperties(path, site),
      }));
      res.end(
        JSON.stringify({
          items,
          paging: {
            limit: pageSize,
            offset,
            total: paths.length,
            hasMore: offset + items.length < paths.length,
          },
        }),
      );
    } else {
      res.writeHead(400).end();
    }
  });
  await new Promise<void>((resolve) => cms.listen(0, "127.0.0.1", resolve));
  t.after(() => cms.close());
  const address = cms.address();
  assert.ok(address && typeof address !== "string");
  serverOrigin = `http://127.0.0.1:${address.port}`;
  const env = {
    ...process.env,
    MPCMS_URL: `http://127.0.0.1:${address.port}`,
    MPCMS_TOKEN: token,
    MPCMS_SITE: second,
    ASTRO_TELEMETRY_DISABLED: "1",
  };

  async function build(settings: NodeJS.ProcessEnv, expectedError?: string): Promise<string> {
    let log: string;
    try {
      const { stdout, stderr } = await run(process.execPath, [cli, "build"], {
        cwd: fixture,
        env: settings,
      });
      log = stdout + stderr;
    } catch (error) {
      const { stdout, stderr } = error as { stdout: string; stderr: string };
      log = stdout + stderr;
      assert.ok(!log.includes(token), "Error log exposed the token");
      if (!expectedError) throw new Error(log);
      assert.ok(log.includes(expectedError), `Expected diagnostic naming ${expectedError}`);
      return log;
    }
    assert.ok(!log.includes(token), "Build log exposed the token");
    assert.ok(!expectedError, `Build succeeded despite invalid ${expectedError}`);
    return log;
  }

  for (const key of ["MPCMS_URL", "MPCMS_SITE", "MPCMS_TOKEN"]) {
    for (const value of [undefined, "  "]) {
      await build({ ...env, [key]: value }, key);
      assert.equal(requests.length, 0);
    }
  }
  await build({ ...env, MPCMS_URL: "http://remote.invalid/" }, "MPCMS_URL must use HTTPS");
  assert.equal(requests.length, 0);
  destinations = [first, second];
  await build({ ...env, MPCMS_SITE: "https://unknown.example" }, "MPCMS_SITE");
  assert.deepEqual(
    requests.splice(0).map((u) => u.search),
    ["?q=config"],
  );
  await build(env);
  assert.deepEqual(
    requests.map((u) => u.searchParams.get("q")),
    ["config", "source"],
  );
  assert.equal(requests[1].searchParams.get("mp-destination"), second);
  const output = join(fixture, "dist");
  const html = await readFile(join(output, "index.html"), "utf8");
  assert.ok(html.includes(`An article from ${second}`) && html.includes("Read this article."));
  assert.ok(!html.includes(first));
  for (const entry of await readdir(output, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) {
      const bytes = await readFile(join(entry.parentPath, entry.name));
      assert.ok(!bytes.includes(token), `Public file exposed the token: ${entry.name}`);
    }
  }

  await t.test("read all pages in production and development, without drafts", async () => {
    published = [
      "articles/story",
      "notes/update",
      "photos/portrait",
      "bookmarks/site",
      "replies/story",
    ];
    pageSize = 2;
    requests.length = 0;
    await build(env);
    assert.deepEqual(
      requests.slice(1).map((u) => u.searchParams.get("offset")),
      ["0", "2", "4", "2", "0"],
    );
    const html = await readFile(join(output, "index.html"), "utf8");
    function checkPosts(html: string): void {
      for (const path of published) {
        const url = fixtureProperties(path, second).url[0];
        assert.equal(html.split(`href="${url}"`).length - 1, 1);
      }
      assert.ok(!html.includes("private-draft"));
    }
    checkPosts(html);
    const expectedKinds = ["article", "note", "photo", "bookmark", "reply"];
    const entries = JSON.parse(await readFile(join(output, "journal.json"), "utf8")) as {
      id: string;
      data: Record<string, unknown>;
    }[];
    for (const [index, path] of published.entries()) {
      const markup = await readFile(join(output, path, "index.html"), "utf8");
      const kind = expectedKinds[index];
      assert.ok(markup.includes(`data-kind="${kind}"`));
      assert.deepEqual(entries.find(({ id }) => id === path)?.data, {
        ...fixtureProperties(path, second),
        kind,
      });
      if (!path.startsWith("articles/")) assert.ok(!markup.includes("<h1>"));
    }
    const gallery = await readFile(join(output, "photos/portrait/index.html"), "utf8");
    assert.match(gallery, /one\.jpg" alt="First image"[^>]*>[\s\S]*two\.jpg" alt(?:="")?>/);
    const note = await readFile(join(output, "notes/update/index.html"), "utf8");
    assert.match(note, /<strong>Note<\/strong>/);
    assert.match(note, /<a href="https:\/\/example.org">a link<\/a>/);
    assert.match(note, /src="https:\/\/images\.example\/note\.jpg"/);
    assert.match(note, /src="https:\/\/other-images\.example\/note\.jpg"/);
    const bookmark = await readFile(join(output, "bookmarks/site/index.html"), "utf8");
    assert.ok(bookmark.includes(`href="${target}"`));
    const reply = await readFile(join(output, "replies/story/index.html"), "utf8");
    assert.ok(reply.includes(`href="${target}"`) && reply.includes("<code>code</code>"));
    assert.ok(reply.includes('href="#details"'), "Section link lost its href");
    assert.ok(reply.includes('<h2 id="details">'), "Heading lost its anchor id");
    assert.ok(reply.includes("https://www.youtube.com/embed/demo"));
    assert.ok(!reply.includes("other.example") && !reply.includes("unwanted()"));
    // Run the Astro dev server in its own process with the same build settings.
    const { stdout } = await run(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
      import { dev } from "astro";
      const server = await dev({ server: { host: "127.0.0.1", port: 0 }, logLevel: "silent" });
      try {
        const page = await fetch("http://127.0.0.1:" + server.address.port + "/");
        if (!page.ok) throw new Error("Fixture returned HTTP " + page.status);
        process.stdout.write(await page.text());
      } finally { await server.stop(); }
    `,
      ],
      { cwd: fixture, env, timeout: 30_000 },
    );
    checkPosts(stdout);
  });

  await t.test("skip unsupported post types and load every other post", async () => {
    // Skipped posts fill the first page and straddle the next, so paging must count them.
    published = ["videos/one", "videos/two", "notes/update", "recipes/soup", "articles/story"];
    pageSize = 2;
    requests.length = 0;
    const log = await build(env);
    assert.deepEqual(
      requests.slice(1).map((u) => u.searchParams.get("offset")),
      ["0", "2", "4", "2", "0"],
    );
    const entries = JSON.parse(await readFile(join(output, "journal.json"), "utf8"));
    assert.deepEqual(entries.map(({ id }: { id: string }) => id).sort(), [
      "articles/story",
      "notes/update",
    ]);
    assert.match(log, /Skipped 2 post\(s\) of an unsupported type under \/videos\//);
    assert.match(log, /Skipped 1 post\(s\) of an unsupported type under \/recipes\//);
  });

  await t.test("classify a post with an encoded non-ASCII slug and a space", async () => {
    published = ["notes/caf%C3%A9%20update"];
    await build(env);
    const [entry] = JSON.parse(await readFile(join(output, "journal.json"), "utf8"));
    assert.equal(entry.data.kind, "note");
    assert.deepEqual(entry.data["mp-slug"], ["café update"]);
  });

  await t.test(
    "reject incomplete pages and clear the collection after a successful empty read",
    async () => {
      published = ["articles/story", "notes/update", "photos/portrait"];
      failure = "http";
      await build(env, "HTTP 503");
      failure = "stalled";
      await build(env, "inconsistent pagination");
      failure = "replaced";
      await build(env, "listing changed during pagination");
      failure = undefined;
      published = [];
      await build(env);
      assert.ok(!(await readFile(join(output, "index.html"), "utf8")).includes("<article>"));
      assert.deepEqual((await readdir(output)).sort(), ["index.html", "journal.json"]);
    },
  );

  await t.test(
    "enrich Photo posts and Markdown embeds with WebP srcset, upright dimensions, and EXIF from media-endpoint",
    async () => {
      published = ["notes/update", "photos/portrait"];
      pageSize = 100;
      mediaItems = [
        {
          url: "http://localhost:8787/media-files/one.jpg",
          width: 1800,
          height: 2400,
          variants: {
            "480": {
              url: "http://localhost:8787/media-files/one-w480.webp",
              width: 480,
              height: 640,
            },
            "960": {
              url: "http://localhost:8787/media-files/one-w960.webp",
              width: 960,
              height: 1280,
            },
            "1600": {
              url: "http://localhost:8787/media-files/one-w1600.webp",
              width: 1600,
              height: 2133,
            },
          },
          exif: {
            make: "FUJIFILM",
            model: "X-T5",
            lens: "XF35mmF2 R WR",
            focalLengthMm: 35,
            aperture: 2.8,
            shutterSpeed: "1/250",
            iso: 400,
            capturedAt: "2026-11-15T09:00:00",
            tzOffset: "+05:30",
          },
        },
        {
          url: "https://images.example/note.jpg",
          width: 1200,
          height: 800,
          variants: {
            "480": { url: "https://images.example/note-w480.webp", width: 480, height: 320 },
            "960": { url: "https://images.example/note-w960.webp", width: 960, height: 640 },
            "1200": { url: "https://images.example/note-w1200.webp", width: 1200, height: 800 },
          },
          exif: {},
        },
      ];
      await build(env);
      const photoHtml = await readFile(join(output, "photos/portrait/index.html"), "utf8");
      assert.match(photoHtml, /src="http:\/\/localhost:8787\/media-files\/one-w960\.webp"/);
      assert.match(
        photoHtml,
        /srcset="http:\/\/localhost:8787\/media-files\/one-w480\.webp 480w, http:\/\/localhost:8787\/media-files\/one-w960\.webp 960w, http:\/\/localhost:8787\/media-files\/one-w1600\.webp 1600w"/,
      );
      assert.match(photoHtml, /width="1800"[^>]*height="2400"/);
      assert.ok(
        photoHtml.includes(
          "FUJIFILM X-T5 · XF35mmF2 R WR · 35 mm · ƒ/2.8 · 1/250 s · ISO 400 · 2026-11-15 09:00",
        ),
      );

      const noteHtml = await readFile(join(output, "notes/update/index.html"), "utf8");
      assert.match(noteHtml, /src="https:\/\/images\.example\/note-w960\.webp"/);
      assert.match(
        noteHtml,
        /srcset="https:\/\/images\.example\/note-w480\.webp 480w, https:\/\/images\.example\/note-w960\.webp 960w, https:\/\/images\.example\/note-w1200\.webp 1200w"/,
      );
      assert.match(noteHtml, /width="1200"[^>]*height="800"/);
    },
  );
});
