import { Router, Request, Response } from 'express';
import { PrismaClient, BountyStatus } from '@prisma/client';
import { authenticate, requireSeeker, requireDude } from '../middleware/auth';
import { successResponse, errorResponse } from '../utils/jwt';
import { findNearbyDudes, trackPingedDude } from '../config/redis';
import { sendPushNotification } from '../services/notifications';
import { logger } from '../utils/logger';

const router = Router();
const prisma = new PrismaClient();

router.use(authenticate);

// GET /bounties  — role-scoped list
router.get('/', async (req: Request, res: Response): Promise<void> => {
  const { role, sub: userId } = req.user;
  const page = parseInt(req.query.page as string) || 1;
  const limit = 20;

  const where =
    role === 'SEEKER' ? { seekerId: userId } :
    role === 'DUDE'   ? { OR: [{ dudeId: userId }, { status: BountyStatus.OPEN }] } :
    role === 'ADMIN'  ? {} : { seekerId: userId };

  const [bounties, total] = await Promise.all([
    prisma.bounty.findMany({
      where,
      include: {
        seeker: { select: { fullName: true, avatarUrl: true } },
        dude:   { select: { fullName: true, avatarUrl: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.bounty.count({ where }),
  ]);

  res.json(successResponse({ bounties, total, page, limit }));
});

// GET /bounties/:id
router.get('/:id', async (req: Request, res: Response): Promise<void> => {
  const { sub: userId, role } = req.user;

  const bounty = await prisma.bounty.findUnique({
    where: { id: req.params.id as string },
    include: {
      seeker: { select: { id: true, fullName: true, avatarUrl: true, phone: true } },
      dude:   { select: { id: true, fullName: true, avatarUrl: true } },
      messages: { orderBy: { createdAt: 'asc' },
        include: { sender: { select: { id: true, fullName: true, avatarUrl: true } } } },
      transactions: true,
      dispute: true,
      review: true,
    }
  });

  if (!bounty) { res.status(404).json(errorResponse('Bounty not found', 'NOT_FOUND')); return; }

  // Access control — only participants or admin
  const isParticipant = bounty.seekerId === userId || bounty.dudeId === userId;
  if (!isParticipant && role !== 'ADMIN') {
    res.status(403).json(errorResponse('Not authorised', 'FORBIDDEN'));
    return;
  }

  res.json(successResponse(bounty));
});

// POST /bounties  — Seeker creates bounty (after payment)
router.post('/', requireSeeker, async (req: Request, res: Response): Promise<void> => {
  const {
    type, address, area, city, lat, lng,
    budgetMin, budgetMax, depositMax, roomTypes,
    furnishing, amenities, genderPref, urgency,
    moveInDate, notes, fee,
  } = req.body;

  if (!lat || !lng || !fee || !type) {
    res.status(400).json(errorResponse('lat, lng, fee and type are required', 'VALIDATION_ERROR'));
    return;
  }

  // Create Razorpay order first (bounty only goes OPEN after payment)
  const Razorpay = (await import('razorpay')).default;
  const razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID!,
    key_secret: process.env.RAZORPAY_KEY_SECRET!,
  });

  const order = await razorpay.orders.create({
    amount: fee * 100, // paise
    currency: 'INR',
    receipt: `bounty_${Date.now()}`,
  });

  // Create bounty with PENDING_PAYMENT status
  const bounty = await prisma.bounty.create({
    data: {
      seekerId: req.user.sub,
      type, address, area: area || '', city, lat, lng,
      budgetMin, budgetMax, depositMax,
      roomTypes: roomTypes || [],
      furnishing, amenities: amenities || [],
      genderPref, urgency: urgency || 'THIS_WEEK',
      moveInDate: moveInDate ? new Date(moveInDate) : null,
      notes, fee,
      status: BountyStatus.PENDING_PAYMENT,
      escrowTxId: order.id,
    }
  });

  // Record DEPOSIT transaction
  await prisma.transaction.create({
    data: {
      bountyId: bounty.id,
      userId: req.user.sub,
      type: 'DEPOSIT',
      amount: fee * 100,
      razorpayOrderId: order.id,
      status: 'PENDING',
    }
  });

  res.status(201).json(successResponse({
    bounty,
    payment: {
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
    }
  }, 'Bounty created. Complete payment to go live.'));
});

// PUT /bounties/:id/status  — Dude updates status
router.put('/:id/status', requireDude, async (req: Request, res: Response): Promise<void> => {
  const { status } = req.body;
  const allowed: BountyStatus[] = [BountyStatus.IN_PROGRESS, BountyStatus.COMPLETED];

  if (!allowed.includes(status)) {
    res.status(400).json(errorResponse('Invalid status transition', 'VALIDATION_ERROR'));
    return;
  }

  const bounty = await prisma.bounty.findFirst({
    where: { id: req.params.id as string, dudeId: req.user.sub }
  });

  if (!bounty) { res.status(404).json(errorResponse('Bounty not found', 'NOT_FOUND')); return; }

  const updated = await prisma.bounty.update({
    where: { id: req.params.id as string },
    data: {
      status,
      ...(status === BountyStatus.COMPLETED && { completedAt: new Date() }),
    }
  });

  // Notify Seeker when Dude marks complete
  if (status === BountyStatus.COMPLETED) {
    await sendPushNotification(
      bounty.seekerId,
      'Task Complete! ✅',
      'Your Dude has finished scouting. Review and approve to release payment.',
      { bountyId: bounty.id, type: 'TASK_COMPLETE' }
    );
  }

  // Notify via WebSocket
  const io = req.app.get('io');
  io?.to(`bounty:${bounty.id}`).emit('bounty:status_change', { bountyId: bounty.id, status });

  res.json(successResponse(updated));
});

// POST /bounties/:id/release  — Seeker approves + releases payment
router.post('/:id/release', requireSeeker, async (req: Request, res: Response): Promise<void> => {
  const bounty = await prisma.bounty.findFirst({
    where: { id: req.params.id as string, seekerId: req.user.sub, status: BountyStatus.COMPLETED }
  });

  if (!bounty) {
    res.status(404).json(errorResponse('Bounty not found or not yet complete', 'NOT_FOUND'));
    return;
  }

  if (!bounty.dudeId) {
    res.status(400).json(errorResponse('No Dude assigned', 'NO_DUDE'));
    return;
  }

  const commissionPct = parseInt(process.env.PLATFORM_COMMISSION_PERCENT || '20');
  const totalPaise = bounty.fee * 100;
  const platformFee = Math.round(totalPaise * commissionPct / 100);
  const dudeAmount = totalPaise - platformFee;

  // Atomic DB transaction — both records or neither
  await prisma.$transaction([
    prisma.bounty.update({
      where: { id: bounty.id },
      data: { status: BountyStatus.COMPLETED, releasedAt: new Date() }
    }),
    prisma.transaction.create({
      data: {
        bountyId: bounty.id, userId: bounty.dudeId,
        type: 'PAYOUT', amount: dudeAmount, status: 'PENDING',
      }
    }),
    prisma.transaction.create({
      data: {
        bountyId: bounty.id, userId: req.user.sub,
        type: 'FEE', amount: platformFee, status: 'COMPLETED',
      }
    }),
  ]);

  // TODO: Trigger actual Razorpay Route payout to Dude's bank
  // await triggerRazorpayPayout(bounty.dudeId, dudeAmount);

  await sendPushNotification(
    bounty.dudeId,
    '₹' + (dudeAmount / 100) + ' is on the way! 💰',
    'Payment released. Great work!',
    { bountyId: bounty.id, type: 'PAYMENT_RELEASED' }
  );

  const io = req.app.get('io');
  io?.to(`bounty:${bounty.id}`).emit('bounty:payment_released', { bountyId: bounty.id });

  res.json(successResponse({ dudeAmount: dudeAmount / 100, platformFee: platformFee / 100 }, 'Payment released'));
});

// POST /bounties/:id/dispute
router.post('/:id/dispute', async (req: Request, res: Response): Promise<void> => {
  const { reason } = req.body;
  if (!reason) { res.status(400).json(errorResponse('Reason required', 'VALIDATION_ERROR')); return; }

  const bounty = await prisma.bounty.findFirst({
    where: {
      id: req.params.id as string,
      OR: [{ seekerId: req.user.sub }, { dudeId: req.user.sub }]
    }
  });

  if (!bounty) { res.status(404).json(errorResponse('Bounty not found', 'NOT_FOUND')); return; }

  const dispute = await prisma.dispute.create({
    data: { bountyId: bounty.id, raisedById: req.user.sub, reason }
  });

  await prisma.bounty.update({ where: { id: bounty.id }, data: { status: BountyStatus.DISPUTED } });

  res.status(201).json(successResponse(dispute, 'Dispute raised. Admin will review within 24 hours.'));
});

// POST /bounties/:id/review
router.post('/:id/review', requireSeeker, async (req: Request, res: Response): Promise<void> => {
  const { rating, comment } = req.body;

  if (!rating || rating < 1 || rating > 5) {
    res.status(400).json(errorResponse('Rating must be 1-5', 'VALIDATION_ERROR'));
    return;
  }

  const bounty = await prisma.bounty.findFirst({
    where: { id: req.params.id as string, seekerId: req.user.sub, status: BountyStatus.COMPLETED }
  });

  if (!bounty?.dudeId) { res.status(404).json(errorResponse('Bounty not found', 'NOT_FOUND')); return; }

  // Block duplicate review
  const existing = await prisma.review.findUnique({ where: { bountyId: bounty.id } });
  if (existing) { res.status(409).json(errorResponse('Already reviewed', 'DUPLICATE')); return; }

  const review = await prisma.review.create({
    data: {
      bountyId: bounty.id,
      reviewerId: req.user.sub,
      revieweeId: bounty.dudeId,
      rating: Math.round(rating),
      comment,
    }
  });

  // Update Dude's average rating
  const allReviews = await prisma.review.aggregate({
    where: { revieweeId: bounty.dudeId },
    _avg: { rating: true },
    _count: { rating: true },
  });

  await prisma.dudeProfile.update({
    where: { userId: bounty.dudeId },
    data: {
      rating: allReviews._avg.rating || 0,
      totalTasks: allReviews._count.rating,
    }
  });

  res.status(201).json(successResponse(review, 'Review submitted'));
});

// DELETE /bounties/:id  — cancel OPEN bounty
router.delete('/:id', requireSeeker, async (req: Request, res: Response): Promise<void> => {
  const bounty = await prisma.bounty.findFirst({
    where: { id: req.params.id as string, seekerId: req.user.sub, status: BountyStatus.OPEN }
  });

  if (!bounty) { res.status(404).json(errorResponse('Bounty not found or cannot be cancelled', 'NOT_FOUND')); return; }

  await prisma.bounty.update({ where: { id: bounty.id }, data: { status: BountyStatus.CANCELLED } });

  // TODO: Trigger Razorpay refund

  res.json(successResponse(null, 'Bounty cancelled. Refund will be processed in 5-7 days.'));
});

export default router;
