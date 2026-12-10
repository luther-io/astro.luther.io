import { readFile } from "node:fs/promises";
import { join } from "node:path";

interface OgFonts {
  archivoRegular: ArrayBuffer;
  archivoSemiBold: ArrayBuffer;
  archivoExtraBold: ArrayBuffer;
  sourceSerifRegular: ArrayBuffer;
  sourceSerifSemiBold: ArrayBuffer;
}

let fontsCache: OgFonts | null = null;

export async function loadFonts(): Promise<OgFonts> {
  if (fontsCache) return fontsCache;

  const fontsDir = join(process.cwd(), "src/lib/fonts");
  const [
    archivoRegular,
    archivoSemiBold,
    archivoExtraBold,
    sourceSerifRegular,
    sourceSerifSemiBold,
  ] = await Promise.all([
    readFile(join(fontsDir, "archivo-latin-400-normal.woff")),
    readFile(join(fontsDir, "archivo-latin-600-normal.woff")),
    readFile(join(fontsDir, "archivo-latin-800-normal.woff")),
    readFile(
      new URL(
        import.meta
          .resolve("@fontsource/source-serif-4/files/source-serif-4-latin-400-normal.woff"),
      ),
    ),
    readFile(
      new URL(
        import.meta
          .resolve("@fontsource/source-serif-4/files/source-serif-4-latin-600-normal.woff"),
      ),
    ),
  ]);

  fontsCache = {
    archivoRegular: archivoRegular.buffer as ArrayBuffer,
    archivoSemiBold: archivoSemiBold.buffer as ArrayBuffer,
    archivoExtraBold: archivoExtraBold.buffer as ArrayBuffer,
    sourceSerifRegular: Uint8Array.from(sourceSerifRegular).buffer,
    sourceSerifSemiBold: Uint8Array.from(sourceSerifSemiBold).buffer,
  };

  return fontsCache;
}
