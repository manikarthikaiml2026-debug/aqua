import type { Request, Response } from 'express';
import { createApp } from '../src/app';
import { connectDB } from '../src/config/db';

const app = createApp();

export default async function handler(req: Request, res: Response) {
  const path = req.url?.split('?')[0] || '/';
  if (path === '/' || path === '/health' || path === '/api') {
    let dbConnected = false;
    let dbError: string | undefined;
    try {
      await connectDB();
      dbConnected = true;
    } catch (err) {
      dbError = err instanceof Error ? err.message : 'Database connection failed';
    }
    res.status(200).json({
      success: true,
      name: 'AquaPrice API',
      status: 'ok',
      dbConnected,
      ...(dbError ? { dbError } : {}),
      apiBase: '/api/v1',
      timestamp: new Date().toISOString(),
    });
    return;
  }

  try {
    await connectDB();
    return app(req, res);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Database connection failed';
    res.status(500).json({
      success: false,
      error: {
        code: 'DB_CONNECTION_ERROR',
        message,
      },
    });
  }
}
