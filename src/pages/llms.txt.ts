import type { APIContext } from "astro";
import type { IndexEntry } from "../lib/writing-index";
import { getWritingIndex } from "../lib/writing-index";

const SUMMARY =
  "Personal site of Vid Luther (Vidyut Luther) — software engineer with 30+ years of experience, now focused on AI-assisted development and agentic coding. Long-form technical articles and side projects.";

export async function GET(context: APIContext) {
  const site = context.site ?? new URL("https://luther.io");
  const url = (path: string) => new URL(path, site).href;

  const entries = await getWritingIndex();
  const line = (entry: IndexEntry): string =>
    `- [${entry.title}](${url(entry.href)}) — ${entry.description}`;

  const lines: string[] = [
    "# Vid Luther",
    "",
    `> ${SUMMARY}`,
    "",
    "## About",
    "",
    `- [About Vid Luther](${url("about/")}) — background and current focus`,
    "",
    "## Writing",
    "",
    ...entries.filter((entry) => entry.kind !== "project").map(line),
    "",
    "## Projects",
    "",
    ...entries.filter((entry) => entry.kind === "project").map(line),
    "",
  ];

  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
