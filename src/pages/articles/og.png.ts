import { getCollection } from "astro:content";
import { generateOgImage } from "../../lib/og";

export async function GET() {
  const articles = await getCollection("articles");
  const buffer = await generateOgImage({
    title: "Articles & Links",
    description: "One stream, newest first.",
    category: "luther.io/articles",
    count: { value: String(articles.length), label: "Articles" },
  });
  return new Response(buffer, { headers: { "Content-Type": "image/png" } });
}
