import { getCollection, type CollectionEntry } from 'astro:content';
import sharp from 'sharp';

interface Props {
  params: { slug: string };
  props: { post: CollectionEntry<'articles'> };
}

export async function GET({ props }: Props) {
  const { post } = props;

  const width = 1200;
  const height = 600;

  const svg = `
    <svg width="${width}" height="${height}">
      <style>
        .title { fill: #000; font-size: 38px; font-weight: bold; }
        .author { fill: #4299E1; font-size: 30px; }
        .divider { fill: #000; font-size: 30px; }
        .category { fill: #000; font-size: 30px; }
      </style>
      <rect width="100%" height="100%" fill="#fff"/>
      <text x="40" y="80" class="title">${post.data.title}</text>
      <text x="${width - 40}" y="${height - 40}" text-anchor="end" class="author">Vid Luther</text>
      <text x="${width - 130}" y="${height - 40}" text-anchor="end" class="divider">|</text>
      <text x="${width - 40}" y="${height - 40}" text-anchor="end" class="category">Articles</text>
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