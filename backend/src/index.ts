import 'dotenv/config';
import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { PrismaClient } from '@prisma/client';
import { getRedis } from './config/redis';
import { initSocketServer } from './config/socket';
import { logger } from './utils/logger';

// ── Route imports ─────────────────────────────────────────────────────────────
import authRoutes from './routes/auth';
import userRoutes from './routes/users';
import propertyRoutes from './routes/properties';
import bountyRoutes from './routes/bounties';
import paymentRoutes from './routes/payments';
import adminRoutes from './routes/admin';
import notificationRoutes from './routes/notificationRoutes';

const app = express();
const server = http.createServer(app);
const prisma = new PrismaClient();

// ── Security Middleware ───────────────────────────────────────────────────────
app.use(helmet());
app.use(cors({
  origin: [
    process.env.FRONTEND_URL || 'http://localhost:3000',
    'http://localhost:3001',
    'exp://*',   // Expo development
  ],
  credentials: true,
}));

// ── Rate Limiting ─────────────────────────────────────────────────────────────
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,  // 15 minutes
  max: 300,                   // 300 requests per 15min per IP
  message: { success: false, message: 'Too many requests', code: 'RATE_LIMITED' },
  standardHeaders: true,
  legacyHeaders: false,
});

const authLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,  // 10 minutes
  max: 10,                    // 10 auth attempts per 10 minutes
  message: { success: false, message: 'Too many auth attempts', code: 'RATE_LIMITED' },
});

app.use(globalLimiter);
app.use('/api/v1/auth/send-otp', authLimiter);
app.use('/api/v1/auth/verify-otp', authLimiter);

// ── General Middleware ────────────────────────────────────────────────────────
app.use(compression());
app.use(morgan('combined', {
  stream: { write: (message) => logger.http(message.trim()) },
}));

// Razorpay webhook needs raw body — must come BEFORE express.json()
app.use('/api/v1/payments/webhook', express.raw({ type: 'application/json' }));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ── Health Check ──────────────────────────────────────────────────────────────
app.get('/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    const redis = getRedis();
    await redis.ping();
    res.json({ status: 'ok', database: 'connected', redis: 'connected', timestamp: new Date() });
  } catch (err) {
    res.status(503).json({ status: 'error', error: String(err) });
  }
});

// ── API Routes ────────────────────────────────────────────────────────────────
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/properties', propertyRoutes);
app.use('/api/v1/bounties', bountyRoutes);
app.use('/api/v1/payments', paymentRoutes);
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/notifications', notificationRoutes);

// ── 404 Handler ───────────────────────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Route not found', code: 'NOT_FOUND' });
});

// ── Global Error Handler ──────────────────────────────────────────────────────
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error('Unhandled error:', err);

  // Never expose stack traces in production
  const message = process.env.NODE_ENV === 'production'
    ? 'Internal server error'
    : err.message;

  res.status(500).json({ success: false, message, code: 'INTERNAL_ERROR' });
});

// ── WebSocket Server ──────────────────────────────────────────────────────────
const io = initSocketServer(server);
app.set('io', io); // Make io accessible in route handlers

// ── Start Server ──────────────────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT || '3001', 10);

server.listen(PORT, async () => {
  // Test connections on startup
  try {
    await prisma.$connect();
    logger.info('PostgreSQL connected');
  } catch (err) {
    logger.error('PostgreSQL connection failed:', err);
    process.exit(1);
  }

  try {
    await getRedis().ping();
    logger.info('Redis connected');
  } catch (err) {
    logger.error('Redis connection failed:', err);
    process.exit(1);
  }

  logger.info(`
╔═══════════════════════════════════════╗
║        goTABb Backend Server          ║
╠═══════════════════════════════════════╣
║  HTTP   → http://localhost:${PORT}      ║
║  WS     → ws://localhost:${PORT}        ║
║  Health → http://localhost:${PORT}/health ║
║  Mode   → ${(process.env.NODE_ENV || 'development').padEnd(26)}║
╚═══════════════════════════════════════╝
  `);
});

// ── Graceful Shutdown ─────────────────────────────────────────────────────────
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received. Shutting down gracefully...');
  server.close(async () => {
    await prisma.$disconnect();
    getRedis().disconnect();
    logger.info('Server closed');
    process.exit(0);
  });
});

export { app, io };
