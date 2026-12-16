import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IPriceEntry extends Document {
  categoryId: Types.ObjectId;
  count: number;
  countLabel?: string;
  price: number;
  previousPrice: number;
  unit: string;
  region: string;
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const priceEntrySchema = new Schema<IPriceEntry>(
  {
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
    count: { type: Number, required: true, min: 1 },
    countLabel: { type: String, trim: true },
    price: { type: Number, required: true, min: 0 },
    previousPrice: { type: Number, default: 0, min: 0 },
    unit: { type: String, default: 'INR/kg', trim: true },
    region: { type: String, default: 'all', trim: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

priceEntrySchema.index({ categoryId: 1, region: 1, count: 1 }, { unique: true });
priceEntrySchema.index({ categoryId: 1, updatedAt: -1 });

export const PriceEntry = mongoose.model<IPriceEntry>('PriceEntry', priceEntrySchema);
