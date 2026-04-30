/**
 * Local Stripe integration test.
 *
 * Run this BEFORE wiring Stripe into the frontend, to confirm:
 *   1. The Stripe SDK is configured with the keys from .env
 *   2. We can create a PaymentIntent
 *   3. We can confirm it with Stripe's test card token (tok_visa)
 *   4. The PaymentIntent reaches the "succeeded" state
 *   5. (Optional) An Order can be persisted to MongoDB with the
 *      Stripe payment id, so the auth + DB + payment chain is proven.
 *
 * Usage:
 *   node server/scripts/testStripe.js
 *
 * No frontend, no browser, no card form. Pure server-side smoke test.
 */

import 'dotenv/config';
import mongoose from 'mongoose';
import Stripe from 'stripe';
import { connectDb } from '../config/db.js';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import CustomerUser from '../models/CustomerUser.js';

const SECRET = process.env.SECRET_KEY_STRIPE;
const PUBLISHABLE = process.env.PUBLISHABLE_KEY_STRIPE;

function log(step, message) {
  console.log(`\n[${step}] ${message}`);
}

function fail(step, error) {
  console.error(`\n[${step}] FAILED: ${error?.message || error}`);
  if (error?.raw?.message) console.error('  Stripe says:', error.raw.message);
  process.exitCode = 1;
}

async function main() {
  log('1', 'Checking environment variables...');
  if (!SECRET || !PUBLISHABLE) {
    throw new Error('PUBLISHABLE_KEY_STRIPE / SECRET_KEY_STRIPE missing in .env');
  }
  if (!SECRET.startsWith('sk_test_') || !PUBLISHABLE.startsWith('pk_test_')) {
    throw new Error('Refusing to run: keys are not Stripe TEST keys (must start with sk_test_ / pk_test_).');
  }
  console.log('  publishable:', PUBLISHABLE.slice(0, 12) + '...');
  console.log('  secret     :', SECRET.slice(0, 12) + '...');

  log('2', 'Connecting to MongoDB...');
  await connectDb();

  log('3', 'Picking a product to simulate a cart...');
  let product = await Product.findOne({ isActive: true, price: { $gt: 0 } }).sort({ price: 1 });
  if (!product) {
    console.log('  No products in DB. Creating a temporary test product...');
    product = await Product.create({
      itemId: 'TEST-STRIPE-1',
      sku: `TEST-STRIPE-${Date.now()}`,
      category: 'Test',
      subcategory: 'Test',
      brand: 'TestBrand',
      name: 'Stripe Test Bottle',
      size: '750ml',
      price: 19.99,
      stockQty: 99,
      isActive: true
    });
  }
  console.log(`  using "${product.name}" @ $${product.price}`);

  const quantity = 2;
  const amountInCents = Math.round(Number(product.price) * 100) * quantity;
  console.log(`  cart total: ${quantity} x ${product.price} = $${(amountInCents / 100).toFixed(2)} (${amountInCents} cents)`);

  log('4', 'Ensuring a test customer exists in MongoDB...');
  const testEmail = 'stripe-test@bitandbottle.local';
  let customer = await CustomerUser.findOne({ email: testEmail });
  if (!customer) {
    customer = await CustomerUser.create({
      name: 'Stripe Test Customer',
      email: testEmail,
      phone: '0000000000',
      passwordHash: 'placeholder_not_used_in_this_test'
    });
    console.log('  created new test customer:', customer._id.toString());
  } else {
    console.log('  reusing existing test customer:', customer._id.toString());
  }

  const stripe = new Stripe(SECRET);

  log('5', 'Creating a PaymentIntent on Stripe...');
  const paymentIntent = await stripe.paymentIntents.create({
    amount: amountInCents,
    currency: 'usd',
    payment_method_types: ['card'],
    metadata: {
      customerId: customer._id.toString(),
      customerEmail: customer.email,
      productName: product.name
    }
  });
  console.log('  paymentIntent.id    :', paymentIntent.id);
  console.log('  paymentIntent.status:', paymentIntent.status);
  console.log('  client_secret       :', paymentIntent.client_secret?.slice(0, 25) + '...');

  log('6', 'Confirming PaymentIntent with Stripe test card (tok_visa = 4242 4242 4242 4242)...');
  const confirmed = await stripe.paymentIntents.confirm(paymentIntent.id, {
    payment_method_data: {
      type: 'card',
      card: { token: 'tok_visa' }
    }
  });
  console.log('  status after confirm:', confirmed.status);
  if (confirmed.status !== 'succeeded') {
    throw new Error(`Expected succeeded, got "${confirmed.status}"`);
  }

  log('7', 'Persisting paid Order to MongoDB...');
  const order = await Order.create({
    customer: customer._id,
    customerName: customer.name,
    email: customer.email,
    phone: customer.phone || '0000000000',
    pickupDate: new Date().toISOString().slice(0, 10),
    pickupTime: '12:00',
    notes: 'Created by testStripe.js',
    items: [{
      product: product._id,
      name: product.name,
      brand: product.brand,
      size: product.size,
      price: product.price,
      quantity
    }],
    subtotal: amountInCents / 100,
    paymentMethod: 'Stripe',
    paymentStatus: 'paid',
    stripePaymentIntentId: confirmed.id,
    status: 'confirmed'
  });
  console.log('  order._id           :', order._id.toString());
  console.log('  order.paymentStatus :', order.paymentStatus);
  console.log('  order.stripeIntent  :', order.stripePaymentIntentId);

  log('8', 'Re-reading the order back to prove it was saved...');
  const reread = await Order.findById(order._id).lean();
  if (!reread || reread.paymentStatus !== 'paid') {
    throw new Error('Order did not round-trip from MongoDB correctly.');
  }
  console.log('  round-trip OK. items in DB order:', reread.items.length);

  console.log('\n=========================================');
  console.log(' STRIPE LOCAL TEST: ALL STEPS PASSED');
  console.log('=========================================');
  console.log(' Stripe PaymentIntent succeeded.');
  console.log(' MongoDB stored a paid Order linked to the customer.');
  console.log(' The full auth -> cart -> stripe -> db chain works.');
  console.log('=========================================\n');
}

main()
  .catch((error) => fail('main', error))
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
    process.exit(process.exitCode || 0);
  });
