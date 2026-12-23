import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { authenticate, authorize } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  AppSetting,
  AuditLog,
  Buyer,
  Category,
  PriceHistory,
  SellEvent,
  User,
} from '../models';
import * as analyticsService from '../services/analyticsService';
import * as authService from '../services/authService';
import * as priceService from '../services/priceService';
import { AppError } from '../utils/errors';
import { paginateModel, parsePagination } from '../utils/pagination';

const router = Router();

function parseObjectIdParam(raw: unknown, label = 'ID'): Types.ObjectId {
  const value = String(raw ?? '');
  if (!Types.ObjectId.isValid(value)) {
    throw new AppError(400, `Invalid ${label}`, 'INVALID_ID');
  }
  return new Types.ObjectId(value);
}

// Protect every admin route with JWT authentication and admin-only RBAC middleware
router.use(authenticate, authorize('admin'));

// ---------------------------------------------------------------------------
// Analytics & Audit Logs (Paginated)
// ---------------------------------------------------------------------------

router.get('/analytics/summary', async (req, res, next) => {
  try {
    const days = Math.min(30, Math.max(1, Number(req.query.days) || 10));
    const summary = await analyticsService.getAdminAnalyticsSummary(days);
    res.json({ success: true, data: summary });
  } catch (err) {
    next(err);
  }
});

const priceUpdatesAnalyticsQuerySchema = z.object({
  categoryId: z.string().optional(),
  counts: z.string().optional(),
  range: z.enum(['7d', '10d', '1m', '1y', 'custom', 'date']).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

router.get(
  '/analytics/price-updates',
  validate(priceUpdatesAnalyticsQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const { categoryId, counts, range, startDate, endDate, date } = req.query as {
        categoryId?: string;
        counts?: string;
        range?: '7d' | '10d' | '1m' | '1y' | 'custom' | 'date';
        startDate?: string;
        endDate?: string;
        date?: string;
      };
      const parsedCounts = counts
        ? counts
            .split(',')
            .map((c) => Number(c.trim()))
            .filter((n) => Number.isFinite(n) && n > 0)
        : undefined;

      const data = await analyticsService.getPriceAnalytics({
        categoryId,
        counts: parsedCounts,
        range: date ? 'date' : range ?? '10d',
        startDate,
        endDate,
        date,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/analytics/sell-events', async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query, ['createdAt', 'actionType'], 'createdAt');
    const filter: Record<string, unknown> = {};
    if (typeof req.query.actionType === 'string' && req.query.actionType) {
      filter.actionType = req.query.actionType;
    }
    if (typeof req.query.buyerId === 'string' && Types.ObjectId.isValid(req.query.buyerId)) {
      filter.buyerId = new Types.ObjectId(req.query.buyerId);
    }

    const result = await paginateModel(
      SellEvent,
      filter,
      pagination,
      undefined,
      { path: 'buyerId', select: 'name phone' }
    );
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
});

router.get('/audit-logs', async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query, ['createdAt', 'entityType'], 'createdAt');
    const filter: Record<string, unknown> = {};
    if (typeof req.query.entityType === 'string' && req.query.entityType) {
      filter.entityType = req.query.entityType;
    }

    const result = await paginateModel(
      AuditLog,
      filter,
      pagination,
      undefined,
      { path: 'adminId', select: 'name email' }
    );
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Prices & Paginated Price History
// ---------------------------------------------------------------------------

const bulkPriceSchema = z.object({
  categoryId: z.string().min(1),
  region: z.string().trim().optional(),
  unit: z.string().trim().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  items: z
    .array(
      z.object({
        count: z.number().min(1).max(1000),
        countLabel: z.string().trim().min(1).max(32).optional(),
        price: z.number().min(0).max(100000),
      })
    )
    .min(1)
    .max(50),
});

router.put('/prices/bulk', validate(bulkPriceSchema), async (req, res, next) => {
  try {
    const result = await priceService.bulkUpdatePrices({
      adminId: req.user!.sub,
      ...req.body,
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.delete('/prices/:categoryId/:count', async (req, res, next) => {
  try {
    const categoryId = String(req.params.categoryId ?? '');
    const countVal = Number(req.params.count);
    const region = typeof req.query.region === 'string' ? req.query.region : undefined;
    const result = await priceService.deletePriceCount({
      adminId: req.user!.sub,
      categoryId,
      count: countVal,
      region,
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.get('/price-history', async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query, ['date', 'recordedAt', 'count'], 'date');
    const filter: Record<string, unknown> = {};
    if (typeof req.query.categoryId === 'string' && Types.ObjectId.isValid(req.query.categoryId)) {
      filter.categoryId = new Types.ObjectId(req.query.categoryId);
    }
    if (req.query.count !== undefined && Number.isFinite(Number(req.query.count))) {
      filter.count = Number(req.query.count);
    }
    if (typeof req.query.region === 'string' && req.query.region.trim() && req.query.region.toUpperCase() !== 'ALL') {
      filter.region = req.query.region.trim().toUpperCase();
    }
    if (typeof req.query.startDate === 'string' || typeof req.query.endDate === 'string') {
      const dateCond: Record<string, string> = {};
      if (typeof req.query.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.startDate)) {
        dateCond.$gte = req.query.startDate;
      }
      if (typeof req.query.endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.endDate)) {
        dateCond.$lte = req.query.endDate;
      }
      if (Object.keys(dateCond).length > 0) filter.date = dateCond;
    }

    const result = await paginateModel(PriceHistory, filter, pagination);
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Buyers CRUD (Server-Side Paginated)
// ---------------------------------------------------------------------------

const buyerBodySchema = z.object({
  categoryId: z.string().min(1),
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(24),
  whatsappNumber: z.string().trim().min(7).max(24),
  address: z.string().trim().min(3).max(300),
  note: z.string().trim().max(200).optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

router.get('/buyers', async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query, ['createdAt', 'sortOrder', 'name'], 'sortOrder');
    const filter: Record<string, unknown> = {};
    if (typeof req.query.categoryId === 'string' && Types.ObjectId.isValid(req.query.categoryId)) {
      filter.categoryId = new Types.ObjectId(req.query.categoryId);
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const escaped = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.name = { $regex: `^${escaped}`, $options: 'i' };
    }

    const result = await paginateModel(
      Buyer,
      filter,
      pagination,
      undefined,
      { path: 'categoryId', select: 'name slug' }
    );
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
});

router.post('/buyers', validate(buyerBodySchema), async (req, res, next) => {
  try {
    if (!Types.ObjectId.isValid(req.body.categoryId)) {
      throw new AppError(400, 'Invalid categoryId', 'INVALID_CATEGORY_ID');
    }
    const buyer = await Buyer.create({
      ...req.body,
      categoryId: new Types.ObjectId(req.body.categoryId),
    });

    await AuditLog.create({
      adminId: new Types.ObjectId(req.user!.sub),
      entityType: 'buyer',
      entityId: String(buyer._id),
      action: 'CREATE_BUYER',
      summary: `Added buyer ${buyer.name}`,
    });

    res.status(201).json({ success: true, data: buyer });
  } catch (err) {
    next(err);
  }
});

router.patch('/buyers/:id', validate(buyerBodySchema.partial()), async (req, res, next) => {
  try {
    const buyerId = parseObjectIdParam(req.params.id, 'buyer ID');
    const updateData = { ...req.body } as Record<string, unknown>;
    if (typeof req.body.categoryId === 'string') {
      updateData.categoryId = parseObjectIdParam(req.body.categoryId, 'categoryId');
    }

    const updated = await Buyer.findByIdAndUpdate(
      buyerId,
      { $set: updateData },
      { new: true }
    ).lean();

    if (!updated) throw new AppError(404, 'Buyer not found', 'BUYER_NOT_FOUND');

    await AuditLog.create({
      adminId: new Types.ObjectId(req.user!.sub),
      entityType: 'buyer',
      entityId: String(buyerId),
      action: 'UPDATE_BUYER',
      summary: `Updated buyer ${updated.name}`,
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/buyers/:id', async (req, res, next) => {
  try {
    const buyerId = parseObjectIdParam(req.params.id, 'buyer ID');
    const deleted = await Buyer.findByIdAndDelete(buyerId).lean();
    if (!deleted) throw new AppError(404, 'Buyer not found', 'BUYER_NOT_FOUND');

    await AuditLog.create({
      adminId: new Types.ObjectId(req.user!.sub),
      entityType: 'buyer',
      entityId: String(buyerId),
      action: 'DELETE_BUYER',
      summary: `Removed buyer ${deleted.name}`,
    });

    res.json({ success: true, data: { deletedId: String(buyerId) } });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Categories CRUD (Server-Side Paginated)
// ---------------------------------------------------------------------------

const localizedSchema = z.object({
  en: z.string().trim().min(1),
  te: z.string().trim().optional(),
  kn: z.string().trim().optional(),
});

const categoryBodySchema = z.object({
  slug: z.string().trim().min(2).max(60).regex(/^[a-z0-9-]+$/),
  name: localizedSchema,
  type: z.enum(['price_list', 'buyers', 'calculator']),
  icon: z.string().trim().optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

router.get('/categories', async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query, ['sortOrder', 'createdAt'], 'sortOrder');
    const result = await paginateModel(Category, {}, pagination);
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
});

router.post('/categories', validate(categoryBodySchema), async (req, res, next) => {
  try {
    const category = await Category.create(req.body);
    await AuditLog.create({
      adminId: new Types.ObjectId(req.user!.sub),
      entityType: 'category',
      entityId: String(category._id),
      action: 'CREATE_CATEGORY',
      summary: `Added category ${category.name.en} (${category.type})`,
    });
    res.status(201).json({ success: true, data: category });
  } catch (err) {
    next(err);
  }
});

router.patch('/categories/:id', validate(categoryBodySchema.partial()), async (req, res, next) => {
  try {
    const categoryId = parseObjectIdParam(req.params.id, 'category ID');
    const updated = await Category.findByIdAndUpdate(
      categoryId,
      { $set: req.body },
      { new: true }
    ).lean();
    if (!updated) throw new AppError(404, 'Category not found', 'CATEGORY_NOT_FOUND');

    await AuditLog.create({
      adminId: new Types.ObjectId(req.user!.sub),
      entityType: 'category',
      entityId: String(categoryId),
      action: 'UPDATE_CATEGORY',
      summary: `Updated category ${updated.name.en}`,
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/categories/:id', async (req, res, next) => {
  try {
    const categoryId = parseObjectIdParam(req.params.id, 'category ID');
    const deleted = await Category.findByIdAndDelete(categoryId).lean();
    if (!deleted) throw new AppError(404, 'Category not found', 'CATEGORY_NOT_FOUND');

    await AuditLog.create({
      adminId: new Types.ObjectId(req.user!.sub),
      entityType: 'category',
      entityId: String(categoryId),
      action: 'DELETE_CATEGORY',
      summary: `Deleted category ${deleted.name.en}`,
    });

    res.json({ success: true, data: { deletedId: String(categoryId) } });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Users List (Server-Side Paginated)
// ---------------------------------------------------------------------------

router.get('/users', async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query, ['createdAt', 'role'], 'createdAt');
    const filter: Record<string, unknown> = {};
    if (typeof req.query.role === 'string' && (req.query.role === 'farmer' || req.query.role === 'admin')) {
      filter.role = req.query.role;
    }
    const result = await paginateModel(
      User,
      filter,
      pagination,
      '-passwordHash -refreshTokenHash'
    );
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Global WhatsApp Settings
// ---------------------------------------------------------------------------

const whatsappConfigSchema = z.object({
  number: z.string().trim().min(7).max(24),
  defaultMessage: z.string().trim().min(3).max(300),
});

router.get('/settings/whatsapp', async (_req, res, next) => {
  try {
    const doc = await AppSetting.findOne({ key: 'whatsapp_config' }).lean();
    res.json({
      success: true,
      data: doc?.value ?? {
        number: '',
        defaultMessage: 'I am interested in selling my shrimp/fish harvest.',
      },
    });
  } catch (err) {
    next(err);
  }
});

router.put('/settings/whatsapp', validate(whatsappConfigSchema), async (req, res, next) => {
  try {
    const doc = await AppSetting.findOneAndUpdate(
      { key: 'whatsapp_config' },
      { $set: { value: req.body, updatedBy: new Types.ObjectId(req.user!.sub) } },
      { upsert: true, new: true }
    ).lean();

    await AuditLog.create({
      adminId: new Types.ObjectId(req.user!.sub),
      entityType: 'whatsapp_config',
      entityId: 'whatsapp_config',
      action: 'UPDATE_WHATSAPP_CONFIG',
      summary: `Updated primary WhatsApp number to ${req.body.number}`,
    });

    res.json({ success: true, data: doc?.value });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Admin Password Change
// ---------------------------------------------------------------------------

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(128),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .max(128),
});

router.put('/settings/password', validate(changePasswordSchema), async (req, res, next) => {
  try {
    const result = await authService.changePassword({
      userId: req.user!.sub,
      currentPassword: req.body.currentPassword,
      newPassword: req.body.newPassword,
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

export default router;
