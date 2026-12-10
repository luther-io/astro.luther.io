import { getEntry } from "astro:content";
import { ogImageResponse } from "../../lib/og";

export async function GET(): Promise<Response> {
  const entry = await getEntry("pages", "about");
  return ogImageResponse({
    title: entry?.data.title ?? "About Vidyut Luther",
    description: entry?.data.description,
    category: "luther.io/about",
    tone: "book",
  });
}
