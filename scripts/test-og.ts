// Photo share-card edge cases: bright and dark covers, and a cover that fails
// to load. Uses generated fixture images, so no network or content is needed.
//
//   node --test scripts/test-og.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { generatePhotoOgImage } from "../src/lib/og.ts";

const dataUrl = async (background: string): Promise<string> => {
  const png = await sharp({
    create: { width: 800, height: 600, channels: 3, background },
  })
    .png()
    .toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
};

test("the photo card stays 1200x630 on bright and dark covers", async () => {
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
  }
});

test("an unusable cover falls back to the text card", async () => {
  const png = await generatePhotoOgImage({
    title: "Red Fort, New Delhi",
    description: "4 photos · Dec 9, 2026",
    category: "Photo",
    photos: ["http://127.0.0.1:1/missing.png"],
  });
  assert.equal((await sharp(png).metadata()).width, 1200);
});
