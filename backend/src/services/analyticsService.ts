import { Types } from 'mongoose';
import { AQUA_STATES, normalizeRegion } from '../config/states';
import { AuditLog, Buyer, Category, PriceEntry, PriceHistory, SellEvent } from '../models';
import { AppError } from '../utils/errors';

export type AnalyticsRange = '7d' | '10d' | '1m' | '1y' | 'custom';

function toDateStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function resolveDateWindow(params: {
  range: AnalyticsRange;
  startDate?: string;
  endDate?: string;
}): { startDateStr: string; endDateStr: string } {
  const now = new Date();
  const endDateStr = toDateStr(now);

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

  const daysMap: Record<Exclude<AnalyticsRange, 'custom'>, number> = {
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

export async function getAdminPriceUpdateAnalytics(params: {
  categoryId?: string;
  count?: number;
  range?: AnalyticsRange;
  startDate?: string;
  endDate?: string;
  region?: string;
}) {
  const range: AnalyticsRange = params.range ?? '10d';
  const count = params.count ?? 40;
  const requestedRegion = params.region?.trim().toUpperCase() || 'ALL';
  const { startDateStr, endDateStr } = resolveDateWindow({
    range,
    startDate: params.startDate,
    endDate: params.endDate,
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
        meta: { range, startDate: startDateStr, endDate: endDateStr, count, region: requestedRegion },
        stateBars: [],
        lineSeries: [],
      };
    }
    categoryObjectId = defaultCat._id;
  }

  const baseMatch: Record<string, unknown> = {
    categoryId: categoryObjectId,
    count,
    date: { $gte: startDateStr, $lte: endDateStr },
  };

  // Bar graph aggregates each state across the chosen range
  const barAgg = await PriceHistory.aggregate([
    { $match: baseMatch },
    { $sort: { date: 1 } },
    {
      $group: {
        _id: '$region',
        latestPrice: { $last: '$price' },
        latestDate: { $last: '$date' },
        avgPrice: { $avg: '$price' },
        minPrice: { $min: '$price' },
        maxPrice: { $max: '$price' },
        updateCount: { $sum: 1 },
      },
    },
  ]);

  const barMap = new Map<string, (typeof barAgg)[number]>(barAgg.map((b) => [b._id, b]));
  const stateBars = AQUA_STATES.map((st) => {
    const row = barMap.get(st.code);
    return {
      region: st.code,
      stateName: st.name,
      latestPrice: row ? Math.round(row.latestPrice) : 0,
      avgPrice: row ? Math.round(row.avgPrice) : 0,
      minPrice: row ? Math.round(row.minPrice) : 0,
      maxPrice: row ? Math.round(row.maxPrice) : 0,
      updateCount: row ? row.updateCount : 0,
      latestDate: row ? row.latestDate : null,
    };
  });

  // Line graph points (filtered by region if specific state is chosen)
  const lineMatch =
    requestedRegion === 'ALL'
      ? baseMatch
      : { ...baseMatch, region: normalizeRegion(requestedRegion) };

  const useMonthlyBuckets = range === '1y';
  const rawPoints = await PriceHistory.aggregate([
    { $match: lineMatch },
    {
      $group: {
        _id: {
          region: '$region',
          bucket: useMonthlyBuckets ? { $substrBytes: ['$date', 0, 7] } : '$date',
        },
        price: { $avg: '$price' },
      },
    },
    { $sort: { '_id.bucket': 1 } },
  ]);

  const groupedLine = new Map<string, Array<{ date: string; price: number }>>();
  for (const row of rawPoints) {
    const reg = String(row._id.region);
    if (!groupedLine.has(reg)) groupedLine.set(reg, []);
    groupedLine.get(reg)!.push({
      date: String(row._id.bucket),
      price: Math.round(row.price),
    });
  }

  const targetRegions =
    requestedRegion === 'ALL'
      ? AQUA_STATES.map((s) => s.code).filter((code) => groupedLine.has(code))
      : [normalizeRegion(requestedRegion)];

  const lineSeries = targetRegions.map((reg) => {
    const pts = groupedLine.get(reg) ?? [];
    const prices = pts.map((p) => p.price);
    return {
      region: reg,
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
      count,
      region: requestedRegion,
      categoryId: String(categoryObjectId),
    },
    stateBars,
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
    PriceEntry.countDocuments({}),
    AuditLog.find({}).sort({ createdAt: -1 }).limit(5).lean(),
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
