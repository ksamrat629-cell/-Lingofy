import http from 'node:http';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { connectDatabase } from './config/db.js';
import { createApp } from './app.js';
import { initSocketServer } from './socket/index.js';
import { resetAllPresenceOnBoot } from './socket/presence.handler.js';
import { logger } from './utils/logger.js';

async function startServer() {
  await connectDatabase();
  await resetAllPresenceOnBoot();

  const app = createApp();
  const httpServer = http.createServer(app);
  const io = initSocketServer(httpServer);
  app.set('io', io);

  httpServer.listen(env.PORT, () => {
    logger.info('Lingofy server started', {
      port: env.PORT,
      environment: env.NODE_ENV,
      translationProvider: env.TRANSLATION_PROVIDER,
    });
  });

  const shutdown = async (signal) => {
    logger.info('Graceful shutdown initiated', { signal });
    io.close();
    httpServer.close(async () => {
      await mongoose.connection.close();
      logger.info('HTTP server and MongoDB connection closed');
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled Promise Rejection', { reason: String(reason) });
  });
  process.on('uncaughtException', (err) => {
    logger.error('Uncaught Exception', { message: err.message, stack: err.stack });
    process.exit(1);
  });
}

startServer().catch((err) => {
  logger.error('Failed to start Lingofy server', { message: err.message });
  process.exit(1);
});
