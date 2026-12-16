export type SupportedLanguage = 'en' | 'te' | 'kn';

export type CategoryType = 'price_list' | 'buyers' | 'calculator';

export type AdminSection = 'analytics' | 'prices' | 'buyers' | 'settings';

export type AnalyticsRange = '7d' | '10d' | '1m' | '1y' | 'custom' | 'date';

export interface LocalizedLabel {
  en: string;
  te?: string;
  kn?: string;
}

export interface CategoryItem {
  _id: string;
  slug: string;
  name: LocalizedLabel;
  type: CategoryType;
  icon: string;
  sortOrder: number;
  isActive: boolean;
}

export interface PriceItem {
  _id: string;
  categoryId: string;
  count: number;
  countLabel?: string;
  price: number;
  previousPrice: number;
  unit: string;
  region?: string;
  updatedAt: string;
}

export interface TrendPoint {
  date: string;
  price: number;
}

export interface TrendSeries {
  count: number;
  countLabel?: string;
  points: TrendPoint[];
  min: number;
  max: number;
  latest: number;
}

export interface CountBarPoint {
  count: number;
  countLabel?: string;
  latestPrice: number;
  avgPrice: number;
  minPrice: number;
  maxPrice: number;
  updateCount: number;
  latestDate: string;
}

export interface PriceAnalyticsPayload {
  meta: {
    range: AnalyticsRange;
    startDate: string;
    endDate: string;
    searchedDate?: string;
    exactDateMatch?: boolean;
    region: string;
    stateName: string;
    categoryId?: string;
  };
  countBars: CountBarPoint[];
  lineSeries: TrendSeries[];
}

export interface BuyerItem {
  _id: string;
  categoryId: string | { _id: string; name?: LocalizedLabel; slug?: string };
  name: string;
  phone: string;
  whatsappNumber: string;
  address: string;
  note?: string;
  sortOrder: number;
  isActive: boolean;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: 'farmer' | 'admin';
  language: SupportedLanguage;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: PaginationMeta;
}
