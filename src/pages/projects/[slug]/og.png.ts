import { getCollection, type CollectionEntry } from 'astro:content';
import sharp from 'sharp';

interface Props {
  params: { slug: string };
  props: { post: CollectionEntry<'projects'> };
}

export async function GET({ props }: Props) {
  const { post } = props;

  const width = 1200;
  const height = 600;

  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <style>
        .title { fill: #ffffff; font-size: 48px; font-weight: bold; font-family: Arial, sans-serif; }
        .author { fill: #4299E1; font-size: 24px; font-family: Arial, sans-serif; }
        .divider { fill: #ffffff; font-size: 24px; font-family: Arial, sans-serif; }
        .category { fill: #ffffff; font-size: 24px; font-family: Arial, sans-serif; }
      </style>
      <rect width="100%" height="100%" fill="#000000"/>
      <rect width="1160" height="560" x="20" y="20" fill="#111111" rx="10" ry="10" stroke="#333333" stroke-width="2"/>
      <text x="60" y="100" class="title">${post.data.title}</text>
      <text x="${width - 60}" y="${height - 60}" text-anchor="end" class="author">Vid Luther</text>
      <text x="${width - 200}" y="${height - 60}" text-anchor="end" class="divider">|</text>
      <text x="${width - 60}" y="${height - 60}" text-anchor="end" class="category">Articles</text>
    </svg>
  `;

  const pngBuffer = await sharp(Buffer.from(svg))
    .png()
    .toBuffer();

  return new Response(pngBuffer, {
    headers: { 'Content-Type': 'image/png' },
  });
}

export async function getStaticPaths() {
  const articles = await getCollection('articles');
  return articles.map((post) => ({
    params: { slug: post.slug },
    props: { post },
  }));
}