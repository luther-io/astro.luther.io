import { getCollection } from "astro:content";
import { generateOgImage } from "../../lib/og";

export async function GET() {
  const links = await getCollection("links");
  const buffer = await generateOgImage({
    title: "Links",
    description: "Stuff I found on the internet and made me go Hmmm...",
    category: "luther.io/links",
    count: { value: String(links.length), label: "Links" },
  });
  return new Response(buffer, { headers: { "Content-Type": "image/png" } });
}
