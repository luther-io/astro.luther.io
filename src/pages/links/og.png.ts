import { getCollection } from "astro:content";
import { ogImageResponse } from "../../lib/og";
import { links } from "../../shared/sections";

export async function GET(): Promise<Response> {
  const entries = await getCollection("links");
  return ogImageResponse({
    title: links.heading,
    description: links.blurb,
    category: links.cardKicker,
    count: { value: entries.length, label: links.countLabel ?? links.heading },
  });
}
