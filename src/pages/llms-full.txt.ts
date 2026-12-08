import type { APIContext } from "astro";
import { getCollection } from "astro:content";
import { getWritingIndex } from "../lib/writing-index";

const SUMMARY =
  "Personal site of Vid Luther (Vidyut Luther) — software engineer with 30+ years of experience, now focused on AI-assisted development and agentic coding. Long-form technical articles and side projects. This file concatenates the full text of the site for non-browsing LLMs.";

export async function GET(context: APIContext) {
  const site = context.site ?? new URL("https://luther.io");
  const url = (path: string) => new URL(path, site).href;

  const [entries, pages] = await Promise.all([getWritingIndex(), getCollection("pages")]);
  const about = pages.find((p) => p.id === "about");

  const parts: string[] = ["# Vid Luther", "", `> ${SUMMARY}`, ""];

  for (const heading of ["Writing", "Projects"]) {
    parts.push(`# ${heading}`, "");
    for (const entry of entries.filter(
      (e) => (e.kind === "project") === (heading === "Projects"),
    )) {
      parts.push(`## ${entry.title}`, url(entry.href), "", entry.body, "", "---", "");
    }
  }

  if (about) {
    parts.push("# About", "", `## ${about.data.title}`, url("about/"), "", about.body ?? "", "");
  }

  return new Response(parts.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
