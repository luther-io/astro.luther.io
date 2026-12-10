import { getCollection } from "astro:content";
import { ogImageResponse } from "../../lib/og";
import { projects } from "../../shared/sections";

export async function GET(): Promise<Response> {
  const entries = await getCollection("projects");
  return ogImageResponse({
    title: projects.heading,
    description: projects.blurb,
    category: projects.cardKicker,
    count: { value: entries.length, label: projects.countLabel ?? projects.heading },
    tone: "book",
  });
}
