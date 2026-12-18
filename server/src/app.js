import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { sendSuccess } from './utils/apiResponse.js';
import { requestLogger } from './middlewares/requestLogger.js';
import { apiLimiter } from './middlewares/rateLimiter.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import authRoutes from './modules/auth/auth.routes.js';
import userRoutes from './modules/users/user.routes.js';
import conversationRoutes from './modules/conversations/conversation.routes.js';
import messageActionRoutes from './modules/messages/messageActions.routes.js';

export function buildCorsOptions() {
  return {
    origin(origin, callback) {
      if (!origin || env.CLIENT_ORIGINS.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  };
}

export function createApp() {
  const app = express();

  if (env.TRUST_PROXY) {
    app.set('trust proxy', 1);
  }

  app.use(helmet());
  app.use(cors(buildCorsOptions()));
  app.use(express.json({ limit: '512kb' }));
  app.use(cookieParser());
  app.use(requestLogger);
  app.use('/api/v1', apiLimiter);

  app.get('/api/v1/health', (_req, res) => {
    return sendSuccess(res, 200, {
      status: 'ok',
      service: 'lingofy-server',
      database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      translationProvider: env.TRANSLATION_PROVIDER,
      uptimeSec: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/users', userRoutes);
  app.use('/api/v1/conversations', conversationRoutes);
  app.use('/api/v1/messages', messageActionRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
