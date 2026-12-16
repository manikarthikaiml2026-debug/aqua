import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from '../config/db';
import { env } from '../config/env';
import { AQUA_STATES } from '../config/states';
import {
  AppSetting,
  Buyer,
  Category,
  PriceEntry,
  PriceHistory,
  User,
} from '../models';

export async function seedDatabase() {
  const adminEmail = env.ADMIN_EMAIL.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(env.ADMIN_PASSWORD, 10);

  const admin = await User.findOneAndUpdate(
    { email: adminEmail },
    {
      $set: {
        name: env.ADMIN_NAME,
        email: adminEmail,
        passwordHash,
        role: 'admin',
        isActive: true,
      },
    },
    { upsert: true, new: true }
  );

  const categoryDefs = [
    {
      slug: 'prawns-buyers',
      type: 'price_list' as const,
      icon: 'fish',
      sortOrder: 1,
      name: {
        en: 'Prawns Buyers & Rates',
        te: 'రొయ్యల ధరలు & కొనుగోలుదారులు',
        kn: 'ಸೀಗಡಿ ದರಗಳು ಮತ್ತು ಖರೀದಿದಾರರು',
        hi: 'झींगा भाव और खरीदार',
        ta: 'இறால் விலை & வாங்குபவர்கள்',
        ml: 'ചെമ്മീൻ വിലയും വാങ്ങുന്നവരും',
      },
    },
    {
      slug: 'fish-buyers',
      type: 'buyers' as const,
      icon: 'water',
      sortOrder: 2,
      name: {
        en: 'Fish Buyers',
        te: 'చేపల కొనుగోలుదారులు',
        kn: 'ಮೀನು ಖರೀದಿದಾರರು',
        hi: 'मछली खरीदार',
        ta: 'மீன் வாங்குபவர்கள்',
        ml: 'മത്സ്യം വാങ്ങുന്നവർ',
      },
    },
    {
      slug: 'calculator',
      type: 'calculator' as const,
      icon: 'calculator',
      sortOrder: 3,
      name: {
        en: 'Aqua Calculator',
        te: 'ఆక్వా కాలిక్యులేటర్',
        kn: 'ಆಕ್ವಾ ಕ್ಯಾಲ್ಕುಲೇಟರ್',
        hi: 'एक्वा कैलकुलेटर',
        ta: 'அக்வா கால்குலேட்டர்',
        ml: 'അക്വ കാൽക്കുലേറ്റർ',
      },
    },
  ];

  const categories = [];
  for (const cat of categoryDefs) {
    const doc = await Category.findOneAndUpdate(
      { slug: cat.slug },
      { $set: { ...cat, isActive: true } },
      { upsert: true, new: true }
    );
    categories.push(doc);
  }

  const prawnsCategory = categories[0];
  const fishCategory = categories[1];

  const baseRates: Array<{ count: number; price: number }> = [
    { count: 30, price: 480 },
    { count: 40, price: 420 },
    { count: 50, price: 375 },
    { count: 60, price: 340 },
    { count: 70, price: 310 },
    { count: 80, price: 285 },
    { count: 90, price: 260 },
    { count: 100, price: 240 },
  ];

  const today = new Date();
  const entryOps = [];
  const historyOps = [];

  for (const state of AQUA_STATES) {
    for (const item of baseRates) {
      const statePrice = Math.max(100, item.price + state.offsetDelta);
      const yesterdayDelta = item.count % 20 === 0 ? 5 : -5;

      entryOps.push({
        updateOne: {
          filter: { categoryId: prawnsCategory._id, region: state.code, count: item.count },
          update: {
            $set: {
              price: statePrice,
              previousPrice: statePrice - yesterdayDelta,
              unit: 'INR/kg',
              updatedBy: admin._id,
            },
          },
          upsert: true,
        },
      });

      // Seed 10 days of price trend data per state
      for (let offset = 9; offset >= 0; offset -= 1) {
        const d = new Date(today);
        d.setUTCDate(today.getUTCDate() - offset);
        const dateStr = d.toISOString().slice(0, 10);
        const wave = ((9 - offset) % 3) * 5 - 5;
        const histPrice = offset === 0 ? statePrice : Math.max(100, statePrice + wave);

        historyOps.push({
          updateOne: {
            filter: {
              categoryId: prawnsCategory._id,
              region: state.code,
              count: item.count,
              date: dateStr,
            },
            update: {
              $set: {
                price: histPrice,
                updatedBy: admin._id,
                recordedAt: d,
              },
            },
            upsert: true,
          },
        });
      }
    }
  }

  await Promise.all([
    PriceEntry.deleteMany({ region: 'all' }),
    PriceHistory.deleteMany({ region: 'all' }),
    PriceEntry.bulkWrite(entryOps),
    PriceHistory.bulkWrite(historyOps),
  ]);

  const buyerCount = await Buyer.countDocuments();
  if (buyerCount === 0) {
    await Buyer.insertMany([
      {
        categoryId: prawnsCategory._id,
        name: 'Buyer A — Sri Sai Aqua Traders',
        phone: '+919848011223',
        whatsappNumber: '919848011223',
        address: 'Plot 14, Aqua Market Road, Bhimavaram, AP 534201',
        note: 'Vannamei 30–100 count spot payment',
        sortOrder: 1,
        isActive: true,
      },
      {
        categoryId: prawnsCategory._id,
        name: 'Buyer B — Godavari Marine Exports',
        phone: '+919848099887',
        whatsappNumber: '919848099887',
        address: 'NH-216 Bypass, Kakinada Coastal Zone, AP 533001',
        note: 'Cold chain pickup available',
        sortOrder: 2,
        isActive: true,
      },
      {
        categoryId: fishCategory._id,
        name: 'Buyer C — Krishna Fresh Fish Depot',
        phone: '+919848055443',
        whatsappNumber: '919848055443',
        address: 'Harbor Gate 2, Machilipatnam, AP 521001',
        note: 'Rohu, Catla & Pangasius bulk buyers',
        sortOrder: 1,
        isActive: true,
      },
    ]);
  }

  await Promise.all([
    AppSetting.findOneAndUpdate(
      { key: 'whatsapp_config' },
      {
        $setOnInsert: {
          value: {
            number: '919848011223',
            defaultMessage: 'I am interested in selling my prawns/fish harvest.',
          },
          updatedBy: admin._id,
        },
      },
      { upsert: true }
    ),
    AppSetting.findOneAndUpdate(
      { key: 'weather_config' },
      {
        $setOnInsert: {
          value: {
            provider: env.DEFAULT_WEATHER_PROVIDER,
            apiUrl: env.DEFAULT_WEATHER_API_URL,
            apiKeyEncrypted: '',
            defaultLat: env.DEFAULT_WEATHER_LAT,
            defaultLon: env.DEFAULT_WEATHER_LON,
            locationName: env.DEFAULT_WEATHER_LOCATION_NAME,
          },
          updatedBy: admin._id,
        },
      },
      { upsert: true }
    ),
  ]);

  return { adminId: String(admin._id), prawnsCategoryId: String(prawnsCategory._id) };
}

if (require.main === module) {
  connectDB()
    .then(() => seedDatabase())
    .then((res) => {
      // eslint-disable-next-line no-console
      console.log('Seed completed:', res);
      return disconnectDB();
    })
    .catch((err) => {
      // eslint-disable-next-line no-console
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
