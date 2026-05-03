import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import path from 'path';
import { fileURLToPath } from 'url';
import { connectDb } from './config/db.js';
import authRoutes from './routes/auth.js';
import productRoutes from './routes/products.js';
import orderRoutes from './routes/orders.js';
import requestRoutes from './routes/requests.js';
import settingRoutes from './routes/settings.js';
import customerRoutes from './routes/customers.js';
import aiRoutes from './routes/ai.js';
import stripeRoutes from './routes/stripe.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const port = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(morgan('dev'));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'Bit & Bottle API' });
});

app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/requests', requestRoutes);
app.use('/api/settings', settingRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/stripe', stripeRoutes);

const clientDist = path.join(__dirname, '..', 'dist');
app.use(express.static(clientDist));
app.get(/.*/, (_req, res) => {
  res.sendFile(path.join(clientDist, 'index.html'));
});

connectDb()
  .then(() => {
    app.listen(port, '18.224.37.255', () => console.log(`Server running on http://18.224.37.255:${port}`));
  })
  .catch((error) => {
    console.error('Failed to start server:', error);
    process.exit(1);
  });
