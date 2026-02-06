import { getCollection } from "astro:content";
import { generateOgImage } from "../../lib/og";

export async function GET() {
  const articles = await getCollection("articles");
  const buffer = await generateOgImage({
    title: "Articles",
    description: `${articles.length} posts about dev, infrastructure, and more.`,
    category: "luther.io",
  });
  return new Response(buffer, { headers: { "Content-Type": "image/png" } });
}
