interface PhotoBox {
  /** CSS `width`: reserves the photo's space before the file arrives. */
  width: string;
  /** About the same width for `sizes`. Safari ignores min(), max() and clamp() there. */
  sizes: string;
}

interface PhotoShape {
  width?: number | undefined;
  height?: number | undefined;
  srcset?: string | undefined;
}

/** The page column stops growing here, leaving the main photo about this wide. */
const COLUMN = { from: 1180, photo: 1020 };
const HERO_WIDTH = `(min-width: ${COLUMN.from}px) ${COLUMN.photo}px, calc(88vw - 16px)`;

function ratioOf({ width, height }: PhotoShape): number | undefined {
  return width && height ? Number((width / height).toFixed(4)) : undefined;
}

/** A photo without resized versions is never enlarged past its own width. */
const ownWidth = (photo: PhotoShape): string => (photo.srcset ? "" : `, ${photo.width}px`);

/** Matches windows wide enough that the photo's height limit decides its width. */
const limitedByHeight = (aspect: number): string =>
  `(min-aspect-ratio: ${Math.round(aspect * 1000)}/1000)`;

/** The main photo fills its frame, up to 70% of the window's height. */
export function heroBox(photo: PhotoShape): PhotoBox {
  const ratio = ratioOf(photo);
  if (!ratio) return { width: "", sizes: HERO_WIDTH };
  const tall = Math.ceil(COLUMN.photo / (0.7 * ratio));
  return {
    width: `min(100%, 70vh * ${ratio}${ownWidth(photo)})`,
    sizes: [
      `(min-width: ${COLUMN.from}px) and (min-height: ${tall}px) ${COLUMN.photo}px`,
      `${limitedByHeight((0.7 * ratio) / 0.84)} calc(70vh * ${ratio})`,
      HERO_WIDTH,
    ].join(", "),
  };
}

/** The enlarged photo fills the window, up to 90% of its width and 82% of its height. */
export function dialogBox(photo: PhotoShape): PhotoBox {
  const ratio = ratioOf(photo);
  if (!ratio) return { width: "", sizes: "90vw" };
  return {
    width: `min(90vw, 82vh * ${ratio}${ownWidth(photo)})`,
    sizes: `${limitedByHeight((0.82 * ratio) / 0.9)} calc(82vh * ${ratio}), 90vw`,
  };
}
