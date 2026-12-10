// Photo share-card edge cases: bright and dark covers, and a cover that fails
// to load. Uses generated fixture images, so no network or content is needed.
//
//   node --test scripts/test-og.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { generateOgImage, generatePhotoOgImage } from "../src/lib/og.ts";

const dataUrl = async (background: string): Promise<string> => {
  const png = await sharp({
    create: { width: 800, height: 600, channels: 3, background },
  })
    .png()
    .toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
};

test("photo cards stay 1200x630 and keep the text legible on bright and dark covers", async () => {
  for (const background of ["#ffffff", "#0a0a0a"]) {
    const png = await generatePhotoOgImage({
      title: "Red Fort, New Delhi",
      description: "4 photos · Dec 9, 2026",
      category: "Photo",
      photos: [await dataUrl(background)],
    });
    const { width, height, format } = await sharp(png).metadata();
    assert.equal(format, "png");
    assert.equal(width, 1200);
    assert.equal(height, 630);

    const { data, info } = await sharp(png)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    // On a solid cover the left edge samples the same backdrop as the text,
    // but never crosses glyphs. Keep even the lighter small text above 4.5:1.
    for (let row = 0; row < info.height; row++) {
      assert.ok(data[row * info.width * info.channels] <= 105, `light backdrop at row ${row}`);
    }
  }
});

test("an unusable cover falls back to the text card", async () => {
  const card = {
    title: "Red Fort, New Delhi",
    description: "4 photos · Dec 9, 2026",
    category: "Photo",
  };
  const png = await generatePhotoOgImage({ ...card, photos: ["data:text/plain,not-a-photo"] });
  assert.deepEqual(png, await generateOgImage({ ...card, titleSize: 62 }));
});
