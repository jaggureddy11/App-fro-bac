import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { PrismaClient, BountyStatus } from '@prisma/client';
import { authenticate, requireDude } from '../middleware/auth';
import { successResponse, errorResponse } from '../utils/jwt';
import { findNearbyDudes, trackPingedDude } from '../config/redis';
import { sendPushNotification } from '../services/notifications';
import { logger } from '../utils/logger';

const router = Router();
const prisma = new PrismaClient();

// ── POST /payments/webhook  — Razorpay calls this after payment ───────────────
// NOTE: This route receives RAW body (configured in index.ts)
router.post('/webhook', async (req: Request, res: Response): Promise<void> => {
  const signature = req.headers['x-razorpay-signature'] as string;

  // Verify webhook signature — CRITICAL security check
  const expectedSignature = crypto
    .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET!)
    .update(req.body)
    .digest('hex');

  if (signature !== expectedSignature) {
    logger.warn('Invalid Razorpay webhook signature');
    res.status(400).json({ error: 'Invalid signature' });
    return;
  }

  const event = JSON.parse(req.body.toString());
  logger.info(`Razorpay webhook: ${event.event}`);

  if (event.event === 'payment.captured') {
    const payment = event.payload.payment.entity;
    const orderId = payment.order_id;

    // Idempotency — check if already processed
    const existing = await prisma.transaction.findFirst({
      where: { razorpayPaymentId: payment.id }
    });
    if (existing) { res.json({ received: true }); return; }

    // Find the bounty by Razorpay order ID
    const bounty = await prisma.bounty.findFirst({
      where: { escrowTxId: orderId, status: BountyStatus.PENDING_PAYMENT }
    });

    if (bounty) {
      // Set bounty to OPEN
      await prisma.bounty.update({
        where: { id: bounty.id },
        data: { status: BountyStatus.OPEN }
      });

      // Update transaction record
      await prisma.transaction.updateMany({
        where: { razorpayOrderId: orderId, status: 'PENDING' },
        data: { razorpayPaymentId: payment.id, status: 'COMPLETED' }
      });

      // Dispatch to nearby Dudes
      await dispatchBountyToDudes(bounty.id, bounty.lat, bounty.lng, bounty.fee, bounty.seekerId, req.app.get('io'));

      logger.info(`Bounty ${bounty.id} is now OPEN — dispatching to Dudes`);
    }
  }

  if (event.event === 'payment.failed') {
    const payment = event.payload.payment.entity;
    const orderId = payment.order_id;

    await prisma.bounty.updateMany({
      where: { escrowTxId: orderId },
      data: { status: 'CANCELLED' as BountyStatus }
    });

    await prisma.transaction.updateMany({
      where: { razorpayOrderId: orderId },
      data: { status: 'FAILED' }
    });
  }

  res.json({ received: true });
});

// Geo-dispatch helper — finds nearby Dudes and pings them
async function dispatchBountyToDudes(
  bountyId: string,
  lat: number,
  lng: number,
  fee: number,
  seekerId: string,
  io: any,
): Promise<void> {
  let dudes = await findNearbyDudes(lat, lng, 5);

  if (dudes.length === 0) {
    dudes = await findNearbyDudes(lat, lng, 10); // expand to 10km
  }

  if (dudes.length === 0) {
    await prisma.bounty.update({
      where: { id: bountyId },
      data: { status: 'NO_DUDES_AVAILABLE' as BountyStatus }
    });
    await sendPushNotification(
      seekerId,
      'No Dudes available',
      'No scouts in your area right now. Try again in a few minutes.',
      { bountyId, type: 'GENERAL' }
    );
    return;
  }

  logger.info(`Dispatching bounty ${bountyId} to ${dudes.length} Dudes`);

  const bounty = await prisma.bounty.findUnique({
    where: { id: bountyId },
    select: { area: true, city: true, budgetMin: true, budgetMax: true, type: true }
  });

  for (const dude of dudes) {
    await trackPingedDude(bountyId, dude.dudeId);

    // WebSocket ping
    if (io) {
      const dudeSocketId = io.sockets?.adapter?.rooms?.get(`user:${dude.dudeId}`)?.values().next().value;
      if (dudeSocketId) {
        io.to(dudeSocketId).emit('dude:bounty_ping', {
          bountyId,
          distance: dude.distanceKm.toFixed(1),
          fee,
          area: bounty?.area,
          city: bounty?.city,
          type: bounty?.type,
          budgetMin: bounty?.budgetMin,
          budgetMax: bounty?.budgetMax,
          expiresIn: 30,
        });
      }
    }

    // FCM push (for background Dudes)
    await sendPushNotification(
      dude.dudeId,
      `New Bounty ${dude.distanceKm.toFixed(1)}km away! 🏃`,
      `₹${fee} task near ${bounty?.area}. Tap to accept.`,
      { bountyId, type: 'BOUNTY_PING' }
    );
  }
}

// ── GET /payments/history ─────────────────────────────────────────────────────
router.get('/history', authenticate, async (req: Request, res: Response): Promise<void> => {
  const transactions = await prisma.transaction.findMany({
    where: { userId: req.user.sub },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json(successResponse(transactions));
});

// ── GET /payments/balance  — Dude wallet ─────────────────────────────────────
router.get('/balance', authenticate, requireDude, async (req: Request, res: Response): Promise<void> => {
  const result = await prisma.transaction.groupBy({
    by: ['type'],
    where: { userId: req.user.sub, status: 'COMPLETED' },
    _sum: { amount: true },
  });

  const payouts = result.find(r => r.type === 'PAYOUT')?._sum.amount || 0;
  const withdrawals = result.find(r => r.type === 'WITHDRAWAL')?._sum.amount || 0;
  const balance = (payouts - withdrawals) / 100; // convert paise to rupees

  res.json(successResponse({ balanceINR: balance, balancePaise: payouts - withdrawals }));
});

export default router;
