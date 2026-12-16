import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from '../config/db';
import { env } from '../config/env';
import { DEFAULT_STATE } from '../config/states';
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
    { count: 30, price: 490 },
    { count: 40, price: 430 },
    { count: 50, price: 385 },
    { count: 60, price: 350 },
    { count: 70, price: 320 },
    { count: 80, price: 295 },
    { count: 90, price: 270 },
    { count: 100, price: 250 },
  ];

  const today = new Date();
  const entryOps = [];
  const historyOps = [];

  for (const item of baseRates) {
    const yesterdayDelta = item.count % 20 === 0 ? 5 : -5;

    entryOps.push({
      updateOne: {
        filter: { categoryId: prawnsCategory._id, region: DEFAULT_STATE.code, count: item.count },
        update: {
          $set: {
            price: item.price,
            previousPrice: item.price - yesterdayDelta,
            unit: 'INR/kg',
            updatedBy: admin._id,
          },
        },
        upsert: true,
      },
    });

    for (let offset = 9; offset >= 0; offset -= 1) {
      const d = new Date(today);
      d.setUTCDate(today.getUTCDate() - offset);
      const dateStr = d.toISOString().slice(0, 10);
      const wave = ((9 - offset) % 3) * 5 - 5;
      const histPrice = offset === 0 ? item.price : Math.max(100, item.price + wave);

      historyOps.push({
        updateOne: {
          filter: {
            categoryId: prawnsCategory._id,
            region: DEFAULT_STATE.code,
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

  await Promise.all([
    PriceEntry.deleteMany({ region: { $ne: DEFAULT_STATE.code } }),
    PriceHistory.deleteMany({ region: { $ne: DEFAULT_STATE.code } }),
    AppSetting.deleteMany({ key: 'weather_config' as never }),
    PriceEntry.bulkWrite(entryOps),
    PriceHistory.bulkWrite(historyOps),
  ]);

  const buyerCount = await Buyer.countDocuments();
  if (buyerCount === 0) {
    await Buyer.insertMany([
      {
        categoryId: prawnsCategory._id,
        name: 'Buyer A — Karavali Aqua Traders',
        phone: '+919845011223',
        whatsappNumber: '919845011223',
        address: 'Port Road, Bunder, Mangaluru, Karnataka 575001',
        note: 'Vannamei 30–100 count spot payment',
        sortOrder: 1,
        isActive: true,
      },
      {
        categoryId: prawnsCategory._id,
        name: 'Buyer B — Udupi Marine Exports',
        phone: '+919845099887',
        whatsappNumber: '919845099887',
        address: 'NH-66 Malpe Fisheries Zone, Udupi, Karnataka 576108',
        note: 'Cold chain pickup available across Karnataka',
        sortOrder: 2,
        isActive: true,
      },
      {
        categoryId: fishCategory._id,
        name: 'Buyer C — Karwar Fresh Fish Depot',
        phone: '+919845055443',
        whatsappNumber: '919845055443',
        address: 'Baithkol Harbor Road, Karwar, Karnataka 581302',
        note: 'Rohu, Catla & Coastal fish bulk buyers',
        sortOrder: 1,
        isActive: true,
      },
    ]);
  }

  await AppSetting.findOneAndUpdate(
    { key: 'whatsapp_config' },
    {
      $setOnInsert: {
        value: {
          number: '919845011223',
          defaultMessage: 'I am interested in selling my prawns/fish harvest in Karnataka.',
        },
        updatedBy: admin._id,
      },
    },
    { upsert: true }
  );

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
