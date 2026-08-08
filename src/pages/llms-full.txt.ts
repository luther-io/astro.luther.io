import type { APIContext } from "astro";
import { getCollection } from "astro:content";

const SUMMARY =
  "Personal site of Vid Luther (Vidyut Luther) — software engineer with 30+ years of experience, now focused on AI-assisted development and agentic coding. Long-form technical articles, side projects, and a curated linkblog. This file concatenates the full text of the site for non-browsing LLMs.";

export async function GET(context: APIContext) {
  const site = context.site ?? new URL("https://luther.io");
  const url = (path: string) => new URL(path, site).href;

  const articles = (await getCollection("articles")).sort(
    (a, b) => b.data.publishDate.valueOf() - a.data.publishDate.valueOf(),
  );
  const projects = (await getCollection("projects")).sort(
    (a, b) => b.data.publishDate.valueOf() - a.data.publishDate.valueOf(),
  );
  const pages = await getCollection("pages");
  const about = pages.find((p) => p.id === "about");

  const parts: string[] = ["# Vid Luther", "", `> ${SUMMARY}`, ""];

  parts.push("# Articles", "");
  for (const a of articles) {
    parts.push(`## ${a.data.title}`, url(`articles/${a.id}/`), "", a.body ?? "", "", "---", "");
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
