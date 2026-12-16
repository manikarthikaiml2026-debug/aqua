import { Types } from 'mongoose';
import { DEFAULT_STATE } from '../config/states';
import { AuditLog, Buyer, Category, PriceEntry, PriceHistory, SellEvent } from '../models';
import { AppError } from '../utils/errors';

export type AnalyticsRange = '7d' | '10d' | '1m' | '1y' | 'custom' | 'date';

function toDateStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function resolveAnalyticsDateWindow(params: {
  range: AnalyticsRange;
  startDate?: string;
  endDate?: string;
  date?: string;
}): { startDateStr: string; endDateStr: string } {
  const now = new Date();
  const endDateStr = toDateStr(now);

  if (params.range === 'date') {
    if (!params.date) {
      throw new AppError(400, 'date (YYYY-MM-DD) is required for single-date lookup', 'INVALID_DATE');
    }
    return { startDateStr: params.date, endDateStr: params.date };
  }

  if (params.range === 'custom') {
    if (!params.startDate || !params.endDate) {
      throw new AppError(
        400,
        'startDate and endDate (YYYY-MM-DD) are required for custom range',
        'INVALID_DATE_RANGE'
      );
    }
    if (params.startDate > params.endDate) {
      throw new AppError(400, 'startDate must be before or equal to endDate', 'INVALID_DATE_RANGE');
    }
    return { startDateStr: params.startDate, endDateStr: params.endDate };
  }

  const daysMap: Record<'7d' | '10d' | '1m' | '1y', number> = {
    '7d': 7,
    '10d': 10,
    '1m': 30,
    '1y': 365,
  };
  const days = daysMap[params.range];
  const start = new Date(now);
  start.setUTCDate(now.getUTCDate() - (days - 1));
  return { startDateStr: toDateStr(start), endDateStr };
}

/**
 * Shared count-wise Bar + Line price analytics for Karnataka (KA).
 * Used by both public Farmer analytics and Admin analytics without leaking user/admin IDs.
 */
export async function getPriceAnalytics(params: {
  categoryId?: string;
  counts?: number[];
  range?: AnalyticsRange;
  startDate?: string;
  endDate?: string;
  date?: string;
}) {
  const range: AnalyticsRange = params.date ? 'date' : params.range ?? '10d';
  const region = DEFAULT_STATE.code;
  const { startDateStr, endDateStr } = resolveAnalyticsDateWindow({
    range,
    startDate: params.startDate,
    endDate: params.endDate,
    date: params.date,
  });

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
    if (!defaultCat) {
      return {
        meta: {
          range,
          startDate: startDateStr,
          endDate: endDateStr,
          region,
          stateName: DEFAULT_STATE.name,
        },
        countBars: [],
        lineSeries: [],
      };
    }
    categoryObjectId = defaultCat._id;
  }

  const baseMatch = {
    categoryId: categoryObjectId,
    region,
    date: { $gte: startDateStr, $lte: endDateStr },
  };

  // Bar graph: aggregates each shrimp count (30..100) across the selected time period
  let barAgg = await PriceHistory.aggregate([
    { $match: baseMatch },
    { $sort: { date: 1 } },
    {
      $group: {
        _id: '$count',
        countLabel: { $last: '$countLabel' },
        latestPrice: { $last: '$price' },
        latestDate: { $last: '$date' },
        avgPrice: { $avg: '$price' },
        minPrice: { $min: '$price' },
        maxPrice: { $max: '$price' },
        updateCount: { $sum: 1 },
      },
    },
    { $sort: { _id: -1 } },
  ]);

  let exactDateMatch = true;
  if (range === 'date' && barAgg.length === 0) {
    exactDateMatch = false;
    // Carry forward the latest effective price on or before the searched date
    barAgg = await PriceHistory.aggregate([
      {
        $match: {
          categoryId: categoryObjectId,
          region,
          date: { $lte: startDateStr },
        },
      },
      { $sort: { date: 1 } },
      {
        $group: {
          _id: '$count',
          latestPrice: { $last: '$price' },
          latestDate: { $last: '$date' },
          avgPrice: { $last: '$price' },
          minPrice: { $last: '$price' },
          maxPrice: { $last: '$price' },
          updateCount: { $sum: 1 },
        },
      },
      { $sort: { _id: -1 } },
    ]);
  }

  const countBars = barAgg.map((row) => ({
    count: Number(row._id),
    countLabel: row.countLabel ? String(row.countLabel) : undefined,
    latestPrice: Math.round(row.latestPrice),
    avgPrice: Math.round(row.avgPrice),
    minPrice: Math.round(row.minPrice),
    maxPrice: Math.round(row.maxPrice),
    updateCount: Number(row.updateCount),
    latestDate: String(row.latestDate),
  }));

  const labelByCount = new Map<number, string>();
  for (const b of countBars) {
    if (b.countLabel) labelByCount.set(b.count, b.countLabel);
  }

  const targetCounts =
    params.counts && params.counts.length > 0 ? params.counts : [100, 90, 80];

  const useMonthlyBuckets = range === '1y';
  const rawPoints = await PriceHistory.aggregate([
    {
      $match: {
        ...baseMatch,
        count: { $in: targetCounts },
      },
    },
    {
      $group: {
        _id: {
          count: '$count',
          bucket: useMonthlyBuckets ? { $substrBytes: ['$date', 0, 7] } : '$date',
        },
        price: { $avg: '$price' },
      },
    },
    { $sort: { '_id.bucket': 1 } },
  ]);

  const groupedLine = new Map<number, Array<{ date: string; price: number }>>();
  for (const c of targetCounts) groupedLine.set(c, []);
  if (range === 'date' && !exactDateMatch) {
    for (const bar of countBars) {
      if (groupedLine.has(bar.count)) {
        groupedLine.get(bar.count)!.push({
          date: startDateStr,
          price: bar.latestPrice,
        });
      }
    }
  } else {
    for (const row of rawPoints) {
      const cnt = Number(row._id.count);
      if (!groupedLine.has(cnt)) groupedLine.set(cnt, []);
      groupedLine.get(cnt)!.push({
        date: String(row._id.bucket),
        price: Math.round(row.price),
      });
    }
  }

  const lineSeries = targetCounts.map((cnt) => {
    const pts = groupedLine.get(cnt) ?? [];
    const prices = pts.map((p) => p.price);
    return {
      count: cnt,
      countLabel: labelByCount.get(cnt),
      points: pts,
      min: prices.length ? Math.min(...prices) : 0,
      max: prices.length ? Math.max(...prices) : 0,
      latest: prices.length ? prices[prices.length - 1] : 0,
    };
  });

  return {
    meta: {
      range,
      startDate: startDateStr,
      endDate: endDateStr,
      searchedDate: range === 'date' ? startDateStr : undefined,
      exactDateMatch: range === 'date' ? exactDateMatch : undefined,
      region,
      stateName: DEFAULT_STATE.name,
      categoryId: String(categoryObjectId),
    },
    countBars,
    lineSeries,
  };
}

export async function getAdminAnalyticsSummary(days = 10) {
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - (days - 1));
  since.setUTCHours(0, 0, 0, 0);

  const [
    actionTotals,
    dailyBreakdown,
    buyerBreakdown,
    totalBuyers,
    totalCategories,
    totalPriceCounts,
    recentAuditLogs,
  ] = await Promise.all([
    SellEvent.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: '$actionType', count: { $sum: 1 } } },
    ]),
    SellEvent.aggregate([
      { $match: { createdAt: { $gte: since } } },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            actionType: '$actionType',
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.date': 1 } },
    ]),
    SellEvent.aggregate([
      { $match: { createdAt: { $gte: since }, buyerId: { $ne: null } } },
      {
        $group: {
          _id: '$buyerId',
          clicks: { $sum: 1 },
        },
      },
      { $sort: { clicks: -1 } },
      { $limit: 5 },
      {
        $lookup: {
          from: 'buyers',
          localField: '_id',
          foreignField: '_id',
          as: 'buyer',
        },
      },
      {
        $project: {
          buyerId: '$_id',
          clicks: 1,
          name: { $ifNull: [{ $arrayElemAt: ['$buyer.name', 0] }, 'Deleted Buyer'] },
        },
      },
    ]),
    Buyer.countDocuments({ isActive: true }),
    Category.countDocuments({ isActive: true }),
    PriceEntry.countDocuments({ region: DEFAULT_STATE.code }),
    AuditLog.find({}).sort({ createdAt: -1 }).limit(5).select('-__v').lean(),
  ]);

  const countsByAction: Record<string, number> = {
    sell_open: 0,
    call_click: 0,
    whatsapp_click: 0,
  };
  for (const row of actionTotals) {
    countsByAction[row._id] = row.count;
  }

  return {
    periodDays: days,
    sellButtonClicks: countsByAction.sell_open,
    callClicks: countsByAction.call_click,
    whatsappClicks: countsByAction.whatsapp_click,
    totalInteractions:
      countsByAction.sell_open + countsByAction.call_click + countsByAction.whatsapp_click,
    activeBuyers: totalBuyers,
    activeCategories: totalCategories,
    trackedPriceCounts: totalPriceCounts,
    topBuyers: buyerBreakdown,
    dailyBreakdown,
    recentUpdates: recentAuditLogs,
  };
}
