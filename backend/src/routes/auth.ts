import { Router, Request, Response } from 'express';
import { body, validationResult } from 'express-validator';
import { PrismaClient, Role } from '@prisma/client';
import {
  storeOTP, verifyOTP, checkOTPRateLimit,
  getRedis, RedisKeys, TTL,
} from '../config/redis';
import {
  generateTokens, verifyRefreshToken,
  successResponse, errorResponse,
} from '../utils/jwt';
import { authenticate } from '../middleware/auth';
import { logger } from '../utils/logger';

const router = Router();
const prisma = new PrismaClient();

// ── POST /auth/send-otp ───────────────────────────────────────────────────────
router.post(
  '/send-otp',
  [
    body('phone')
      .matches(/^[6-9]\d{9}$/)
      .withMessage('Enter a valid 10-digit Indian phone number'),
  ],
  async (req: Request, res: Response): Promise<void> => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json(errorResponse(errors.array()[0].msg, 'VALIDATION_ERROR'));
      return;
    }

    const { phone } = req.body;

    // Rate limit: 5 OTP sends per 10 minutes per phone
    const allowed = await checkOTPRateLimit(phone);
    if (!allowed) {
      res.status(429).json(
        errorResponse('Too many OTP requests. Try again in 10 minutes.', 'RATE_LIMITED'),
      );
      return;
    }

    // Generate 6-digit OTP
    const otp = process.env.NODE_ENV === 'development'
      ? '123456'  // Fixed OTP in development
      : String(Math.floor(100000 + Math.random() * 900000));

    // Store in Redis with 10-minute expiry
    await storeOTP(phone, otp);

    // In production: send via SMS gateway (Twilio / MSG91 / Fast2SMS)
    // For now: log to console in development
    if (process.env.NODE_ENV === 'development') {
      logger.info(`OTP for ${phone}: ${otp}`);
    } else {
      // TODO: await sendSMS(phone, `Your goTABb OTP is ${otp}. Valid for 10 minutes.`);
      logger.info(`OTP sent to ${phone.slice(0, 4)}XXXXXX`);
    }

    res.json(successResponse(
      { phone: `XXXXXX${phone.slice(-4)}` },
      'OTP sent successfully',
    ));
  },
);

// ── POST /auth/verify-otp ─────────────────────────────────────────────────────
router.post(
  '/verify-otp',
  [
    body('phone').matches(/^[6-9]\d{9}$/).withMessage('Invalid phone number'),
    body('otp').isLength({ min: 6, max: 6 }).withMessage('OTP must be 6 digits'),
  ],
  async (req: Request, res: Response): Promise<void> => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json(errorResponse(errors.array()[0].msg, 'VALIDATION_ERROR'));
      return;
    }

    const { phone, otp } = req.body;

    // Verify OTP from Redis
    const valid = await verifyOTP(phone, otp);
    if (!valid) {
      res.status(400).json(errorResponse('Invalid or expired OTP', 'INVALID_OTP'));
      return;
    }

    // Get or create user
    let user = await prisma.user.findUnique({ where: { phone } });
    const isNewUser = !user;

    if (!user) {
      user = await prisma.user.create({
        data: { phone, role: Role.SEEKER }, // Default role: SEEKER
      });
      logger.info(`New user created: ${user.id}`);
    }

    // Generate JWT pair
    const tokens = generateTokens(user.id, user.phone, user.role);

    // Store refresh token in Redis
    const r = getRedis();
    await r.set(
      RedisKeys.refreshToken(user.id),
      tokens.refreshToken,
      'EX',
      TTL.REFRESH_TOKEN,
    );

    res.json(
      successResponse(
        {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          user: {
            id: user.id,
            phone: user.phone,
            role: user.role,
            fullName: user.fullName,
            city: user.city,
            avatarUrl: user.avatarUrl,
            isNewUser,
          },
        },
        isNewUser ? 'Account created successfully' : 'Login successful',
      ),
    );
  },
);

// ── POST /auth/refresh ────────────────────────────────────────────────────────
router.post('/refresh', async (req: Request, res: Response): Promise<void> => {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    res.status(400).json(errorResponse('Refresh token required', 'MISSING_TOKEN'));
    return;
  }

  try {
    const payload = verifyRefreshToken(refreshToken);

    // Verify token is still in Redis (not logged out)
    const r = getRedis();
    const stored = await r.get(RedisKeys.refreshToken(payload.sub));
    if (!stored || stored !== refreshToken) {
      res.status(401).json(errorResponse('Refresh token expired or revoked', 'TOKEN_REVOKED'));
      return;
    }

    // Get current user (role might have changed)
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || !user.isActive) {
      res.status(401).json(errorResponse('Account not found or suspended', 'ACCOUNT_INACTIVE'));
      return;
    }

    // Issue new token pair
    const tokens = generateTokens(user.id, user.phone, user.role);
    await r.set(
      RedisKeys.refreshToken(user.id),
      tokens.refreshToken,
      'EX',
      TTL.REFRESH_TOKEN,
    );

    res.json(successResponse({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken }));
  } catch {
    res.status(401).json(errorResponse('Invalid refresh token', 'INVALID_TOKEN'));
  }
});

// ── POST /auth/logout ─────────────────────────────────────────────────────────
router.post('/logout', authenticate, async (req: Request, res: Response): Promise<void> => {
  const r = getRedis();

  // Blacklist current access token
  await r.set(
    RedisKeys.blacklistedToken(req.user.jti),
    '1',
    'EX',
    TTL.BLACKLISTED_TOKEN,
  );

  // Remove refresh token
  await r.del(RedisKeys.refreshToken(req.user.sub));

  res.json(successResponse(null, 'Logged out successfully'));
});

// ── GET /auth/me ──────────────────────────────────────────────────────────────
router.get('/me', authenticate, async (req: Request, res: Response): Promise<void> => {
  const user = await prisma.user.findUnique({
    where: { id: req.user.sub },
    include: {
      dudeProfile: true,
      bankDetails: {
        select: {
          id: true,
          upiId: true,
          bankName: true,
          // Never return raw account number
        },
      },
    },
  });

  if (!user) {
    res.status(404).json(errorResponse('User not found', 'NOT_FOUND'));
    return;
  }

  res.json(successResponse(user));
});

export default router;
