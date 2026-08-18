export const prerender = true;

import { getEntry } from "astro:content";
import { generateOgImage } from "../../lib/og";

export async function GET() {
  const entry = await getEntry("pages", "about");
  const buffer = await generateOgImage({
    title: "About Vidyut Luther",
    description: entry?.data.description,
    category: "luther.io/about",
  });
  return new Response(buffer, { headers: { "Content-Type": "image/png" } });
}
