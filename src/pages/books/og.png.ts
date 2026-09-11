import { generateOgImage } from "../../lib/og";

export async function GET(): Promise<Response> {
  const buffer = await generateOgImage({
    title: "Books",
    description: "What I'm reading, what I've read, and what's next.",
    category: "luther.io/books",
  });
  return new Response(buffer, { headers: { "Content-Type": "image/png" } });
}
