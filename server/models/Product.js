import mongoose from 'mongoose';

const productSchema = new mongoose.Schema(
  {
    itemId: { type: String, trim: true, index: true },
    sku: { type: String, trim: true, unique: true, sparse: true },
    category: { type: String, required: true, trim: true, index: true },
    subcategory: { type: String, required: true, trim: true, index: true },
    brand: { type: String, trim: true },
    name: { type: String, required: true, trim: true, index: true },
    size: { type: String, trim: true },
    container: { type: String, trim: true },
    abv: Number,
    origin: { type: String, trim: true },
    price: { type: Number, required: true, min: 0 },
    compareAtPrice: { type: Number, min: 0 },
    stockQty: { type: Number, default: 0, min: 0 },
    imageUrl: { type: String, trim: true },
    imageSearchUrl: { type: String, trim: true },
    notes: String,
    isFeatured: { type: Boolean, default: false },
    isStaffPick: { type: Boolean, default: false },
    isOnSale: { type: Boolean, default: false },
    isDeal: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

productSchema.index({ name: 'text', brand: 'text', category: 'text', subcategory: 'text' });

export default mongoose.model('Product', productSchema);
