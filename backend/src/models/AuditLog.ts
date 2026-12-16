import mongoose, { Schema, Document, Types } from 'mongoose';

export type AuditEntityType = 'price' | 'buyer' | 'category' | 'weather_config' | 'whatsapp_config';

export interface IAuditLog extends Document {
  adminId: Types.ObjectId;
  entityType: AuditEntityType;
  entityId?: string;
  action: string;
  summary: string;
  diff?: Record<string, unknown>;
  createdAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    adminId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    entityType: {
      type: String,
      enum: ['price', 'buyer', 'category', 'weather_config', 'whatsapp_config'],
      required: true,
    },
    entityId: { type: String },
    action: { type: String, required: true, trim: true },
    summary: { type: String, required: true, trim: true },
    diff: { type: Schema.Types.Mixed },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ entityType: 1, createdAt: -1 });
auditLogSchema.index({ adminId: 1, createdAt: -1 });

export const AuditLog = mongoose.model<IAuditLog>('AuditLog', auditLogSchema);
