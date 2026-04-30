import express from 'express';
import Product from '../models/Product.js';
import { requireAdmin } from '../middleware/auth.js';
import { collapseDuplicateProductsStages } from '../lib/productDedupe.js';

const router = express.Router();

function buildFilter(query) {
  const filter = { isActive: true };
  if (query.category) filter.category = new RegExp(`^${query.category}$`, 'i');
  if (query.subcategory) filter.subcategory = new RegExp(`^${query.subcategory}$`, 'i');
  if (query.sale === 'true') filter.isOnSale = true;
  if (query.deal === 'true') filter.isDeal = true;
  if (query.staff === 'true') filter.isStaffPick = true;
  if (query.q) filter.$text = { $search: query.q };
  return filter;
}

router.get('/', async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 24, 1), 100);
  const filter = buildFilter(req.query);
  const skip = (page - 1) * limit;

  const pipeline = [
    { $match: filter },
    ...collapseDuplicateProductsStages(),
    { $sort: { isStaffPick: -1, isDeal: -1, name: 1 } },
    {
      $facet: {
        items: [{ $skip: skip }, { $limit: limit }],
        meta: [{ $count: 'total' }]
      }
    }
  ];

  const [agg] = await Product.aggregate(pipeline);
  const items = agg?.items ?? [];
  const total = agg?.meta?.[0]?.total ?? 0;

  res.json({ items, total, page, pages: Math.ceil(total / limit) });
});

router.get('/categories', async (_req, res) => {
  const rows = await Product.aggregate([
    { $match: { isActive: true } },
    ...collapseDuplicateProductsStages(),
    { $group: { _id: { category: '$category', subcategory: '$subcategory' }, count: { $sum: 1 } } },
    { $sort: { '_id.category': 1, '_id.subcategory': 1 } }
  ]);

  const categories = rows.reduce((acc, row) => {
    const category = row._id.category || 'Other';
    if (!acc[category]) acc[category] = [];
    acc[category].push({ name: row._id.subcategory || 'Other', count: row.count });
    return acc;
  }, {});

  res.json(categories);
});

router.get('/admin/all', requireAdmin, async (_req, res) => {
  const products = await Product.find().sort({ category: 1, subcategory: 1, name: 1 });
  res.json(products);
});

router.post('/', requireAdmin, async (req, res) => {
  const product = await Product.create(req.body);
  res.status(201).json(product);
});

router.put('/:id', requireAdmin, async (req, res) => {
  const product = await Product.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!product) return res.status(404).json({ message: 'Product not found.' });
  res.json(product);
});

router.delete('/:id', requireAdmin, async (req, res) => {
  const product = await Product.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
  if (!product) return res.status(404).json({ message: 'Product not found.' });
  res.json({ message: 'Product hidden from store.' });
});

export default router;
