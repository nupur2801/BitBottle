import mongoose from 'mongoose';

const itemRequestSchema = new mongoose.Schema(
  {
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'CustomerUser', index: true },
    customerName: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true },
    phone: { type: String, trim: true },
    itemName: { type: String, required: true, trim: true },
    brand: { type: String, trim: true },
    size: { type: String, trim: true },
    category: { type: String, trim: true },
    notes: String,
    status: {
      type: String,
      enum: ['new', 'reviewing', 'ordered', 'available', 'declined'],
      default: 'new'
    },
    adminNote: String
  },
  { timestamps: true }
);

export default mongoose.model('ItemRequest', itemRequestSchema);
