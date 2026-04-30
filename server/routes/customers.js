import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import CustomerUser from '../models/CustomerUser.js';
import Order from '../models/Order.js';
import ItemRequest from '../models/ItemRequest.js';
import { requireCustomer } from '../middleware/auth.js';

const router = express.Router();

function customerPayload(customer) {
  return {
    id: customer._id.toString(),
    name: customer.name,
    email: customer.email,
    phone: customer.phone
  };
}

function signCustomer(customer) {
  return jwt.sign(
    { id: customer._id.toString(), email: customer.email, role: 'customer' },
    process.env.JWT_SECRET || 'dev_secret_change_me',
    { expiresIn: '7d' }
  );
}

router.post('/signup', async (req, res) => {
  const { name, email, phone, password } = req.body;
  const normalizedEmail = String(email || '').toLowerCase().trim();

  if (!name || !normalizedEmail || !password) {
    return res.status(400).json({ message: 'Name, email, and password are required.' });
  }

  if (String(password).length < 6) {
    return res.status(400).json({ message: 'Password must be at least 6 characters.' });
  }

  const existing = await CustomerUser.findOne({ email: normalizedEmail });
  if (existing) {
    return res.status(409).json({ message: 'An account with this email already exists.' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const customer = await CustomerUser.create({
    name,
    email: normalizedEmail,
    phone,
    passwordHash
  });

  res.status(201).json({ token: signCustomer(customer), customer: customerPayload(customer) });
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const customer = await CustomerUser.findOne({ email: String(email || '').toLowerCase().trim() });

  if (!customer || !(await customer.comparePassword(password || ''))) {
    return res.status(401).json({ message: 'Invalid email or password.' });
  }

  res.json({ token: signCustomer(customer), customer: customerPayload(customer) });
});

router.get('/profile', requireCustomer, async (req, res) => {
  const [customer, orders, requests] = await Promise.all([
    CustomerUser.findById(req.customer.id).select('name email phone createdAt'),
    Order.find({ customer: req.customer.id }).sort({ createdAt: -1 }).limit(100),
    ItemRequest.find({ customer: req.customer.id }).sort({ createdAt: -1 }).limit(100)
  ]);

  if (!customer) {
    return res.status(404).json({ message: 'Customer not found.' });
  }

  res.json({ customer: customerPayload(customer), orders, requests });
});

export default router;
