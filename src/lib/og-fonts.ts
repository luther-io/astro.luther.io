import { readFile } from "node:fs/promises";
import { join } from "node:path";

interface OgFonts {
  archivoRegular: ArrayBuffer;
  archivoSemiBold: ArrayBuffer;
  archivoExtraBold: ArrayBuffer;
}

let fontsCache: OgFonts | null = null;

export async function loadFonts(): Promise<OgFonts> {
  if (fontsCache) return fontsCache;

  const fontsDir = join(process.cwd(), "src/lib/fonts");
  const [archivoRegular, archivoSemiBold, archivoExtraBold] = await Promise.all([
    readFile(join(fontsDir, "archivo-latin-400-normal.woff")),
    readFile(join(fontsDir, "archivo-latin-600-normal.woff")),
    readFile(join(fontsDir, "archivo-latin-800-normal.woff")),
  ]);

  fontsCache = {
    archivoRegular: archivoRegular.buffer as ArrayBuffer,
    archivoSemiBold: archivoSemiBold.buffer as ArrayBuffer,
    archivoExtraBold: archivoExtraBold.buffer as ArrayBuffer,
  };

  return fontsCache;
}
