import mongoose, { Schema, Document, Types } from 'mongoose';

export type SellActionType = 'sell_open' | 'call_click' | 'whatsapp_click';

export interface ISellEvent extends Document {
  farmerId?: Types.ObjectId | null;
  categoryId?: Types.ObjectId | null;
  buyerId?: Types.ObjectId | null;
  actionType: SellActionType;
  count?: number;
  createdAt: Date;
}

const sellEventSchema = new Schema<ISellEvent>(
  {
    farmerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
    buyerId: { type: Schema.Types.ObjectId, ref: 'Buyer', default: null },
    actionType: {
      type: String,
      enum: ['sell_open', 'call_click', 'whatsapp_click'],
      required: true,
    },
    count: { type: Number, min: 1 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

sellEventSchema.index({ createdAt: -1 });
sellEventSchema.index({ actionType: 1, createdAt: -1 });
sellEventSchema.index({ buyerId: 1, createdAt: -1 });
sellEventSchema.index({ categoryId: 1, createdAt: -1 });

export const SellEvent = mongoose.model<ISellEvent>('SellEvent', sellEventSchema);
