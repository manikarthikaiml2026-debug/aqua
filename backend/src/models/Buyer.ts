import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IBuyer extends Document {
  categoryId: Types.ObjectId;
  name: string;
  phone: string;
  whatsappNumber: string;
  address: string;
  note?: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const buyerSchema = new Schema<IBuyer>(
  {
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, required: true, trim: true, maxlength: 24 },
    whatsappNumber: { type: String, required: true, trim: true, maxlength: 24 },
    address: { type: String, required: true, trim: true, maxlength: 300 },
    note: { type: String, trim: true, maxlength: 200 },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

buyerSchema.index({ categoryId: 1, isActive: 1, sortOrder: 1 });
buyerSchema.index({ isActive: 1, sortOrder: 1 });
buyerSchema.index({ createdAt: -1 });
buyerSchema.index({ name: 1 });

export const Buyer = mongoose.model<IBuyer>('Buyer', buyerSchema);
