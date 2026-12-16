import mongoose, { Schema, Document, Types } from 'mongoose';

export type SettingKey = 'weather_config' | 'whatsapp_config';

export interface IAppSetting extends Document {
  key: SettingKey;
  value: Record<string, unknown>;
  updatedBy?: Types.ObjectId;
  updatedAt: Date;
}

const appSettingSchema = new Schema<IAppSetting>(
  {
    key: {
      type: String,
      enum: ['weather_config', 'whatsapp_config'],
      required: true,
    },
    value: { type: Schema.Types.Mixed, required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

appSettingSchema.index({ key: 1 }, { unique: true });

export const AppSetting = mongoose.model<IAppSetting>('AppSetting', appSettingSchema);
