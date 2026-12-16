import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';

const mockEmailsSend = jest.fn().mockResolvedValue({ data: { id: 'mock_email_123' }, error: null });

jest.mock('resend', () => ({
  Resend: jest.fn().mockImplementation(() => ({
    emails: {
      send: mockEmailsSend,
    },
  })),
}));

process.env.RESEND_API_KEY = 're_test_mock_key_12345';
process.env.NODE_ENV = 'test';

import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { PriceHistory, User } from '../src/models';
import { seedDatabase } from '../src/scripts/seed';

let mongoServer: MongoMemoryServer;
const app = createApp();

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create({
    binary: { arch: process.arch === 'arm64' ? 'x64' : process.arch },
  });
  await mongoose.connect(mongoServer.getUri(), { autoIndex: true });
  await Promise.all(
    Object.values(mongoose.models).map((m) => m.syncIndexes())
  );
  await seedDatabase();
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(() => {
  mockEmailsSend.mockClear();
});

describe('AquaPrice Backend API, Middleware, Indexing & Pagination', () => {
  let adminToken = '';
  let farmerToken = '';
  let prawnsCategoryId = '';
  let createdBuyerId = '';

  it('uses IXSCAN (no COLLSCAN) on user email login and 10-day price trend queries', async () => {
    const userExplain = await User.collection
      .find({ email: env.ADMIN_EMAIL.toLowerCase() })
      .explain('executionStats');
    const userPlan = JSON.stringify(userExplain);
    expect(userPlan).toContain('IXSCAN');
    expect(userPlan).not.toContain('"stage":"COLLSCAN"');

    const trendExplain = await PriceHistory.collection
      .find({ region: 'AP', count: { $in: [100, 90, 80] }, date: { $gte: '2026-01-01' } })
      .explain('executionStats');
    const trendPlan = JSON.stringify(trendExplain);
    expect(trendPlan).toContain('IXSCAN');
  });

  it('authenticates hidden admin email directly into admin role', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({
      identifier: env.ADMIN_EMAIL,
      password: env.ADMIN_PASSWORD,
    });
    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe('admin');
    expect(res.body.data.accessToken).toBeTruthy();
    adminToken = res.body.data.accessToken;
  });

  it('blocks farmer registration with reserved admin email and forces farmer role', async () => {
    const reservedRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Fake Admin',
      email: env.ADMIN_EMAIL,
      password: 'Password123!',
    });
    expect(reservedRes.status).toBe(403);

    const farmerRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Raju Farmer',
      email: 'raju.farmer@example.com',
      phone: '+919999988888',
      password: 'FarmerPass123!',
      language: 'te',
    });
    expect(farmerRes.status).toBe(201);
    expect(farmerRes.body.data.user.role).toBe('farmer');
    farmerToken = farmerRes.body.data.accessToken;
  });

  it('protects every admin route with JWT & admin authorization middleware', async () => {
    const noAuth = await request(app).get('/api/v1/admin/analytics/summary');
    expect(noAuth.status).toBe(401);

    const farmerAttempt = await request(app)
      .get('/api/v1/admin/analytics/summary')
      .set('Authorization', `Bearer ${farmerToken}`);
    expect(farmerAttempt.status).toBe(403);
  });

  it('returns states, seeded categories, state-wise count prices, and 10-day price trend (100, 90, 80)', async () => {
    const statesRes = await request(app).get('/api/v1/states');
    expect(statesRes.status).toBe(200);
    expect(statesRes.body.data.some((s: { code: string }) => s.code === 'AP')).toBe(true);
    expect(statesRes.body.data.some((s: { code: string }) => s.code === 'KA')).toBe(true);

    const catRes = await request(app).get('/api/v1/categories');
    expect(catRes.status).toBe(200);
    expect(catRes.body.data.length).toBeGreaterThanOrEqual(3);
    prawnsCategoryId = catRes.body.data[0]._id;

    const apRes = await request(app).get(`/api/v1/prices?categoryId=${prawnsCategoryId}&region=AP`);
    const kaRes = await request(app).get(`/api/v1/prices?categoryId=${prawnsCategoryId}&region=KA`);
    expect(apRes.status).toBe(200);
    expect(kaRes.status).toBe(200);
    expect(apRes.body.data.region).toBe('AP');
    expect(kaRes.body.data.region).toBe('KA');
    const ap40 = apRes.body.data.items.find((i: { count: number }) => i.count === 40);
    const ka40 = kaRes.body.data.items.find((i: { count: number }) => i.count === 40);
    expect(ap40).toBeTruthy();
    expect(ka40.price).toBe(ap40.price + 10);

    const trendRes = await request(app).get(
      `/api/v1/prices/trend?categoryId=${prawnsCategoryId}&counts=100,90,80&days=10&region=KA`
    );
    expect(trendRes.status).toBe(200);
    expect(trendRes.body.data.region).toBe('KA');
    expect(trendRes.body.data.series).toHaveLength(3);
    expect(trendRes.body.data.series[0].points).toHaveLength(10);
  });

  it('supports admin state-wise bulk price updates, buyer CRUD with pagination, and sell click analytics', async () => {
    const updateRes = await request(app)
      .put('/api/v1/admin/prices/bulk')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        categoryId: prawnsCategoryId,
        region: 'KA',
        items: [
          { count: 40, price: 455 },
          { count: 50, price: 410 },
        ],
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.region).toBe('KA');
    expect(updateRes.body.data.items.find((i: { count: number }) => i.count === 40).price).toBe(455);

    // Ensure AP price remained independent
    const apVerify = await request(app).get(`/api/v1/prices?categoryId=${prawnsCategoryId}&region=AP`);
    expect(apVerify.body.data.items.find((i: { count: number }) => i.count === 40).price).toBe(420);

    const addBuyerRes = await request(app)
      .post('/api/v1/admin/buyers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        categoryId: prawnsCategoryId,
        name: 'Buyer Test Marine',
        phone: '+919800012345',
        whatsappNumber: '919800012345',
        address: 'Plot 8, Amalapuram, AP',
      });
    expect(addBuyerRes.status).toBe(201);
    createdBuyerId = addBuyerRes.body.data._id;

    const pagedBuyers = await request(app)
      .get('/api/v1/admin/buyers?page=1&limit=2')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(pagedBuyers.status).toBe(200);
    expect(pagedBuyers.body.data).toHaveLength(2);
    expect(pagedBuyers.body.pagination.limit).toBe(2);
    expect(pagedBuyers.body.pagination.hasNext).toBe(true);

    const sellOpen = await request(app).post('/api/v1/events/sell').send({
      actionType: 'sell_open',
      categoryId: prawnsCategoryId,
      count: 40,
    });
    expect(sellOpen.status).toBe(201);

    const waClick = await request(app).post('/api/v1/events/sell').send({
      actionType: 'whatsapp_click',
      categoryId: prawnsCategoryId,
      buyerId: createdBuyerId,
      count: 40,
    });
    expect(waClick.status).toBe(201);

    const summary = await request(app)
      .get('/api/v1/admin/analytics/summary')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(summary.status).toBe(200);
    expect(summary.body.data.sellButtonClicks).toBeGreaterThanOrEqual(1);
    expect(summary.body.data.whatsappClicks).toBeGreaterThanOrEqual(1);
  });

  it('returns state-wise bar and line analytics for 7d, 10d, 1m, 1y, and custom ranges', async () => {
    for (const range of ['7d', '10d', '1m', '1y'] as const) {
      const res = await request(app)
        .get(`/api/v1/admin/analytics/price-updates?range=${range}&count=40&region=ALL`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data.stateBars.length).toBeGreaterThanOrEqual(6);
      expect(res.body.data.lineSeries.length).toBeGreaterThanOrEqual(1);
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const customRes = await request(app)
      .get(
        `/api/v1/admin/analytics/price-updates?range=custom&startDate=${todayStr}&endDate=${todayStr}&count=40&region=KA`
      )
      .set('Authorization', `Bearer ${adminToken}`);
    expect(customRes.status).toBe(200);
    expect(customRes.body.data.lineSeries).toHaveLength(1);
    expect(customRes.body.data.lineSeries[0].region).toBe('KA');
    expect(customRes.body.data.lineSeries[0].latest).toBe(455);

    const histRes = await request(app)
      .get(`/api/v1/admin/price-history?region=KA&count=40&startDate=${todayStr}&endDate=${todayStr}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(histRes.status).toBe(200);
    expect(histRes.body.data[0].price).toBe(455);
  });

  it('masks Weather API key on admin settings read', async () => {
    const putWeather = await request(app)
      .put('/api/v1/admin/settings/weather')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        provider: 'openweathermap',
        apiUrl: 'https://api.openweathermap.org/data/2.5/weather',
        apiKey: 'secret_weather_api_key_999',
        defaultLat: 16.5449,
        defaultLon: 81.5212,
        locationName: 'Bhimavaram',
      });
    expect(putWeather.status).toBe(200);
    expect(putWeather.body.data.hasApiKey).toBe(true);
    expect(putWeather.body.data.maskedApiKey).not.toContain('999');
  });

  it('dispatches Resend emails on forgot-password and account deletion', async () => {
    const forgotRes = await request(app).post('/api/v1/auth/forgot-password').send({
      email: 'raju.farmer@example.com',
    });
    expect(forgotRes.status).toBe(200);
    expect(forgotRes.body.data.emailDispatched).toBe(true);
    expect(mockEmailsSend).toHaveBeenCalledTimes(1);
    const resetHtml = mockEmailsSend.mock.calls[0][0].html as string;
    const otpMatch = resetHtml.match(/>(\d{6})</);
    expect(otpMatch).not.toBeNull();
    const otp = otpMatch![1];

    const resetRes = await request(app).post('/api/v1/auth/reset-password').send({
      email: 'raju.farmer@example.com',
      otp,
      newPassword: 'NewFarmerPassword123!',
    });
    expect(resetRes.status).toBe(200);

    const reLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'raju.farmer@example.com',
      password: 'NewFarmerPassword123!',
    });
    expect(reLogin.status).toBe(200);
    const freshFarmerToken = reLogin.body.data.accessToken;

    const deleteRes = await request(app)
      .delete('/api/v1/auth/account')
      .set('Authorization', `Bearer ${freshFarmerToken}`);
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.data.emailDispatched).toBe(true);
    expect(mockEmailsSend).toHaveBeenCalledTimes(2);
    expect(mockEmailsSend.mock.calls[1][0].subject).toContain('Successfully Deleted Your Account');
  });
});
