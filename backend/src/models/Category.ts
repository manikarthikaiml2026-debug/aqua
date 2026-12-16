import mongoose, { Schema, Document } from 'mongoose';

export type CategoryType = 'price_list' | 'buyers' | 'calculator';

export interface ILocalizedLabel {
  en: string;
  te?: string;
  kn?: string;
  hi?: string;
  ta?: string;
  ml?: string;
}

export interface ICategory extends Document {
  slug: string;
  name: ILocalizedLabel;
  type: CategoryType;
  icon: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const localizedLabelSchema = new Schema<ILocalizedLabel>(
  {
    en: { type: String, required: true, trim: true },
    te: { type: String, trim: true },
    kn: { type: String, trim: true },
    hi: { type: String, trim: true },
    ta: { type: String, trim: true },
    ml: { type: String, trim: true },
  },
  { _id: false }
);

const categorySchema = new Schema<ICategory>(
  {
    slug: { type: String, required: true, trim: true, lowercase: true },
    name: { type: localizedLabelSchema, required: true },
    type: {
      type: String,
      enum: ['price_list', 'buyers', 'calculator'],
      default: 'price_list',
      required: true,
    },
    icon: { type: String, default: 'fish', trim: true },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

categorySchema.index({ slug: 1 }, { unique: true });
categorySchema.index({ isActive: 1, sortOrder: 1 });
categorySchema.index({ sortOrder: 1, createdAt: -1 });

export const Category = mongoose.model<ICategory>('Category', categorySchema);
