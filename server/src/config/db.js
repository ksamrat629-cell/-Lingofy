import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

/**
 * Connect to MongoDB with Mongoose using validated environment configuration.
 */
export async function connectDatabase() {
  mongoose.set('strictQuery', true);

  await mongoose.connect(env.MONGO_URI);
  logger.info('MongoDB connected', {
    host: mongoose.connection.host,
    name: mongoose.connection.name,
  });
}
