import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const customerUserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    passwordHash: { type: String, required: true }
  },
  { timestamps: true }
);

customerUserSchema.methods.comparePassword = function comparePassword(password) {
  return bcrypt.compare(password, this.passwordHash);
};

export default mongoose.model('CustomerUser', customerUserSchema);
