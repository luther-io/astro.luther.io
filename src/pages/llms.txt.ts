import type { APIContext } from "astro";
import { getCollection } from "astro:content";

const SUMMARY =
  "Personal site of Vid Luther (Vidyut Luther) — software engineer with 30+ years of experience, now focused on AI-assisted development and agentic coding. Long-form technical articles, side projects, and a curated linkblog.";

export async function GET(context: APIContext) {
  const site = context.site ?? new URL("https://luther.io");
  const url = (path: string) => new URL(path, site).href;

  const articles = (await getCollection("articles")).sort(
    (a, b) => b.data.publishDate.valueOf() - a.data.publishDate.valueOf(),
  );
  const projects = (await getCollection("projects")).sort(
    (a, b) => b.data.publishDate.valueOf() - a.data.publishDate.valueOf(),
  );

  const lines: string[] = [
    "# Vid Luther",
    "",
    `> ${SUMMARY}`,
    "",
    "## About",
    "",
    `- [About Vid Luther](${url("about/")}) — background and current focus`,
    "",
    "## Articles",
    "",
    ...articles.map(
      (a) => `- [${a.data.title}](${url(`articles/${a.id}/`)}) — ${a.data.description}`,
    ),
    "",
    "## Projects",
    "",
    ...projects.map(
      (p) => `- [${p.data.title}](${url(`projects/${p.id}/`)}) — ${p.data.description}`,
    ),
    "",
  ];

  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
