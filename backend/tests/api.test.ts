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
      .find({ region: 'KA', count: { $in: [100, 90, 80] }, date: { $gte: '2026-01-01' } })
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

  it('returns Karnataka (KA) count prices without leaking updatedBy and removes weather/states', async () => {
    const weatherRes = await request(app).get('/api/v1/weather');
    expect(weatherRes.status).toBe(404);
    const statesRes = await request(app).get('/api/v1/states');
    expect(statesRes.status).toBe(404);

    const catRes = await request(app).get('/api/v1/categories');
    expect(catRes.status).toBe(200);
    expect(catRes.body.data.length).toBeGreaterThanOrEqual(3);
    prawnsCategoryId = catRes.body.data[0]._id;

    const kaRes = await request(app).get(`/api/v1/prices?categoryId=${prawnsCategoryId}`);
    expect(kaRes.status).toBe(200);
    expect(kaRes.body.data.region).toBe('KA');
    expect(kaRes.body.data.items.some((i: { count: number }) => i.count === 40)).toBe(true);
    // Ensure admin updatedBy ID is not leaked on public prices
    expect(kaRes.body.data.items[0].updatedBy).toBeUndefined();

    const trendRes = await request(app).get(
      `/api/v1/prices/trend?categoryId=${prawnsCategoryId}&counts=100,90,80&days=10`
    );
    expect(trendRes.status).toBe(200);
    expect(trendRes.body.data.region).toBe('KA');
    expect(trendRes.body.data.series).toHaveLength(3);
    expect(trendRes.body.data.series[0].points).toHaveLength(10);
  });

  it('supports admin Karnataka bulk price updates, buyer CRUD with pagination, and sell click analytics', async () => {
    const updateRes = await request(app)
      .put('/api/v1/admin/prices/bulk')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        categoryId: prawnsCategoryId,
        items: [
          { count: 40, price: 455 },
          { count: 50, price: 410 },
        ],
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.region).toBe('KA');
    expect(updateRes.body.data.items.find((i: { count: number }) => i.count === 40).price).toBe(455);

    const addBuyerRes = await request(app)
      .post('/api/v1/admin/buyers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        categoryId: prawnsCategoryId,
        name: 'Buyer Test Marine',
        phone: '+919800012345',
        whatsappNumber: '919800012345',
        address: 'Port Road, Mangaluru, Karnataka',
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

  it('returns Karnataka count-wise bar & line analytics (10d default + 7d/1m/1y/custom) for both users and admin without data leaks', async () => {
    // Public user endpoint defaults to 10d
    const publicDefaultRes = await request(app).get('/api/v1/prices/analytics');
    expect(publicDefaultRes.status).toBe(200);
    expect(publicDefaultRes.body.data.meta.range).toBe('10d');
    expect(publicDefaultRes.body.data.meta.region).toBe('KA');
    expect(publicDefaultRes.body.data.countBars.length).toBeGreaterThanOrEqual(8);
    expect(publicDefaultRes.body.data.lineSeries.length).toBeGreaterThanOrEqual(3);
    expect(JSON.stringify(publicDefaultRes.body)).not.toContain('updatedBy');
    expect(JSON.stringify(publicDefaultRes.body)).not.toContain('adminId');

    for (const range of ['7d', '10d', '1m', '1y'] as const) {
      const adminRes = await request(app)
        .get(`/api/v1/admin/analytics/price-updates?range=${range}&counts=100,90,80`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminRes.status).toBe(200);
      expect(adminRes.body.data.countBars.length).toBeGreaterThanOrEqual(8);
      expect(adminRes.body.data.lineSeries).toHaveLength(3);
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const customRes = await request(app).get(
      `/api/v1/prices/analytics?range=custom&startDate=${todayStr}&endDate=${todayStr}&counts=40`
    );
    expect(customRes.status).toBe(200);
    expect(customRes.body.data.lineSeries).toHaveLength(1);
    expect(customRes.body.data.lineSeries[0].count).toBe(40);
    expect(customRes.body.data.lineSeries[0].latest).toBe(455);

    // Single particular date search
    const singleDateRes = await request(app).get(
      `/api/v1/prices/analytics?range=date&date=${todayStr}&counts=40,50`
    );
    expect(singleDateRes.status).toBe(200);
    expect(singleDateRes.body.data.meta.searchedDate).toBe(todayStr);
    expect(singleDateRes.body.data.meta.exactDateMatch).toBe(true);
    expect(singleDateRes.body.data.countBars.find((b: { count: number }) => b.count === 40).latestPrice).toBe(455);
    expect(singleDateRes.body.data.countBars.find((b: { count: number }) => b.count === 50).latestPrice).toBe(410);

    const histRes = await request(app)
      .get(`/api/v1/admin/price-history?region=KA&count=40&startDate=${todayStr}&endDate=${todayStr}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(histRes.status).toBe(200);
    expect(histRes.body.data[0].price).toBe(455);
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
