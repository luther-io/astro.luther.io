import { generateProfileOgImage } from "../lib/og";

export async function GET() {
  const buffer = await generateProfileOgImage({
    name: "Vidyut Luther",
    category: "Articles & Links",
    tagline:
      "Software engineer, 30+ years. Writing on AI-assisted & agentic coding, plus a curated linkblog.",
  });

  return new Response(buffer, { headers: { "Content-Type": "image/png" } });
}
