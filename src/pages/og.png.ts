import { generateProfileOgImage } from "../lib/og";

export async function GET() {
  const buffer = await generateProfileOgImage({
    name: "Vidyut Luther",
    category: "Articles & Links",
    tagline: "Thoughts on AI, Agentic Engineering, and other random things.",
  });

  return new Response(buffer, { headers: { "Content-Type": "image/png" } });
}
