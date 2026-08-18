import { generateProfileOgImage } from "../lib/og";

export async function GET() {
  const buffer = await generateProfileOgImage({
    name: "Vid Luther",
    category: "Writing & Links · Hyderabad, India",
    tagline:
      "Software engineer, 30+ years. Writing on AI-assisted & agentic coding, plus a curated linkblog.",
  });

  return new Response(buffer, { headers: { "Content-Type": "image/png" } });
}
