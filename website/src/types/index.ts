export type SupportedLanguage = 'en' | 'te' | 'kn' | 'hi' | 'ta' | 'ml';

export type CategoryType = 'price_list' | 'buyers' | 'calculator';

export type AdminSection = 'analytics' | 'prices' | 'buyers' | 'settings';

export interface LocalizedLabel {
  en: string;
  te?: string;
  kn?: string;
  hi?: string;
  ta?: string;
  ml?: string;
}

export interface StateItem {
  code: string;
  name: string;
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
  points: TrendPoint[];
  min: number;
  max: number;
  latest: number;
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

export interface WeatherData {
  locationName: string;
  latitude: number;
  longitude: number;
  temperatureC: number;
  humidity: number;
  windKmh: number;
  precipitationMm: number;
  condition: string;
  pondAdvisoryKey: 'clear' | 'rain_watch' | 'heat_watch' | 'wind_watch';
  provider: string;
  fetchedAt: string;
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
