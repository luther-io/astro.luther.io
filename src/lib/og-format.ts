/**
 * The wire format of an OG card.
 *
 * Separate from `og.ts` so `MetaData.astro` can declare the dimensions it advertises
 * without pulling satori and sharp into every page's module graph.
 */
export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;
export const OG_IMAGE_CONTENT_TYPE = "image/png";
