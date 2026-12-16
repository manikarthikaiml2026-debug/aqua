import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IPriceHistory extends Document {
  categoryId: Types.ObjectId;
  count: number;
  countLabel?: string;
  price: number;
  region: string;
  date: string; // YYYY-MM-DD
  updatedBy?: Types.ObjectId;
  recordedAt: Date;
}

const priceHistorySchema = new Schema<IPriceHistory>(
  {
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
    count: { type: Number, required: true, min: 1 },
    countLabel: { type: String, trim: true },
    price: { type: Number, required: true, min: 0 },
    region: { type: String, default: 'all', trim: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    recordedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

// Compound index for fast 10-day price trend queries per count (e.g. 100, 90, 80)
priceHistorySchema.index({ categoryId: 1, region: 1, count: 1, date: -1 });
priceHistorySchema.index({ date: -1, categoryId: 1 });
priceHistorySchema.index({ recordedAt: -1 });

export const PriceHistory = mongoose.model<IPriceHistory>('PriceHistory', priceHistorySchema);
