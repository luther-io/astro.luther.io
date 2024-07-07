import { getCollection, type CollectionEntry } from 'astro:content';
import sharp from 'sharp';

interface Props {
  params: { slug: string };
  props: { post: CollectionEntry<'articles'> };
}

export async function GET({ props }: Props) {
  const { post } = props;

  const svg = `
    <svg width="1200" height="600" xmlns="http://www.w3.org/2000/svg">
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;700&amp;display=swap');
        .title { fill: #fff; font-size: 34px; font-weight: bold; font-family: 'Inter', sans-serif; }
        .description { fill: #aaa; font-size: 24px; font-family: 'Inter', sans-serif; }
        .author { fill: #4299E1; font-size: 25px; font-family: 'Inter', sans-serif; }
        .divider { fill: #fff; font-size: 25px; font-family: 'Inter', sans-serif; }
        .category { fill: #fff; font-size: 25px; font-family: 'Inter', sans-serif; }
      </style>
      <rect width="1200" height="600" fill="#000000"/>
      <text x="60" y="100" class="title">${post.data.title}</text>
      <text x="60" y="160" class="description">${post.data.description || ''}</text>
      <g transform="translate(1140, 560)">
        <text x="0" y="0" text-anchor="end" class="author">Vid Luther</text>
        <text x="-140" y="0" text-anchor="end" class="divider">|</text>
        <text x="-160" y="0" text-anchor="end" class="category">Articles</text>
      </g>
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