import { Types } from 'mongoose';
import { normalizeRegion } from '../config/states';
import { AuditLog, Category, PriceEntry, PriceHistory } from '../models';
import { AppError } from '../utils/errors';
import { clearAnalyticsCache } from './analyticsService';

function toUtcDateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

async function getPreviousPricesByCount(
  categoryId: Types.ObjectId,
  region: string,
  counts: number[],
  beforeDate: string
): Promise<Map<number, number>> {
  if (counts.length === 0) return new Map();

  // Uses compound index { categoryId: 1, region: 1, count: 1, date: -1 }
  const rows = await PriceHistory.aggregate<{ _id: number; price: number }>([
    {
      $match: {
        categoryId,
        region,
        count: { $in: counts },
        date: { $lt: beforeDate },
      },
    },
    { $sort: { count: 1, date: -1 } },
    { $group: { _id: '$count', price: { $first: '$price' } } },
  ]);

  return new Map<number, number>(rows.map((r): [number, number] => [r._id, r.price]));
}

export async function getLivePrices(params: { categoryId?: string; region?: string }) {
  const region = normalizeRegion(params.region);
  let categoryObjectId: Types.ObjectId | null = null;

  if (params.categoryId) {
    if (!Types.ObjectId.isValid(params.categoryId)) {
      throw new AppError(400, 'Invalid categoryId', 'INVALID_CATEGORY_ID');
    }
    categoryObjectId = new Types.ObjectId(params.categoryId);
  } else {
    const defaultCat = await Category.findOne({ isActive: true, type: 'price_list' })
      .sort({ sortOrder: 1 })
      .lean();
    if (!defaultCat) return { category: null, items: [], updatedAt: null };
    categoryObjectId = defaultCat._id;
  }

  const [category, items] = await Promise.all([
    Category.findById(categoryObjectId).select('-__v').lean(),
    PriceEntry.find({ categoryId: categoryObjectId, region })
      .select('-updatedBy -__v')
      .sort({ count: -1 })
      .lean(),
  ]);

  const latestUpdatedAt =
    items.length > 0
      ? items.reduce((max, item) => (item.updatedAt > max ? item.updatedAt : max), items[0].updatedAt)
      : null;

  // Always derive previousPrice from the latest PriceHistory entry strictly before the latest update date
  // so repeated same-day saves or backdated edits never wipe out the Change column.
  let enrichedItems = items;
  if (items.length > 0 && latestUpdatedAt) {
    const latestDate = toUtcDateString(new Date(latestUpdatedAt));
    const prevByCount = await getPreviousPricesByCount(
      categoryObjectId,
      region,
      items.map((i) => i.count),
      latestDate
    );
    enrichedItems = items.map((item) => ({
      ...item,
      previousPrice: prevByCount.has(item.count)
        ? prevByCount.get(item.count)!
        : item.previousPrice,
    }));
  }

  return {
    category,
    region,
    items: enrichedItems,
    updatedAt: latestUpdatedAt,
  };
}

export async function getPriceTrend(params: {
  categoryId?: string;
  counts?: number[];
  days?: number;
  region?: string;
}) {
  const region = normalizeRegion(params.region);
  const days = Math.min(30, Math.max(2, params.days ?? 10));
  const counts = params.counts && params.counts.length > 0 ? params.counts : [100, 90, 80];

  let categoryObjectId: Types.ObjectId | null = null;
  if (params.categoryId) {
    if (!Types.ObjectId.isValid(params.categoryId)) {
      throw new AppError(400, 'Invalid categoryId', 'INVALID_CATEGORY_ID');
    }
    categoryObjectId = new Types.ObjectId(params.categoryId);
  } else {
    const defaultCat = await Category.findOne({ isActive: true, type: 'price_list' })
      .sort({ sortOrder: 1 })
      .lean();
    if (!defaultCat) return { days, counts, series: [] };
    categoryObjectId = defaultCat._id;
  }

  const startDate = new Date();
  startDate.setUTCDate(startDate.getUTCDate() - (days - 1));
  const startDateStr = toUtcDateString(startDate);

  // Uses compound index { categoryId: 1, region: 1, count: 1, date: -1 }
  const rows = await PriceHistory.find({
    categoryId: categoryObjectId,
    region,
    count: { $in: counts },
    date: { $gte: startDateStr },
  })
    .sort({ date: 1 })
    .lean();

  const grouped = new Map<number, Array<{ date: string; price: number }>>();
  for (const c of counts) grouped.set(c, []);
  for (const row of rows) {
    const arr = grouped.get(row.count);
    if (arr) {
      arr.push({ date: row.date, price: row.price });
    }
  }

  const series = counts.map((count) => {
    const points = grouped.get(count) ?? [];
    const prices = points.map((p) => p.price);
    return {
      count,
      points,
      min: prices.length ? Math.min(...prices) : 0,
      max: prices.length ? Math.max(...prices) : 0,
      latest: prices.length ? prices[prices.length - 1] : 0,
    };
  });

  return { days, counts, region, series };
}

export async function bulkUpdatePrices(params: {
  adminId: string;
  categoryId: string;
  region?: string;
  unit?: string;
  date?: string;
  items: Array<{ count: number; countLabel?: string; price: number }>;
}) {
  if (!Types.ObjectId.isValid(params.categoryId)) {
    throw new AppError(400, 'Invalid categoryId', 'INVALID_CATEGORY_ID');
  }
  const category = await Category.findById(params.categoryId).lean();
  if (!category) {
    throw new AppError(404, 'Category not found', 'CATEGORY_NOT_FOUND');
  }

  const region = normalizeRegion(params.region);
  const unit = params.unit?.trim() || 'INR/kg';
  const todayStr = toUtcDateString(new Date());
  const targetDate = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : todayStr;
  const isBackdated = targetDate < todayStr;

  const existingEntries = await PriceEntry.find({
    categoryId: category._id,
    region,
    count: { $in: params.items.map((i) => i.count) },
  }).lean();

  const existingByCount = new Map<number, number>(
    existingEntries.map((e) => [e.count, e.price])
  );

  const historyOps = params.items.map((item) => {
    const label = item.countLabel?.trim() || (item.count === 30 ? '20-30' : String(item.count));
    return {
      updateOne: {
        filter: { categoryId: category._id, region, count: item.count, date: targetDate },
        update: {
          $set: {
            countLabel: label,
            price: item.price,
            updatedBy: new Types.ObjectId(params.adminId),
            recordedAt: new Date(),
          },
        },
        upsert: true,
      },
    };
  });

  const dbOps: Array<Promise<unknown>> = [
    PriceHistory.bulkWrite(historyOps),
    AuditLog.create({
      adminId: new Types.ObjectId(params.adminId),
      entityType: 'price',
      entityId: String(category._id),
      action: isBackdated ? 'BACKDATE_PRICES' : 'BULK_UPDATE_PRICES',
      summary: isBackdated
        ? `Updated ${params.items.length} count prices for ${category.name.en} [${region}] on ${targetDate}`
        : `Updated ${params.items.length} count prices for ${category.name.en} [${region}]`,
      diff: {
        category: category.name.en,
        region,
        date: targetDate,
        backdated: isBackdated,
        changes: params.items.map((i) => ({
          count: i.count,
          oldPrice: existingByCount.get(i.count) ?? null,
          newPrice: i.price,
        })),
      },
    }),
  ];

  // Only overwrite live PriceEntry rates when updating today (or future) —
  // backdating a past date updates history/analytics without clobbering today's rates.
  if (!isBackdated) {
    const prevHistoryByCount = await getPreviousPricesByCount(
      category._id,
      region,
      params.items.map((i) => i.count),
      targetDate
    );
    const entryOps = params.items.map((item) => {
      const prev = prevHistoryByCount.has(item.count)
        ? prevHistoryByCount.get(item.count)!
        : existingByCount.get(item.count) ?? item.price;
      const label = item.countLabel?.trim() || (item.count === 30 ? '20-30' : String(item.count));
      return {
        updateOne: {
          filter: { categoryId: category._id, region, count: item.count },
          update: {
            $set: {
              countLabel: label,
              price: item.price,
              previousPrice: prev,
              unit,
              updatedBy: new Types.ObjectId(params.adminId),
            },
          },
          upsert: true,
        },
      };
    });
    dbOps.push(PriceEntry.bulkWrite(entryOps));
  }

  await Promise.all(dbOps);
  clearAnalyticsCache();

  return getLivePrices({ categoryId: String(category._id), region });
}

export async function deletePriceCount(params: {
  adminId: string;
  categoryId: string;
  count: number;
  region?: string;
}) {
  if (!Types.ObjectId.isValid(params.categoryId)) {
    throw new AppError(400, 'Invalid categoryId', 'INVALID_CATEGORY_ID');
  }
  if (!Number.isFinite(params.count) || params.count <= 0 || params.count > 1000) {
    throw new AppError(400, 'Invalid count value', 'INVALID_COUNT');
  }

  const category = await Category.findById(params.categoryId).lean();
  if (!category) {
    throw new AppError(404, 'Category not found', 'CATEGORY_NOT_FOUND');
  }

  const region = normalizeRegion(params.region);
  const todayStr = toUtcDateString(new Date());

  const deletedEntry = await PriceEntry.findOneAndDelete({
    categoryId: category._id,
    region,
    count: params.count,
  }).lean();

  // Remove today's history record so today's removal reflects immediately in analytics,
  // while keeping previous dates intact for historical comparison.
  const deletedHistory = await PriceHistory.deleteMany({
    categoryId: category._id,
    region,
    count: params.count,
    date: todayStr,
  });

  if (!deletedEntry && deletedHistory.deletedCount === 0) {
    throw new AppError(404, 'Count entry not found', 'COUNT_NOT_FOUND');
  }
  clearAnalyticsCache();

  const displayLabel = deletedEntry?.countLabel || (params.count === 30 ? '20-30' : String(params.count));
  await AuditLog.create({
    adminId: new Types.ObjectId(params.adminId),
    entityType: 'price',
    entityId: String(category._id),
    action: 'DELETE_PRICE_COUNT',
    summary: `Removed ${displayLabel} count from ${category.name.en} [${region}]`,
    diff: {
      category: category.name.en,
      region,
      date: todayStr,
      count: params.count,
      countLabel: displayLabel,
      previousPrice: deletedEntry?.price ?? null,
    },
  });

  return {
    deletedCount: params.count,
    countLabel: displayLabel,
    removedHistoryToday: deletedHistory.deletedCount,
    live: await getLivePrices({ categoryId: String(category._id), region }),
  };
}
