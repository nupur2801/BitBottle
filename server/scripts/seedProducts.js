import 'dotenv/config';
import xlsx from 'xlsx';
import bcrypt from 'bcryptjs';
import { connectDb } from '../config/db.js';
import Product from '../models/Product.js';
import AdminUser from '../models/AdminUser.js';
import StoreSetting from '../models/StoreSetting.js';
import { dedupeProductRows } from '../lib/productDedupe.js';

const workbook = xlsx.readFile('products.xlsx');
const sheet = workbook.Sheets['Liquor Store Database'] || workbook.Sheets[workbook.SheetNames[0]];
const rows = xlsx.utils.sheet_to_json(sheet, { defval: '' });

function toNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function mapRow(row, index) {
  const category = String(row.Category || 'Other').trim();
  const subcategory = String(row.Subcategory || 'General').trim();
  const price = toNumber(row['Price USD']);
  const saleSeed = index % 9 === 0;
  const staffSeed = index % 13 === 0;

  return {
    itemId: String(row['Item ID'] || '').trim(),
    sku: String(row.SKU || '').trim(),
    category,
    subcategory,
    brand: String(row.Brand || '').trim(),
    name: String(row['Product Name'] || '').trim(),
    size: String(row['Size / Pack'] || '').trim(),
    container: String(row.Container || '').trim(),
    abv: toNumber(row['ABV %'], undefined),
    origin: String(row['Country/Region'] || '').trim(),
    price,
    compareAtPrice: saleSeed ? Number((price * 1.12).toFixed(2)) : undefined,
    stockQty: toNumber(row['Stock Qty']),
    imageSearchUrl: String(row['Google Exact Image Search URL'] || '').trim(),
    imageUrl: '',
    notes: String(row.Notes || '').trim(),
    isFeatured: index % 7 === 0,
    isStaffPick: staffSeed,
    isOnSale: saleSeed,
    isDeal: index % 11 === 0,
    isActive: true
  };
}

async function seed() {
  await connectDb();

  const products = dedupeProductRows(
    rows.map(mapRow).filter((product) => product.name && product.category && product.price >= 0)
  );
  try {
    await Product.collection.drop();
  } catch (error) {
    if (error.codeName !== 'NamespaceNotFound') throw error;
  }
  await Product.insertMany(products);

  const email = (process.env.ADMIN_EMAIL || 'admin@bitandbottle.com').toLowerCase();
  const password = process.env.ADMIN_PASSWORD || 'admin12345';
  const passwordHash = await bcrypt.hash(password, 10);
  await AdminUser.findOneAndUpdate({ email }, { email, passwordHash }, { upsert: true, new: true });

  await StoreSetting.findOneAndUpdate(
    { key: 'store' },
    {
      value: {
        name: 'Bit & Bottle Liquors',
        phone: '000000000',
        email: 'support@bitandbottle.com',
        address: 'City, STate, Country',
        hours: 'Mon-Sat 9 AM - 10 PM, Sun 10 AM - 8 PM',
        deliveryMessage: 'Delivery starting soon. Pickup orders are available today.',
        announcement: 'Pickup only. Pay at pickup after admin confirmation.'
      }
    },
    { upsert: true }
  );

  console.log(`Seeded ${products.length} products.`);
  console.log(`Admin login: ${email} / ${password}`);
  process.exit(0);
}

seed().catch((error) => {
  console.error(error);
  process.exit(1);
});
