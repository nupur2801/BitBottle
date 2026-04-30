import 'dotenv/config';
import { connectDb } from '../config/db.js';
import Product from '../models/Product.js';
import { dedupeKeyFromProduct } from '../lib/productDedupe.js';

/**
 * Merges duplicate catalog rows in MongoDB (same normalized SKU key as the storefront).
 * Keeps the cheapest-priced document's _id, sets price to the minimum and stock to the sum,
 * ORs promo flags, and soft-deactivates the other documents.
 */
async function run() {
  await connectDb();

  const products = await Product.find({}).lean();
  const groups = new Map();

  for (const p of products) {
    const k = dedupeKeyFromProduct(p);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  }

  let deactivated = 0;

  for (const group of groups.values()) {
    if (group.length < 2) continue;

    group.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
    const keeper = group[0];
    const rest = group.slice(1);

    const minPrice = Math.min(...group.map((x) => Number(x.price) || 0));
    const totalStock = group.reduce((s, x) => s + (Number(x.stockQty) || 0), 0);

    await Product.findByIdAndUpdate(keeper._id, {
      price: minPrice,
      stockQty: totalStock,
      isStaffPick: group.some((x) => x.isStaffPick),
      isDeal: group.some((x) => x.isDeal),
      isOnSale: group.some((x) => x.isOnSale),
      isFeatured: group.some((x) => x.isFeatured)
    });

    for (const d of rest) {
      await Product.findByIdAndUpdate(d._id, { isActive: false });
      deactivated += 1;
    }
  }

  console.log(`Duplicate cleanup: deactivated ${deactivated} extra document(s); kept one row per product key.`);
  process.exit(0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
