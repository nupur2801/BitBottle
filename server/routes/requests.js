import express from 'express';
import ItemRequest from '../models/ItemRequest.js';
import { requireAdmin, requireCustomer } from '../middleware/auth.js';

const router = express.Router();

router.post('/', requireCustomer, async (req, res) => {
  const request = await ItemRequest.create({ ...req.body, customer: req.customer.id });
  res.status(201).json(request);
});

router.get('/mine', requireCustomer, async (req, res) => {
  const requests = await ItemRequest.find({ customer: req.customer.id }).sort({ createdAt: -1 }).limit(100);
  res.json(requests);
});

router.get('/', requireAdmin, async (_req, res) => {
  const requests = await ItemRequest.find().sort({ createdAt: -1 }).limit(200);
  res.json(requests);
});

router.put('/:id', requireAdmin, async (req, res) => {
  const request = await ItemRequest.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true
  });
  if (!request) return res.status(404).json({ message: 'Request not found.' });
  res.json(request);
});

export default router;
