import mongoose from 'mongoose';
import { env } from './env';

interface MongooseGlobalCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

const globalForMongoose = globalThis as typeof globalThis & {
  __aquapriceMongoose?: MongooseGlobalCache;
};

const cache: MongooseGlobalCache = globalForMongoose.__aquapriceMongoose ?? {
  conn: null,
  promise: null,
};
globalForMongoose.__aquapriceMongoose = cache;

export async function connectDB(uri: string = env.MONGO_URI): Promise<typeof mongoose> {
  if (cache.conn && mongoose.connection.readyState === 1) {
    return cache.conn;
  }

  if (!cache.promise) {
    mongoose.set('strictQuery', true);
    cache.promise = mongoose
      .connect(uri, {
        autoIndex: true,
        serverSelectionTimeoutMS: 8000,
      })
      .then((conn) => {
        cache.conn = conn;
        return conn;
      })
      .catch((err) => {
        cache.promise = null;
        throw err;
      });
  }

  return cache.promise;
}

export async function disconnectDB(): Promise<void> {
  cache.conn = null;
  cache.promise = null;
  await mongoose.disconnect();
}
