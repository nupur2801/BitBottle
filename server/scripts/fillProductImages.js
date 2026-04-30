import 'dotenv/config';
import { connectDb } from '../config/db.js';
import Product from '../models/Product.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const imageLimit = Number(process.env.IMAGE_LIMIT) || 0;
const resetImages = process.env.IMAGE_RESET === 'true';
const requestTimeoutMs = 7000;

function cleanUrl(raw) {
  if (!raw) return '';
  return raw
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&')
    .replaceAll('\\/', '/')
    .replaceAll('\\u002f', '/')
    .trim();
}

function extractImageUrls(html) {
  const urls = new Set();
  const patterns = [
    /"murl":"(https?:\/\/[^"]+)"/g,
    /murl&quot;:&quot;(https?:\/\/.*?)(?:&quot;|")/g
  ];

  for (const pattern of patterns) {
    for (const match of html.matchAll(pattern)) {
      const url = cleanUrl(match[1]);
      if (
        url &&
        isUsableImageUrl(url)
      ) {
        urls.add(url);
      }
    }
  }

  return [...urls];
}

function getSearchText(product) {
  if (product.imageSearchUrl) {
    try {
      const searchUrl = new URL(product.imageSearchUrl);
      const query = searchUrl.searchParams.get('q');
      if (query) return query;
    } catch {
      // Fall back to product fields below if the spreadsheet URL is not valid.
    }
  }

  return `${product.brand || ''} ${product.name} ${product.size || ''} ${product.container || ''} exact product photo`.trim();
}

function isUsableImageUrl(url) {
  const lower = url.toLowerCase();
  const blockedParts = [
    'bing.com',
    'google.com/search',
    'encrypted-tbn',
    'favicon',
    'sprite',
    'logo',
    'placeholder',
    'no-image',
    'noimage',
    'default-image'
  ];

  return (
    lower.startsWith('http') &&
    !blockedParts.some((part) => lower.includes(part)) &&
    !lower.endsWith('.svg') &&
    !lower.endsWith('.gif')
  );
}

async function findImage(product) {
  const query = encodeURIComponent(getSearchText(product));
  const url = `https://www.bing.com/images/search?q=${query}&qft=+filterui:photo-photo&first=1`;

  const response = await fetch(url, {
    headers: {
      'user-agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36'
    }
  });

  if (!response.ok) return '';
  const html = await response.text();
  const candidates = extractImageUrls(html).slice(0, 8);

  for (const candidate of candidates) {
    if (await isReachableImage(candidate)) return candidate;
  }

  return '';
}

async function isReachableImage(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), requestTimeoutMs);

  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
        'user-agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36'
      }
    });
    const contentType = response.headers.get('content-type') || '';
    return response.ok && contentType.toLowerCase().startsWith('image/');
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function run() {
  await connectDb();

  if (resetImages) {
    await Product.updateMany({}, { $set: { imageUrl: '' } });
  }

  await Product.updateMany(
    {
      $or: [
        { imageUrl: /google\.com\/search/i },
        { imageUrl: /bing\.com\/images\/search/i },
        { imageUrl: /encrypted-tbn/i }
      ]
    },
    { $set: { imageUrl: '' } }
  );

  const query = { $or: [{ imageUrl: '' }, { imageUrl: { $exists: false } }, { imageUrl: null }] };
  const productsQuery = Product.find(query)
    .sort({ itemId: 1, brand: 1, name: 1, size: 1 })
    .select('itemId sku name brand size container imageSearchUrl');

  if (imageLimit > 0) productsQuery.limit(imageLimit);

  const products = await productsQuery.lean();

  console.log(`Searching images for ${products.length} product rows...`);

  let updated = 0;
  for (const [index, product] of products.entries()) {
    const imageUrl = await findImage(product);
    if (imageUrl) {
      await Product.updateOne({ _id: product._id }, { imageUrl });
      updated += 1;
      console.log(`${index + 1}/${products.length} image saved: ${product.brand} ${product.name} ${product.size}`);
    } else {
      console.log(`${index + 1}/${products.length} no image found: ${product.brand} ${product.name} ${product.size}`);
    }
    await wait(350);
  }

  console.log(`Updated ${updated} product rows with image URLs.`);
  process.exit(0);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
