import { getCollection } from "astro:content";
import { generateOgImage } from "../../lib/og";

export async function GET() {
  const projects = await getCollection("projects");
  const buffer = await generateOgImage({
    title: "Projects",
    description: `${projects.length} things I'm tinkering with, building, and experimenting on.`,
    category: "luther.io",
  });
  return new Response(buffer, { headers: { "Content-Type": "image/png" } });
}
