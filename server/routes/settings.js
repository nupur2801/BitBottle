import express from 'express';
import StoreSetting from '../models/StoreSetting.js';
import { requireAdmin } from '../middleware/auth.js';

const router = express.Router();

const defaultStore = {
  name: 'Bit & Bottle Liquors',
  phone: '000000000',
  email: 'support@bitandbottle.com',
  address: 'City, STate, Country',
  hours: 'Mon-Sat 9 AM - 10 PM, Sun 10 AM - 8 PM',
  deliveryMessage: 'Delivery starting soon. Pickup orders are available today.',
  announcement: 'Pickup only. Pay at pickup after admin confirmation.'
};

router.get('/store', async (_req, res) => {
  const setting = await StoreSetting.findOne({ key: 'store' });
  res.json(setting?.value || defaultStore);
});

router.put('/store', requireAdmin, async (req, res) => {
  const setting = await StoreSetting.findOneAndUpdate(
    { key: 'store' },
    { value: req.body },
    { upsert: true, new: true }
  );
  res.json(setting.value);
});

export default router;
