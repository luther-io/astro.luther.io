import { generateOgImage } from "../../lib/og";

export async function GET() {
  const buffer = await generateOgImage({
    title: "Blogroll",
    description: "Blogs I follow and posts I found interesting.",
    category: "luther.io",
  });
  return new Response(buffer, { headers: { "Content-Type": "image/png" } });
}
