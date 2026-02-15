import { readFile } from "node:fs/promises";
import { join } from "node:path";

interface OgFonts {
  jetbrainsMonoRegular: ArrayBuffer;
  jetbrainsMonoBold: ArrayBuffer;
  sourceSerifRegular: ArrayBuffer;
  sourceSerifBold: ArrayBuffer;
}

let fontsCache: OgFonts | null = null;

export async function loadFonts(): Promise<OgFonts> {
  if (fontsCache) return fontsCache;

  const fontsDir = join(process.cwd(), "src/lib/fonts");
  const [jetbrainsMonoRegular, jetbrainsMonoBold, sourceSerifRegular, sourceSerifBold] =
    await Promise.all([
      readFile(join(fontsDir, "jetbrains-mono-regular.ttf")),
      readFile(join(fontsDir, "jetbrains-mono-bold.ttf")),
      readFile(join(fontsDir, "source-serif-4-regular.ttf")),
      readFile(join(fontsDir, "source-serif-4-bold.ttf")),
    ]);

  fontsCache = {
    jetbrainsMonoRegular: jetbrainsMonoRegular.buffer as ArrayBuffer,
    jetbrainsMonoBold: jetbrainsMonoBold.buffer as ArrayBuffer,
    sourceSerifRegular: sourceSerifRegular.buffer as ArrayBuffer,
    sourceSerifBold: sourceSerifBold.buffer as ArrayBuffer,
  };

  return fontsCache;
}
