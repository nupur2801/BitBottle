import mongoose from 'mongoose';

const orderItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    name: String,
    brand: String,
    size: String,
    price: Number,
    quantity: { type: Number, default: 1, min: 1 }
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'CustomerUser', index: true },
    customerName: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    pickupDate: { type: String, required: true },
    pickupTime: { type: String, required: true },
    notes: String,
    items: [orderItemSchema],
    subtotal: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'found', 'ready', 'completed', 'cancelled'],
      default: 'pending'
    },
    paymentMethod: { type: String, default: 'Pay at pickup' },
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'paid', 'refunded', 'failed'],
      default: 'unpaid'
    },
    stripePaymentIntentId: { type: String, index: true }
  },
  { timestamps: true }
);

export default mongoose.model('Order', orderSchema);
