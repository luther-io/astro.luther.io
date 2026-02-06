import { readFile } from "node:fs/promises";
import { join } from "node:path";

let fontsCache: { regular: ArrayBuffer; bold: ArrayBuffer } | null = null;

export async function loadFonts() {
  if (fontsCache) return fontsCache;

  const fontsDir = join(process.cwd(), "src/lib/fonts");
  const [regular, bold] = await Promise.all([
    readFile(join(fontsDir, "inter-regular.ttf")),
    readFile(join(fontsDir, "inter-bold.ttf")),
  ]);

  fontsCache = {
    regular: regular.buffer as ArrayBuffer,
    bold: bold.buffer as ArrayBuffer,
  };

  return fontsCache;
}
