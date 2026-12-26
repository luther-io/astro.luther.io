import type { MicropubMediaAsset, MicropubMediaExif } from "@luther-io/astro-micropub-loader";

function buildVariantSrcset(variants: MicropubMediaAsset["variants"]): string | undefined {
  if (!variants) return undefined;
  const uniqueByWidth = new Map<number, string>();
  for (const entry of Object.values(variants)) {
    if (entry && entry.width > 0 && !uniqueByWidth.has(entry.width)) {
      uniqueByWidth.set(entry.width, entry.url);
    }
  }
  if (uniqueByWidth.size === 0) return undefined;
  return [...uniqueByWidth.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([width, url]) => `${url} ${width}w`)
    .join(", ");
}

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export interface CmsPhotoExifView {
  camera?: string | undefined;
  settings?: string | undefined;
  capturedDisplay?: string | undefined;
}

export interface CmsPhotoFrame {
  src: string;
  alt: string;
  fullSrc?: string | undefined;
  thumbSrc?: string | undefined;
  srcset?: string | undefined;
  width?: number | undefined;
  height?: number | undefined;
  exif?: CmsPhotoExifView | undefined;
  location?: { place: string; attribution: string } | undefined;
}

export function formatCaptureLocalWallClock(
  capturedAt: string | undefined,
  tzOffset: string | undefined,
): string | undefined {
  if (!capturedAt) return undefined;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(capturedAt.trim());
  if (!match) return undefined;
  const year = match[1]!;
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour = match[4]!;
  const minute = match[5]!;
  const monthName = SHORT_MONTHS[monthIdx];
  if (!monthName || day < 1 || day > 31) return undefined;
  const suffix = tzOffset ? "" : " (camera time)";
  return `${day} ${monthName} ${year}, ${hour}:${minute}${suffix}`;
}

export function presentPhotoExif(
  exif: MicropubMediaExif | null | undefined,
): CmsPhotoExifView | undefined {
  if (!exif) return undefined;
  const make = exif.make?.trim();
  const model = exif.model?.trim();
  const bodyName =
    make && model
      ? model.toLowerCase().startsWith(make.toLowerCase())
        ? model
        : `${make} ${model}`
      : (model ?? make);
  const cameraParts = [bodyName, exif.lens?.trim()].filter((part): part is string => Boolean(part));
  const camera = cameraParts.length > 0 ? cameraParts.join(" · ") : undefined;

  const settingParts = [
    exif.focalLengthMm !== undefined ? `${exif.focalLengthMm} mm` : undefined,
    exif.aperture !== undefined ? `ƒ/${exif.aperture}` : undefined,
    exif.shutterSpeed ? `${exif.shutterSpeed} s` : undefined,
    exif.iso !== undefined ? `ISO ${exif.iso}` : undefined,
  ].filter((part): part is string => Boolean(part));
  const settings = settingParts.length > 0 ? settingParts.join(" · ") : undefined;

  const capturedDisplay = formatCaptureLocalWallClock(exif.capturedAt, exif.tzOffset);
  if (!camera && !settings && !capturedDisplay) return undefined;
  return { camera, settings, capturedDisplay };
}

export function presentPhotoFrame(
  rawUrl: string,
  alt: string,
  asset: MicropubMediaAsset | undefined,
): CmsPhotoFrame {
  if (!asset) {
    return { src: rawUrl, alt };
  }
  const variants = asset.variants;
  const src = variants?.["960"]?.url ?? variants?.["1600"]?.url ?? variants?.["480"]?.url ?? rawUrl;
  const fullSrc = variants?.["1600"]?.url ?? variants?.["960"]?.url ?? src;
  const thumbSrc = variants?.["480"]?.url ?? variants?.["960"]?.url ?? src;
  const srcset = buildVariantSrcset(variants);
  const location = asset.location;
  // The CMS can report a rotated photo's size sideways; the resized files are always upright.
  const shape = variants?.["1600"] ?? variants?.["960"] ?? variants?.["480"] ?? asset;
  return {
    src,
    alt,
    fullSrc,
    thumbSrc,
    srcset,
    width: shape.width ?? undefined,
    height: shape.height ?? undefined,
    exif: presentPhotoExif(asset.exif),
    location: location
      ? {
          place: [
            ...new Set([location.city, location.region, location.country].filter(Boolean)),
          ].join(", "),
          attribution: location.attribution,
        }
      : undefined,
  };
}
