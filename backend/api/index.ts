import type { Request, Response } from 'express';
import { createApp } from '../src/app';
import { connectDB } from '../src/config/db';

const app = createApp();

export default async function handler(req: Request, res: Response) {
  const path = req.url?.split('?')[0] || '/';
  if (path === '/' || path === '/health' || path === '/api') {
    let dbConnected = false;
    try {
      await connectDB();
      dbConnected = true;
    } catch (err) {
      // Never leak internal connection strings or credentials in public health responses
      // eslint-disable-next-line no-console
      console.error('[Health] Database connection check failed:', err);
    }
    res.status(200).json({
      success: true,
      name: 'AquaPrice API',
      status: 'ok',
      dbConnected,
      apiBase: '/api/v1',
      timestamp: new Date().toISOString(),
    });
    return;
  }

  try {
    await connectDB();
    return app(req, res);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[Serverless] Database connection failed:', err);
    res.status(500).json({
      success: false,
      error: {
        code: 'DB_CONNECTION_ERROR',
        message: 'Database connection unavailable',
      },
    });
  }
}
