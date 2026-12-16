import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { AQUA_STATES } from '../config/states';
import { attachOptionalUser } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { AppSetting, Buyer, Category, SellEvent } from '../models';
import * as priceService from '../services/priceService';
import * as weatherService from '../services/weatherService';
import { AppError } from '../utils/errors';

const router = Router();

// Attach optional user context to all farmer browse routes
router.use(attachOptionalUser);

router.get('/states', (_req, res) => {
  res.json({
    success: true,
    data: AQUA_STATES.map(({ code, name }) => ({ code, name })),
  });
});

router.get('/categories', async (_req, res, next) => {
  try {
    const categories = await Category.find({ isActive: true }).sort({ sortOrder: 1 }).lean();
    res.json({ success: true, data: categories });
  } catch (err) {
    next(err);
  }
});

const pricesQuerySchema = z.object({
  categoryId: z.string().optional(),
  region: z.string().optional(),
});

router.get('/prices', validate(pricesQuerySchema, 'query'), async (req, res, next) => {
  try {
    const { categoryId, region } = req.query as { categoryId?: string; region?: string };
    const result = await priceService.getLivePrices({ categoryId, region });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

const trendQuerySchema = z.object({
  categoryId: z.string().optional(),
  counts: z.string().optional(),
  days: z.coerce.number().int().min(2).max(30).optional(),
  region: z.string().optional(),
});

router.get('/prices/trend', validate(trendQuerySchema, 'query'), async (req, res, next) => {
  try {
    const { categoryId, counts, days, region } = req.query as {
      categoryId?: string;
      counts?: string;
      days?: number;
      region?: string;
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
      region,
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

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
      Buyer.find(filter).sort({ sortOrder: 1 }).lean(),
      AppSetting.findOne({ key: 'whatsapp_config' }).lean(),
    ]);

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
      farmerId: req.user?.sub ? new Types.ObjectId(req.user.sub) : null,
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

const weatherQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90).optional(),
  lon: z.coerce.number().min(-180).max(180).optional(),
});

router.get('/weather', validate(weatherQuerySchema, 'query'), async (req, res, next) => {
  try {
    const { lat, lon } = req.query as { lat?: number; lon?: number };
    const weather = await weatherService.getWeatherForecast(lat, lon);
    res.json({ success: true, data: weather });
  } catch (err) {
    next(err);
  }
});

export default router;
