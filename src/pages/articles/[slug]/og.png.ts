import { getCollection, type CollectionEntry } from 'astro:content';

interface Props {
  params: { slug: string };
  props: { post: CollectionEntry<'articles'> };
}

export async function GET({ props }: Props) {
  const { post } = props;

  const svg = `
    <svg width="1200" height="600" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#4299E1;stop-opacity:0.1" />
          <stop offset="100%" style="stop-color:#4299E1;stop-opacity:0.3" />
        </linearGradient>
      </defs>
      <rect width="1200" height="600" fill="url(#bg)"/>
      <rect width="1160" height="560" x="20" y="20" fill="white" rx="15" ry="15"/>
      <text x="60" y="100" font-family="Arial, sans-serif" font-size="40" font-weight="bold" fill="#333">${post.data.title}</text>
      <text x="1140" y="560" font-family="Arial, sans-serif" font-size="30" fill="#4299E1" text-anchor="end">Vid Luther</text>
      <text x="1050" y="560" font-family="Arial, sans-serif" font-size="30" fill="#333" text-anchor="end">|</text>
      <text x="1140" y="560" font-family="Arial, sans-serif" font-size="30" fill="#333" text-anchor="end">Articles</text>
    </svg>
  `;

  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml',
      'Cache-Control': 'public, max-age=31536000, immutable'
    }
  });
}

export async function getStaticPaths() {
  const articles = await getCollection('articles');
  return articles.map((post) => ({
    params: { slug: post.slug },
    props: { post },
  }));
}