import express from 'express';
import Stripe from 'stripe';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import { requireCustomer } from '../middleware/auth.js';

const router = express.Router();

const stripeSecret = process.env.SECRET_KEY_STRIPE;
const stripePublishable = process.env.PUBLISHABLE_KEY_STRIPE;

if (!stripeSecret) {
  console.warn('[stripe] SECRET_KEY_STRIPE is missing. Stripe routes will fail until it is set.');
}

const stripe = stripeSecret ? new Stripe(stripeSecret) : null;

/**
 * Build a server-side authoritative line-item list from the cart the
 * client sent. We never trust client prices: we re-read each product
 * from MongoDB and compute the total ourselves, in cents.
 */
async function buildLineItems(cartItems = []) {
  if (!Array.isArray(cartItems) || cartItems.length === 0) {
    throw new Error('Cart is empty.');
  }

  const ids = cartItems.map((item) => item.productId).filter(Boolean);
  const products = await Product.find({ _id: { $in: ids }, isActive: true });
  const productMap = new Map(products.map((product) => [product._id.toString(), product]));

  const orderItems = [];
  let amountInCents = 0;

  for (const cartItem of cartItems) {
    const product = productMap.get(String(cartItem.productId));
    if (!product) continue;

    const quantity = Math.max(Number(cartItem.quantity) || 1, 1);
    const unitAmount = Math.round(Number(product.price) * 100);

    amountInCents += unitAmount * quantity;
    orderItems.push({
      product: product._id,
      name: product.name,
      brand: product.brand,
      size: product.size,
      price: product.price,
      quantity,
      unitAmount
    });
  }

  if (orderItems.length === 0) {
    throw new Error('No valid products in cart.');
  }

  return { orderItems, amountInCents };
}

router.get('/config', (_req, res) => {
  if (!stripePublishable) {
    return res.status(500).json({ message: 'Stripe publishable key not configured.' });
  }
  res.json({ publishableKey: stripePublishable });
});

/**
 * Create a PaymentIntent for the current cart. Used by Stripe Elements
 * (the embedded card form) on the frontend.
 *
 * Body: { items: [{ productId, quantity }] }
 * Returns: { clientSecret, amount, currency, paymentIntentId }
 */
router.post('/create-payment-intent', requireCustomer, async (req, res) => {
  if (!stripe) {
    return res.status(500).json({ message: 'Stripe is not configured on the server.' });
  }

  try {
    const { orderItems, amountInCents } = await buildLineItems(req.body.items);

    const paymentIntent = await stripe.paymentIntents.create({
      amount: amountInCents,
      currency: 'usd',
      automatic_payment_methods: { enabled: true },
      metadata: {
        customerId: req.customer.id,
        customerEmail: req.customer.email,
        itemCount: String(orderItems.length)
      }
    });

    res.json({
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
      amount: amountInCents,
      currency: paymentIntent.currency,
      items: orderItems
    });
  } catch (error) {
    console.error('[stripe] create-payment-intent failed:', error.message);
    res.status(400).json({ message: error.message || 'Could not create payment intent.' });
  }
});

/**
 * Hosted Stripe Checkout option (redirect flow).
 *
 * Body: { items, successUrl?, cancelUrl? }
 */
router.post('/create-checkout-session', requireCustomer, async (req, res) => {
  if (!stripe) {
    return res.status(500).json({ message: 'Stripe is not configured on the server.' });
  }

  try {
    const { orderItems } = await buildLineItems(req.body.items);
    const origin = req.headers.origin || `http://localhost:${process.env.PORT || 5000}`;

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      customer_email: req.customer.email,
      line_items: orderItems.map((item) => ({
        quantity: item.quantity,
        price_data: {
          currency: 'usd',
          unit_amount: item.unitAmount,
          product_data: {
            name: `${item.brand ? `${item.brand} ` : ''}${item.name}`,
            description: item.size || undefined
          }
        }
      })),
      metadata: {
        customerId: req.customer.id,
        customerEmail: req.customer.email
      },
      success_url: `${req.body.successUrl || origin}?stripe=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${req.body.cancelUrl || origin}?stripe=cancelled`
    });

    res.json({ url: session.url, id: session.id });
  } catch (error) {
    console.error('[stripe] create-checkout-session failed:', error.message);
    res.status(400).json({ message: error.message || 'Could not create checkout session.' });
  }
});

/**
 * Confirm a paid PaymentIntent and persist the Order to MongoDB.
 * Called by the frontend after Stripe Elements reports success.
 */
router.post('/confirm-order', requireCustomer, async (req, res) => {
  if (!stripe) {
    return res.status(500).json({ message: 'Stripe is not configured on the server.' });
  }

  const {
    paymentIntentId,
    customerName,
    email,
    phone,
    pickupDate,
    pickupTime,
    notes,
    items
  } = req.body;

  if (!paymentIntentId) {
    return res.status(400).json({ message: 'paymentIntentId is required.' });
  }

  try {
    const intent = await stripe.paymentIntents.retrieve(paymentIntentId);

    if (intent.status !== 'succeeded') {
      return res.status(402).json({
        message: `Payment not completed (status: ${intent.status}).`
      });
    }

    if (intent.metadata?.customerId && intent.metadata.customerId !== req.customer.id) {
      return res.status(403).json({ message: 'Payment intent does not belong to this customer.' });
    }

    const { orderItems, amountInCents } = await buildLineItems(items);

    if (amountInCents !== intent.amount) {
      return res.status(409).json({
        message: 'Cart total no longer matches the paid amount. Please refresh and try again.'
      });
    }

    const order = await Order.create({
      customer: req.customer.id,
      customerName,
      email,
      phone,
      pickupDate,
      pickupTime,
      notes,
      items: orderItems.map(({ unitAmount, ...rest }) => rest),
      subtotal: amountInCents / 100,
      paymentMethod: 'Stripe',
      paymentStatus: 'paid',
      stripePaymentIntentId: intent.id,
      status: 'confirmed'
    });

    res.status(201).json(order);
  } catch (error) {
    console.error('[stripe] confirm-order failed:', error.message);
    res.status(400).json({ message: error.message || 'Could not confirm order.' });
  }
});

export default router;
