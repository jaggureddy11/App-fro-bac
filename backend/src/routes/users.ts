import { Router, Request, Response } from 'express';
import { body, validationResult } from 'express-validator';
import { PrismaClient, Role } from '@prisma/client';
import { authenticate, requireDude } from '../middleware/auth';
import { successResponse, errorResponse } from '../utils/jwt';
import { logger } from '../utils/logger';

const router = Router();
const prisma = new PrismaClient();

// All user routes require authentication
router.use(authenticate);

// ── GET /users/profile ────────────────────────────────────────────────────────
router.get('/profile', async (req: Request, res: Response): Promise<void> => {
  const user = await prisma.user.findUnique({
    where: { id: req.user.sub },
    include: {
      dudeProfile: true,
      bankDetails: {
        select: { id: true, upiId: true, bankName: true, ifsc: true }
      },
      _count: {
        select: {
          seekerBounties: true,
          dudeBounties: true,
          savedStays: true,
          givenReviews: true,
        }
      }
    }
  });

  if (!user) {
    res.status(404).json(errorResponse('User not found', 'NOT_FOUND'));
    return;
  }

  res.json(successResponse(user));
});

// ── PUT /users/profile ────────────────────────────────────────────────────────
router.put(
  '/profile',
  [
    body('fullName').optional().trim().isLength({ min: 2, max: 60 }),
    body('city').optional().trim().isLength({ min: 2, max: 60 }),
    body('email').optional().isEmail().normalizeEmail(),
  ],
  async (req: Request, res: Response): Promise<void> => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json(errorResponse(errors.array()[0].msg, 'VALIDATION_ERROR'));
      return;
    }

    const { fullName, city, email, avatarUrl } = req.body;

    const updated = await prisma.user.update({
      where: { id: req.user.sub },
      data: {
        ...(fullName !== undefined && { fullName }),
        ...(city !== undefined && { city }),
        ...(email !== undefined && { email }),
        ...(avatarUrl !== undefined && { avatarUrl }),
      },
      select: {
        id: true, fullName: true, city: true,
        email: true, avatarUrl: true, role: true,
      }
    });

    res.json(successResponse(updated, 'Profile updated'));
  }
);

// ── POST /users/role ──────────────────────────────────────────────────────────
router.post(
  '/role',
  [body('role').isIn([Role.SEEKER, Role.DUDE, Role.OWNER])],
  async (req: Request, res: Response): Promise<void> => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json(errorResponse('Invalid role', 'VALIDATION_ERROR'));
      return;
    }

    const { role } = req.body;

    // Block role switch if active bounties exist
    const activeBounties = await prisma.bounty.count({
      where: {
        OR: [{ seekerId: req.user.sub }, { dudeId: req.user.sub }],
        status: { in: ['OPEN', 'ACCEPTED', 'IN_PROGRESS'] }
      }
    });

    if (activeBounties > 0) {
      res.status(400).json(
        errorResponse('Cannot switch role with active bounties', 'ACTIVE_BOUNTIES')
      );
      return;
    }

    // Create DudeProfile when switching to DUDE
    if (role === Role.DUDE) {
      await prisma.dudeProfile.upsert({
        where: { userId: req.user.sub },
        create: { userId: req.user.sub },
        update: {},
      });
    }

    const updated = await prisma.user.update({
      where: { id: req.user.sub },
      data: { role },
    });

    res.json(successResponse({ role: updated.role }, 'Role updated'));
  }
);

// ── POST /users/bank-details ──────────────────────────────────────────────────
router.post(
  '/bank-details',
  requireDude,
  [
    body('upiId').optional().matches(/^[\w.\-_]{3,}@[a-zA-Z]{3,}$/)
      .withMessage('Invalid UPI ID format'),
    body('accountNumber').optional().isLength({ min: 8, max: 18 }),
    body('ifsc').optional().matches(/^[A-Z]{4}0[A-Z0-9]{6}$/)
      .withMessage('Invalid IFSC code'),
    body('bankName').optional().trim().isLength({ min: 2, max: 80 }),
  ],
  async (req: Request, res: Response): Promise<void> => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json(errorResponse(errors.array()[0].msg, 'VALIDATION_ERROR'));
      return;
    }

    const { upiId, accountNumber, ifsc, bankName } = req.body;

    if (!upiId && !accountNumber) {
      res.status(400).json(
        errorResponse('Provide either UPI ID or bank account details', 'MISSING_PAYMENT_METHOD')
      );
      return;
    }

    // In production: encrypt accountNumber with AES-256 before storing
    const bankDetails = await prisma.bankDetails.upsert({
      where: { userId: req.user.sub },
      create: {
        userId: req.user.sub,
        upiId, accountNumber, ifsc, bankName,
      },
      update: {
        ...(upiId !== undefined && { upiId }),
        ...(accountNumber !== undefined && { accountNumber }),
        ...(ifsc !== undefined && { ifsc }),
        ...(bankName !== undefined && { bankName }),
      },
      select: { id: true, upiId: true, bankName: true, ifsc: true }
    });

    res.json(successResponse(bankDetails, 'Bank details saved'));
  }
);

// ── GET /users/bank-details ───────────────────────────────────────────────────
router.get('/bank-details', requireDude, async (req: Request, res: Response): Promise<void> => {
  const details = await prisma.bankDetails.findUnique({
    where: { userId: req.user.sub },
    select: { id: true, upiId: true, bankName: true, ifsc: true }
  });

  res.json(successResponse(details));
});

// ── POST /users/dude/verify ───────────────────────────────────────────────────
router.post(
  '/dude/verify',
  requireDude,
  [body('aadhaarNumber').isLength({ min: 12, max: 12 }).isNumeric()],
  async (req: Request, res: Response): Promise<void> => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json(errorResponse('Invalid Aadhaar number', 'VALIDATION_ERROR'));
      return;
    }

    const { aadhaarNumber } = req.body;

    // Hash Aadhaar — never store raw
    const bcrypt = await import('bcryptjs');
    const aadhaarHash = await bcrypt.hash(aadhaarNumber, 12);

    await prisma.dudeProfile.upsert({
      where: { userId: req.user.sub },
      create: {
        userId: req.user.sub,
        aadhaarHash,
        verificationStatus: 'PENDING',
      },
      update: {
        aadhaarHash,
        verificationStatus: 'PENDING',
      }
    });

    res.json(successResponse(
      { status: 'PENDING' },
      'Verification submitted. Admin will review within 24 hours.'
    ));
  }
);

// ── POST /users/fcm-token ─────────────────────────────────────────────────────
router.post('/fcm-token', async (req: Request, res: Response): Promise<void> => {
  const { token } = req.body;

  if (!token) {
    res.status(400).json(errorResponse('FCM token required', 'VALIDATION_ERROR'));
    return;
  }

  await prisma.user.update({
    where: { id: req.user.sub },
    data: { fcmToken: token },
  });

  res.json(successResponse(null, 'FCM token updated'));
});

// ── GET /users/notifications ──────────────────────────────────────────────────
router.get('/notifications', async (req: Request, res: Response): Promise<void> => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = 20;
  const skip = (page - 1) * limit;

  const [notifications, total] = await Promise.all([
    prisma.notification.findMany({
      where: { userId: req.user.sub },
      orderBy: { sentAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.notification.count({ where: { userId: req.user.sub } })
  ]);

  res.json(successResponse({ notifications, total, page, limit }));
});

// ── POST /users/notifications/read-all ────────────────────────────────────────
router.post('/notifications/read-all', async (req: Request, res: Response): Promise<void> => {
  await prisma.notification.updateMany({
    where: { userId: req.user.sub, isRead: false },
    data: { isRead: true }
  });

  res.json(successResponse(null, 'All notifications marked as read'));
});

export default router;
