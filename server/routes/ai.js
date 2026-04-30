import express from 'express';
import multer from 'multer';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { requireCustomer } from '../middleware/auth.js';
import Product from '../models/Product.js';
import { dedupeProductDocsLean } from '../lib/productDedupe.js';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(jpeg|png|webp|gif)$/i.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Please upload a JPG, PNG, WebP, or GIF image.'));
    }
  }
});

function uploadSingle(req, res, next) {
  upload.single('image')(req, res, (err) => {
    if (!err) return next();
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Image too large — maximum size is 5 MB.'
        : err.message || 'Image upload failed.';
    return res.status(400).json({ message });
  });
}

function parseGeminiJson(text) {
  const cleaned = text
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();

  return JSON.parse(cleaned);
}

router.post('/pairing', requireCustomer, async (req, res) => {
  const food = String(req.body.food || '').trim();

  if (food.length < 2) {
    return res.status(400).json({ message: 'Tell us what food you want to pair.' });
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({ message: 'AI pairing is not configured yet. Add GEMINI_API_KEY to the server environment.' });
  }

  const productsRaw = await Product.find({ isActive: true, stockQty: { $gt: 0 } })
    .sort({ isDeal: -1, name: 1 })
    .limit(450)
    .select('name brand category subcategory size price stockQty imageUrl origin abv')
    .lean();

  const products = dedupeProductDocsLean(productsRaw).slice(0, 120);

  if (!products.length) {
    return res.json({ recommendations: [], message: 'No in-stock products are available for pairing right now.' });
  }

  const inventory = products.map((product) => ({
    id: String(product._id),
    name: product.name,
    brand: product.brand,
    category: product.category,
    subcategory: product.subcategory,
    size: product.size,
    price: product.price,
    origin: product.origin,
    abv: product.abv
  }));

  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });
  const prompt = `
You are the Bit & Bottle Liquors pairing assistant for customers age 21+.
The customer is eating: "${food}".

Recommend 3 to 5 drinks using ONLY products from this inventory JSON.
Do not invent products, brands, IDs, prices, or categories.
If the inventory has no reasonable match, return an empty recommendations array.

Return JSON only in this exact shape:
{
  "recommendations": [
    {
      "productId": "inventory id",
      "reason": "short pairing reason",
      "flavorNote": "short flavor note",
      "confidence": "High|Medium|Low"
    }
  ]
}

Inventory:
${JSON.stringify(inventory)}
`;

  try {
    const result = await model.generateContent(prompt);
    const text = result.response.text();
    const parsed = parseGeminiJson(text);
    const allowed = new Map(products.map((product) => [String(product._id), product]));
    const seen = new Set();

    const recommendations = (parsed.recommendations || [])
      .filter((item) => allowed.has(String(item.productId)) && !seen.has(String(item.productId)))
      .slice(0, 5)
      .map((item) => {
        seen.add(String(item.productId));
        return {
          product: allowed.get(String(item.productId)),
          reason: String(item.reason || 'Pairs well with your food choice.'),
          flavorNote: String(item.flavorNote || ''),
          confidence: ['High', 'Medium', 'Low'].includes(item.confidence) ? item.confidence : 'Medium'
        };
      });

    return res.json({ recommendations });
  } catch (error) {
    console.error('Gemini pairing failed:', error);
    return res.status(502).json({ message: 'AI pairing is temporarily unavailable. Please try again.' });
  }
});

/**
 * Vision: customer uploads a photo of a bottle/can; Gemini matches against
 * in-stock inventory by product id. If nothing matches, suggest request fields.
 */
router.post('/find-by-image', requireCustomer, uploadSingle, async (req, res) => {
  if (!req.file?.buffer?.length) {
    return res.status(400).json({ message: 'Please attach an image file.' });
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({ message: 'AI image search is not configured yet. Add GEMINI_API_KEY to the server environment.' });
  }

  const productsRaw = await Product.find({ isActive: true, stockQty: { $gt: 0 } })
    .sort({ isDeal: -1, name: 1 })
    .limit(650)
    .select('name brand category subcategory size price stockQty imageUrl origin abv')
    .lean();

  const products = dedupeProductDocsLean(productsRaw).slice(0, 220);

  if (!products.length) {
    return res.json({
      detectedNotes: 'No in-stock products are available to match against right now.',
      matches: [],
      suggestedRequest: null
    });
  }

  const inventory = products.map((product) => ({
    id: String(product._id),
    name: product.name,
    brand: product.brand,
    category: product.category,
    subcategory: product.subcategory,
    size: product.size,
    price: product.price
  }));

  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

  const prompt = `
You analyze photos for Bit & Bottle Liquors (customers 21+). The image shows a bottled or canned alcoholic beverage.

Step 1: Describe briefly what label or packaging text you see (brand, variant, size).
Step 2: Pick the closest matches from OUR inventory ONLY, using EXACT ids from the JSON.
Do NOT invent product ids or names.

If the image does not clearly show a beverage product or is unreadable:
- Explain in detectedNotes
- Leave matches empty and suggestedRequest null.

If something is visible but NONE of inventory matches reasonably:
- Leave matches empty (or Low confidence matches only when truly uncertain)
- Put your best readable guess in suggestedRequest so staff can order it.

Return JSON ONLY, no markdown, in this shape:
{
  "detectedNotes": "string",
  "matches": [
    { "productId": "inventory id exactly", "confidence": "High|Medium|Low", "reason": "why this SKU matches label/packaging" }
  ],
  "suggestedRequest": null
}

OR suggestedRequest shape when not in inventory or image shows another product entirely:
{
  "itemName": "string",
  "brand": "string or empty",
  "size": "string or empty",
  "category": "Wine|Spirits|Beer|Other"
}

Maximum 5 matches.

Inventory (${inventory.length} items):
${JSON.stringify(inventory)}
`;

  const mime = req.file.mimetype || 'image/jpeg';
  try {
    const imagePart = {
      inlineData: {
        mimeType: mime,
        data: req.file.buffer.toString('base64')
      }
    };

    const result = await model.generateContent([{ text: prompt }, imagePart]);
    let parsed;
    try {
      parsed = parseGeminiJson(result.response.text());
    } catch (parseErr) {
      console.error('Gemini find-by-image JSON parse:', parseErr);
      return res.status(502).json({ message: 'Could not read AI analysis. Try a clearer photo or try again.' });
    }
    const allowed = new Map(products.map((product) => [String(product._id), product]));

    const matched = [];
    const seen = new Set();
    for (const item of parsed.matches || []) {
      const pid = String(item.productId || '');
      if (!allowed.has(pid) || seen.has(pid)) continue;
      seen.add(pid);
      matched.push({
        product: allowed.get(pid),
        reason: String(item.reason || 'Appears similar to items in stock.'),
        confidence: ['High', 'Medium', 'Low'].includes(item.confidence) ? item.confidence : 'Medium'
      });
      if (matched.length >= 5) break;
    }

    let suggestedRequest =
      matched.length > 0
        ? null
        : sanitizeSuggested(parsed.suggestedRequest, parsed.detectedNotes);

    return res.json({
      detectedNotes: String(parsed.detectedNotes || 'Thanks for uploading a photo — we scanned it against our shelves.'),
      matches: matched,
      suggestedRequest
    });
  } catch (error) {
    console.error('Gemini find-by-image failed:', error);
    return res.status(502).json({ message: 'AI image search failed. Try a clearer photo or try again shortly.' });
  }
});

function sanitizeSuggested(raw, fallbackNotes = '') {
  if (!raw || typeof raw !== 'object') {
    const itemName = summarizeFromNotes(String(fallbackNotes || ''));
    return itemName
      ? { itemName, brand: '', size: '', category: 'Spirits', source: 'inferred_from_notes' }
      : null;
  }

  const itemName = String(raw.itemName || '').trim();
  const brand = String(raw.brand || '').trim();
  const size = String(raw.size || '').trim();
  const cat = raw.category;

  let category = 'Other';
  if (cat === 'Wine' || cat === 'Spirits' || cat === 'Beer' || cat === 'Other') {
    category = cat;
  }

  const finalItem = itemName || summarizeFromNotes(fallbackNotes) || 'Requested product from photo';
  return {
    itemName: finalItem,
    brand,
    size,
    category,
    source: 'model'
  };
}

function summarizeFromNotes(notes) {
  const first = notes.split(/[.;\n]/)[0]?.trim();
  if (first && first.length > 2 && first.length < 120) return first;
  return '';
}

export default router;
