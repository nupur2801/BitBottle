import express from 'express';
import jwt from 'jsonwebtoken';
import AdminUser from '../models/AdminUser.js';

const router = express.Router();

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const admin = await AdminUser.findOne({ email: String(email || '').toLowerCase() });

  if (!admin || !(await admin.comparePassword(password || ''))) {
    return res.status(401).json({ message: 'Invalid admin credentials.' });
  }

  const token = jwt.sign(
    { id: admin._id.toString(), email: admin.email },
    process.env.JWT_SECRET || 'dev_secret_change_me',
    { expiresIn: '8h' }
  );

  return res.json({ token, admin: { email: admin.email } });
});

export default router;
