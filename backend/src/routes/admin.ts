import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate, requireAdmin } from '../middleware/auth';
import { successResponse, errorResponse } from '../utils/jwt';
import { sendPushNotification } from '../services/notifications';

const router = Router();
const prisma = new PrismaClient();

router.use(authenticate, requireAdmin);

// GET /admin/metrics
router.get('/metrics', async (_req: Request, res: Response): Promise<void> => {
  const today = new Date(); today.setHours(0, 0, 0, 0);

  const [
    totalBountiesToday, openBounties, activeDudes,
    pendingVerifications, openDisputes, revenueToday,
  ] = await Promise.all([
    prisma.bounty.count({ where: { createdAt: { gte: today } } }),
    prisma.bounty.count({ where: { status: 'OPEN' } }),
    prisma.dudeProfile.count({ where: { verificationStatus: 'VERIFIED' } }),
    prisma.dudeProfile.count({ where: { verificationStatus: 'PENDING' } }),
    prisma.dispute.count({ where: { status: 'OPEN' } }),
    prisma.transaction.aggregate({
      where: { type: 'FEE', status: 'COMPLETED', createdAt: { gte: today } },
      _sum: { amount: true }
    }),
  ]);

  res.json(successResponse({
    totalBountiesToday,
    openBounties,
    activeDudes,
    pendingVerifications,
    openDisputes,
    revenueTodayINR: (revenueToday._sum.amount || 0) / 100,
  }));
});

// GET /admin/verifications
router.get('/verifications', async (_req: Request, res: Response): Promise<void> => {
  const pending = await prisma.dudeProfile.findMany({
    where: { verificationStatus: 'PENDING' },
    include: { user: { select: { id: true, fullName: true, phone: true, city: true, createdAt: true } } },
    orderBy: { createdAt: 'asc' },
  });
  res.json(successResponse(pending));
});

// POST /admin/verifications/:userId/approve
router.post('/verifications/:userId/approve', async (req: Request, res: Response): Promise<void> => {
  await prisma.dudeProfile.update({
    where: { userId: req.params.userId as string },
    data: { verificationStatus: 'VERIFIED', verifiedAt: new Date() }
  });

  await sendPushNotification(
    req.params.userId as string,
    'You\'re verified! ✅',
    'Your Dude account is now verified. Start accepting bounties.',
    { type: 'DUDE_VERIFIED' }
  );

  res.json(successResponse(null, 'Dude verified'));
});

// POST /admin/verifications/:userId/reject
router.post('/verifications/:userId/reject', async (req: Request, res: Response): Promise<void> => {
  const { reason } = req.body;

  await prisma.dudeProfile.update({
    where: { userId: req.params.userId as string },
    data: { verificationStatus: 'REJECTED', adminNotes: reason }
  });

  await sendPushNotification(
    req.params.userId as string,
    'Verification unsuccessful',
    reason || 'Your verification was not approved. Contact support for help.',
    { type: 'GENERAL' }
  );

  res.json(successResponse(null, 'Dude rejected'));
});

// GET /admin/disputes
router.get('/disputes', async (_req: Request, res: Response): Promise<void> => {
  const disputes = await prisma.dispute.findMany({
    where: { status: { in: ['OPEN', 'UNDER_REVIEW'] } },
    include: {
      bounty: {
        include: {
          seeker: { select: { fullName: true, phone: true } },
          dude:   { select: { fullName: true, phone: true } },
          transactions: true,
        }
      },
      raisedBy: { select: { fullName: true } }
    },
    orderBy: { createdAt: 'asc' },
  });
  res.json(successResponse(disputes));
});

// POST /admin/disputes/:id/resolve
router.post('/disputes/:id/resolve', async (req: Request, res: Response): Promise<void> => {
  const { resolution, adminNotes } = req.body;
  const validResolutions = ['RELEASE_TO_DUDE', 'REFUND_TO_SEEKER', 'SPLIT'];

  if (!validResolutions.includes(resolution)) {
    res.status(400).json(errorResponse('Invalid resolution', 'VALIDATION_ERROR'));
    return;
  }

  const dispute = await prisma.dispute.findUnique({
    where: { id: req.params.id as string },
    include: { bounty: true }
  });

  if (!dispute) { res.status(404).json(errorResponse('Dispute not found', 'NOT_FOUND')); return; }

  await prisma.dispute.update({
    where: { id: dispute.id },
    data: { status: 'RESOLVED', resolution, adminNotes, resolvedAt: new Date() }
  });

  await prisma.bounty.update({
    where: { id: dispute.bountyId },
    data: { status: 'COMPLETED' }
  });

  // Notify both parties
  const notifyBoth = async (msg: string) => {
    await sendPushNotification((dispute as any).bounty.seekerId, 'Dispute Resolved', msg, { type: 'DISPUTE_RESOLVED' });
    if ((dispute as any).bounty.dudeId) {
      await sendPushNotification((dispute as any).bounty.dudeId, 'Dispute Resolved', msg, { type: 'DISPUTE_RESOLVED' });
    }
  };

  if (resolution === 'RELEASE_TO_DUDE') await notifyBoth('Payment released to Dude.');
  else if (resolution === 'REFUND_TO_SEEKER') await notifyBoth('Refund issued to Seeker.');
  else await notifyBoth('Payment split between both parties.');

  res.json(successResponse(null, 'Dispute resolved'));
});

// GET /admin/users
router.get('/users', async (req: Request, res: Response): Promise<void> => {
  const { search, role, page = '1' } = req.query;
  const limit = 20;

  const users = await prisma.user.findMany({
    where: {
      ...(search && {
        OR: [
          { fullName: { contains: search as string, mode: 'insensitive' } },
          { phone: { contains: search as string } },
        ]
      }),
      ...(role && { role: role as any }),
    },
    include: { dudeProfile: { select: { verificationStatus: true, rating: true, totalTasks: true } } },
    orderBy: { createdAt: 'desc' },
    skip: (parseInt(page as string) - 1) * limit,
    take: limit,
  });

  res.json(successResponse(users));
});

// POST /admin/users/:id/suspend
router.post('/users/:id/suspend', async (req: Request, res: Response): Promise<void> => {
  await prisma.user.update({
    where: { id: req.params.id as string },
    data: { isActive: false }
  });
  res.json(successResponse(null, 'User suspended'));
});

// GET /admin/bounties
router.get('/bounties', async (req: Request, res: Response): Promise<void> => {
  const { status, city, page = '1' } = req.query;
  const limit = 20;

  const bounties = await prisma.bounty.findMany({
    where: {
      ...(status && { status: status as any }),
      ...(city && { city: { contains: city as string, mode: 'insensitive' } }),
    },
    include: {
      seeker: { select: { fullName: true, phone: true } },
      dude:   { select: { fullName: true, phone: true } },
    },
    orderBy: { createdAt: 'desc' },
    skip: (parseInt(page as string) - 1) * limit,
    take: limit,
  });

  res.json(successResponse(bounties));
});

export default router;
