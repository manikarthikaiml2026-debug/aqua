import mongoose, { Schema, Document } from 'mongoose';

export type UserRole = 'farmer' | 'admin';
export type SupportedLanguage = 'en' | 'te' | 'kn' | 'hi' | 'ta' | 'ml';

export interface IUser extends Document {
  email?: string;
  phone?: string;
  name: string;
  passwordHash: string;
  role: UserRole;
  language: SupportedLanguage;
  isActive: boolean;
  refreshTokenHash?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    email: { type: String, trim: true, lowercase: true },
    phone: { type: String, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['farmer', 'admin'], default: 'farmer', required: true },
    language: {
      type: String,
      enum: ['en', 'te', 'kn', 'hi', 'ta', 'ml'],
      default: 'en',
    },
    isActive: { type: Boolean, default: true },
    refreshTokenHash: { type: String, default: null },
  },
  { timestamps: true }
);

// Unique sparse indexes enable O(log N) single-key lookup on login without scanning
userSchema.index({ email: 1 }, { unique: true, sparse: true });
userSchema.index({ phone: 1 }, { unique: true, sparse: true });
userSchema.index({ role: 1, createdAt: -1 });
userSchema.index({ createdAt: -1 });

export const User = mongoose.model<IUser>('User', userSchema);
