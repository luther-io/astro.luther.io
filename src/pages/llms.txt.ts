import type { APIContext } from "astro";
import { getCollection } from "astro:content";
import { assertUniqueArticleSlugs } from "../lib/feed";

const SUMMARY =
  "Personal site of Vid Luther (Vidyut Luther) — software engineer with 30+ years of experience, now focused on AI-assisted development and agentic coding. Long-form technical articles and side projects.";

export async function GET(context: APIContext) {
  const site = context.site ?? new URL("https://luther.io");
  const url = (path: string) => new URL(path, site).href;

  const [localArticles, microblogPosts, rawProjects] = await Promise.all([
    getCollection("articles"),
    getCollection("microblogPosts"),
    getCollection("projects"),
  ]);

  assertUniqueArticleSlugs(
    localArticles.map((a) => a.id),
    microblogPosts.map((p) => p.id),
  );

  const articles = [
    ...localArticles.map((a) => ({
      id: a.id,
      title: a.data.title,
      description: a.data.description,
      publishDate: a.data.publishDate,
    })),
    ...microblogPosts.map((p) => ({
      id: p.id,
      title: p.data.title,
      description: p.data.description,
      publishDate: p.data.publishDate,
    })),
  ].sort((a, b) => b.publishDate.valueOf() - a.publishDate.valueOf());

  const projects = [...rawProjects].sort(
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
    ...articles.map((a) => `- [${a.title}](${url(`articles/${a.id}/`)}) — ${a.description}`),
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
