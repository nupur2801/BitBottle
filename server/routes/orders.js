import express from 'express';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import { requireAdmin, requireCustomer } from '../middleware/auth.js';

const router = express.Router();

router.post('/', requireCustomer, async (req, res) => {
  const { customerName, email, phone, pickupDate, pickupTime, notes, items = [] } = req.body;

  if (!items.length) {
    return res.status(400).json({ message: 'Cart is empty.' });
  }

  const productIds = items.map((item) => item.productId);
  const products = await Product.find({ _id: { $in: productIds }, isActive: true });
  const productMap = new Map(products.map((product) => [product._id.toString(), product]));

  const orderItems = items
    .map((item) => {
      const product = productMap.get(item.productId);
      if (!product) return null;
      const quantity = Math.max(Number(item.quantity) || 1, 1);
      return {
        product: product._id,
        name: product.name,
        brand: product.brand,
        size: product.size,
        price: product.price,
        quantity
      };
    })
    .filter(Boolean);

  const subtotal = orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const order = await Order.create({
    customer: req.customer.id,
    customerName,
    email,
    phone,
    pickupDate,
    pickupTime,
    notes,
    items: orderItems,
    subtotal
  });

  res.status(201).json(order);
});

router.get('/mine', requireCustomer, async (req, res) => {
  const orders = await Order.find({ customer: req.customer.id }).sort({ createdAt: -1 }).limit(100);
  res.json(orders);
});

router.get('/', requireAdmin, async (_req, res) => {
  const orders = await Order.find().sort({ createdAt: -1 }).limit(200);
  res.json(orders);
});

router.put('/:id/status', requireAdmin, async (req, res) => {
  const order = await Order.findByIdAndUpdate(
    req.params.id,
    { status: req.body.status },
    { new: true, runValidators: true }
  );
  if (!order) return res.status(404).json({ message: 'Order not found.' });
  res.json(order);
});

export default router;
