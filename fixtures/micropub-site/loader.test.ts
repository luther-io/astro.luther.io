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

test("build a second Astro site using only the selected CMS destination", async (t) => {
  const token = randomUUID();
  const first = "https://first.example";
  const second = "https://second.example";
  const requests: URL[] = [];
  let destinations = [second];
  let published = ["articles/sample"];
  let pageSize = 100;
  let failure: "http" | "stalled" | undefined;
  const cms = createServer((req, res) => {
    const url = new URL(req.url!, "http://localhost");
    requests.push(url);
    res.setHeader("Content-Type", "application/json");
    if (req.headers.authorization !== `Bearer ${token}` || url.pathname !== "/micropub") {
      res.writeHead(403).end();
    } else if (url.searchParams.get("q") === "config") {
      res.end(JSON.stringify({ destination: destinations.map((uid) => ({ uid })) }));
    } else if (url.searchParams.get("q") === "source") {
      const site = url.searchParams.get("mp-destination") ?? first;
      // This token can read drafts if the loader does not explicitly request published posts.
      const paths =
        url.searchParams.get("post-status") === "published"
          ? published
          : [...published, "articles/private-draft"];
      const offset = Number(url.searchParams.get("offset"));
      if (offset > 0 && failure === "http") {
        res.writeHead(503).end();
        return;
      }
      const items = (
        offset > 0 && failure === "stalled" ? [] : paths.slice(offset, offset + pageSize)
      ).map((path) => ({
        type: ["h-entry"],
        properties: {
          uid: [path],
          name: [`An article from ${site}`],
          url: [`${site}/${path}/`],
          content: ["Read this article."],
          "post-status": [path.endsWith("private-draft") ? "draft" : "published"],
        },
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
  const env = {
    ...process.env,
    MPCMS_URL: `http://127.0.0.1:${address.port}`,
    MPCMS_TOKEN: token,
    MPCMS_SITE: second,
    ASTRO_TELEMETRY_DISABLED: "1",
  };

  async function build(settings: NodeJS.ProcessEnv, expectedError?: string): Promise<void> {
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
      return;
    }
    assert.ok(!log.includes(token), "Build log exposed the token");
    assert.ok(!expectedError, `Build succeeded despite invalid ${expectedError}`);
  }

  for (const key of ["MPCMS_URL", "MPCMS_SITE", "MPCMS_TOKEN"]) {
    for (const value of [undefined, "  "]) {
      await build({ ...env, [key]: value }, key);
      assert.equal(requests.length, 0);
    }
  }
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
      ["0", "2", "4"],
    );
    const html = await readFile(join(output, "index.html"), "utf8");
    function checkPosts(html: string): void {
      for (const path of published)
        assert.equal(html.split(`href="${second}/${path}/"`).length - 1, 1);
      assert.ok(!html.includes("private-draft"));
    }
    checkPosts(html);
    assert.match(
      await readFile(join(output, "photos/portrait/index.html"), "utf8"),
      /An article from/,
    );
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

  await t.test(
    "reject incomplete pages and clear the collection after a successful empty read",
    async () => {
      failure = "http";
      await build(env, "HTTP 503");
      failure = "stalled";
      await build(env, "inconsistent pagination");
      failure = undefined;
      published = [];
      await build(env);
      assert.ok(!(await readFile(join(output, "index.html"), "utf8")).includes("<article>"));
      assert.deepEqual(await readdir(output), ["index.html"]);
    },
  );
});
