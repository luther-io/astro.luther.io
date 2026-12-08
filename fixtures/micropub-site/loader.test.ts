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
  const cms = createServer((req, res) => {
    const url = new URL(req.url!, "http://localhost");
    requests.push(url);
    res.setHeader("Content-Type", "application/json");
    if (req.headers.authorization !== `Bearer ${token}` || url.pathname !== "/micropub") {
      res.writeHead(403).end();
    } else if (url.searchParams.get("q") === "config") {
      res.end(JSON.stringify({ destination: destinations.map((uid) => ({ uid })) }));
    } else if (
      url.searchParams.get("q") === "source" &&
      url.searchParams.get("post-status") === "published"
    ) {
      const site = url.searchParams.get("mp-destination") ?? first;
      const properties = {
        uid: ["article-1"],
        name: [`An article from ${site}`],
        url: [`${site}/articles/sample/`],
        content: ["Read this article."],
        "post-status": ["published"],
      };
      res.end(
        JSON.stringify({
          items: [{ type: ["h-entry"], properties }],
          paging: { limit: 100, offset: 0, total: 1, hasMore: false },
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
});
