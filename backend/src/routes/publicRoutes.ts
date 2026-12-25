import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { validate } from '../middleware/validate';
import { AppSetting, Buyer, Category, SellEvent } from '../models';
import * as analyticsService from '../services/analyticsService';
import * as priceService from '../services/priceService';
import { AppError } from '../utils/errors';

const router = Router();

router.get('/categories', async (_req, res, next) => {
  try {
    const categories = await Category.find({ isActive: true })
      .select('-__v')
      .sort({ sortOrder: 1 })
      .lean();
    res.set('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=300');
    res.json({ success: true, data: categories });
  } catch (err) {
    next(err);
  }
});

const pricesQuerySchema = z.object({
  categoryId: z.string().optional(),
});

router.get('/prices', validate(pricesQuerySchema, 'query'), async (req, res, next) => {
  try {
    const { categoryId } = req.query as { categoryId?: string };
    const result = await priceService.getLivePrices({ categoryId });
    res.set('Cache-Control', 'public, max-age=0, s-maxage=15, stale-while-revalidate=60');
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

const trendQuerySchema = z.object({
  categoryId: z.string().optional(),
  counts: z.string().optional(),
  days: z.coerce.number().int().min(2).max(30).optional(),
});

router.get('/prices/trend', validate(trendQuerySchema, 'query'), async (req, res, next) => {
  try {
    const { categoryId, counts, days } = req.query as {
      categoryId?: string;
      counts?: string;
      days?: number;
    };
    const parsedCounts = counts
      ? counts
          .split(',')
          .map((c) => Number(c.trim()))
          .filter((n) => Number.isFinite(n) && n > 0)
      : undefined;

    const result = await priceService.getPriceTrend({
      categoryId,
      counts: parsedCounts,
      days,
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

const priceAnalyticsQuerySchema = z.object({
  categoryId: z.string().optional(),
  counts: z.string().optional(),
  range: z.enum(['7d', '10d', '1m', '1y', 'custom', 'date']).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

router.get(
  '/prices/analytics',
  validate(priceAnalyticsQuerySchema, 'query'),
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
      const todayIso = new Date().toISOString().slice(0, 10);
      const isHistorical =
        (Boolean(date) && date! < todayIso) || (Boolean(endDate) && endDate! < todayIso);
      res.set(
        'Cache-Control',
        isHistorical
          ? 'public, max-age=60, s-maxage=300, stale-while-revalidate=900'
          : 'public, max-age=0, s-maxage=45, stale-while-revalidate=180'
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

const buyersQuerySchema = z.object({
  categoryId: z.string().optional(),
});

router.get('/buyers', validate(buyersQuerySchema, 'query'), async (req, res, next) => {
  try {
    const { categoryId } = req.query as { categoryId?: string };
    const filter: Record<string, unknown> = { isActive: true };
    if (categoryId) {
      if (!Types.ObjectId.isValid(categoryId)) {
        throw new AppError(400, 'Invalid categoryId', 'INVALID_CATEGORY_ID');
      }
      filter.categoryId = new Types.ObjectId(categoryId);
    }

    const [buyers, whatsappSetting] = await Promise.all([
      Buyer.find(filter).select('-__v').sort({ sortOrder: 1 }).lean(),
      AppSetting.findOne({ key: 'whatsapp_config' }).select('value').lean(),
    ]);

    res.set('Cache-Control', 'public, max-age=0, s-maxage=30, stale-while-revalidate=120');
    res.json({
      success: true,
      data: {
        buyers,
        defaultWhatsapp: whatsappSetting?.value ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
});

const sellEventSchema = z.object({
  actionType: z.enum(['sell_open', 'call_click', 'whatsapp_click']),
  categoryId: z.string().optional(),
  buyerId: z.string().optional(),
  count: z.number().int().positive().optional(),
});

router.post('/events/sell', validate(sellEventSchema), async (req, res, next) => {
  try {
    const { actionType, categoryId, buyerId, count } = req.body as z.infer<typeof sellEventSchema>;

    if (categoryId && !Types.ObjectId.isValid(categoryId)) {
      throw new AppError(400, 'Invalid categoryId', 'INVALID_CATEGORY_ID');
    }
    if (buyerId && !Types.ObjectId.isValid(buyerId)) {
      throw new AppError(400, 'Invalid buyerId', 'INVALID_BUYER_ID');
    }

    const created = await SellEvent.create({
      farmerId: null,
      categoryId: categoryId ? new Types.ObjectId(categoryId) : null,
      buyerId: buyerId ? new Types.ObjectId(buyerId) : null,
      actionType,
      count,
    });

    res.status(201).json({ success: true, data: { id: String(created._id) } });
  } catch (err) {
    next(err);
  }
});

export default router;
