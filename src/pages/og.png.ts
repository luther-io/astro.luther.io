import { readFileSync } from "node:fs";
import { join } from "node:path";
import { generateProfileOgImage } from "../lib/og";

export async function GET() {
  const jpg = readFileSync(join(process.cwd(), "public/assets/profile-og.jpg"));
  const avatarDataUri = `data:image/jpeg;base64,${jpg.toString("base64")}`;

  const buffer = await generateProfileOgImage({
    name: "Vid Luther",
    category: "Personal Site",
    tagline:
      "Software engineer, 30+ years. Writing on AI-assisted & agentic coding, plus a curated linkblog.",
    avatarDataUri,
  });

  return new Response(buffer, { headers: { "Content-Type": "image/png" } });
}
