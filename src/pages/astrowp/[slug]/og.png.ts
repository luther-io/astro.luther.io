import sharp from 'sharp';

interface WPPost {
  slug: string;
  title: {
    rendered: string;
  };
  excerpt: {
    rendered: string;
  };
}

interface AstroParams {
  params: {
    slug: string;
  };
}

export async function GET({ params }: AstroParams) {
  const { slug } = params;
  const WP_POST_URL = `${import.meta.env.PUBLIC_WP_API_URL}/posts?slug=${slug}`;
  
  const res = await fetch(WP_POST_URL);
  const [post] = (await res.json()) as WPPost[];

  if (!post) {
    return new Response('Post not found', { status: 404 });
  }

  const svg = `
    <svg width="1200" height="600" xmlns="http://www.w3.org/2000/svg">
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;700&amp;display=swap');
        .title { fill: #fff; font-size: 48px; font-weight: bold; font-family: 'Inter', sans-serif; }
        .description { fill: #aaa; font-size: 24px; font-family: 'Inter', sans-serif; }
        .author { fill: #4299E1; font-size: 30px; font-family: 'Inter', sans-serif; }
        .divider { fill: #fff; font-size: 30px; font-family: 'Inter', sans-serif; }
        .category { fill: #fff; font-size: 30px; font-family: 'Inter', sans-serif; }
      </style>
      <rect width="1200" height="600" fill="#000000"/>
      <text x="60" y="100" class="title">${post.title.rendered}</text>
      <text x="60" y="160" class="description">${post.excerpt.rendered.replace(/<[^>]*>?/gm, '').slice(0, 100)}...</text>
      <g transform="translate(1140, 560)">
        <text x="0" y="0" text-anchor="end" class="author">Vid Luther</text>
        <text x="-140" y="0" text-anchor="end" class="divider">|</text>
        <text x="-160" y="0" text-anchor="end" class="category">AstroWP</text>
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
  const WP_API_URL = `${import.meta.env.PUBLIC_WP_API_URL}/posts`;
  const data = await fetch(WP_API_URL);
  const posts = (await data.json()) as WPPost[];
  return posts.map((post: WPPost) => ({
    params: { slug: post.slug },
  }));
}