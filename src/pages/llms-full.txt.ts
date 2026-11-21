import type { APIContext } from "astro";
import { getCollection } from "astro:content";
import { assertUniqueArticleSlugs } from "../lib/feed";

const SUMMARY =
  "Personal site of Vid Luther (Vidyut Luther) — software engineer with 30+ years of experience, now focused on AI-assisted development and agentic coding. Long-form technical articles and side projects. This file concatenates the full text of the site for non-browsing LLMs.";

export async function GET(context: APIContext) {
  const site = context.site ?? new URL("https://luther.io");
  const url = (path: string) => new URL(path, site).href;

  const [localArticles, microblogPosts, rawProjects, pages] = await Promise.all([
    getCollection("articles"),
    getCollection("microblogPosts"),
    getCollection("projects"),
    getCollection("pages"),
  ]);

  assertUniqueArticleSlugs(
    localArticles.map((a) => a.id),
    microblogPosts.map((p) => p.id),
  );

  const articles = [
    ...localArticles.map((a) => ({
      id: a.id,
      title: a.data.title,
      publishDate: a.data.publishDate,
      body: a.body ?? "",
    })),
    ...microblogPosts.map((p) => ({
      id: p.id,
      title: p.data.title,
      publishDate: p.data.publishDate,
      body: p.data.plainText || p.data.description,
    })),
  ].sort((a, b) => b.publishDate.valueOf() - a.publishDate.valueOf());

  const projects = [...rawProjects].sort(
    (a, b) => b.data.publishDate.valueOf() - a.data.publishDate.valueOf(),
  );
  const about = pages.find((p) => p.id === "about");

  const parts: string[] = ["# Vid Luther", "", `> ${SUMMARY}`, ""];

  parts.push("# Articles", "");
  for (const a of articles) {
    parts.push(`## ${a.title}`, url(`articles/${a.id}/`), "", a.body, "", "---", "");
  }

  parts.push("# Projects", "");
  for (const p of projects) {
    parts.push(`## ${p.data.title}`, url(`projects/${p.id}/`), "", p.body ?? "", "", "---", "");
  }

  if (about) {
    parts.push("# About", "", `## ${about.data.title}`, url("about/"), "", about.body ?? "", "");
  }

  return new Response(parts.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
