import { Router, Request, Response } from 'express';
import { PrismaClient, BountyStatus } from '@prisma/client';
import { authenticate } from '../middleware/auth';
import { successResponse } from '../utils/jwt';
import { sendPushNotification } from '../services/notifications';
import { logger } from '../utils/logger';

const router = Router();
const prisma = new PrismaClient();
router.use(authenticate);

router.get('/', async (req: Request, res: Response): Promise<void> => {
  const notifications = await prisma.notification.findMany({
    where: { userId: req.user.sub },
    orderBy: { sentAt: 'desc' }, take: 30,
  });
  res.json(successResponse({
    notifications,
    unreadCount: notifications.filter(n => !n.isRead).length,
  }));
});

router.post('/read/:id', async (req: Request, res: Response): Promise<void> => {
  await prisma.notification.updateMany({
    where: { id: req.params.id as string, userId: req.user.sub },
    data: { isRead: true },
  });
  res.json(successResponse(null));
});

export default router;

export async function startAutoReleaseCron(): Promise<void> {
  const HOURS = parseInt(process.env.BOUNTY_AUTO_RELEASE_HOURS || '48');
  logger.info(`Auto-release cron started — releases after ${HOURS} hours`);
  async function run() {
    try {
      const cutoff = new Date(Date.now() - HOURS * 3600000);
      const stale = await prisma.bounty.findMany({
        where: { status: BountyStatus.COMPLETED, completedAt: { lte: cutoff }, releasedAt: null },
        take: 50,
      });
      for (const bounty of stale) {
        if (!bounty.dudeId) continue;
        const pct = parseInt(process.env.PLATFORM_COMMISSION_PERCENT || '20');
        const total = bounty.fee * 100;
        const fee = Math.round(total * pct / 100);
        const dudeAmt = total - fee;
        await prisma.$transaction([
          prisma.bounty.update({ where: { id: bounty.id }, data: { releasedAt: new Date() } }),
          prisma.transaction.create({
            data: { bountyId: bounty.id, userId: bounty.dudeId,
              type: 'PAYOUT', amount: dudeAmt, status: 'PENDING',
              notes: 'Auto-released after 48 hours' },
          }),
        ]);
        await sendPushNotification(bounty.dudeId, `₹${dudeAmt/100} auto-released 💰`,
          'Payment released after 48 hours.', { bountyId: bounty.id, type: 'PAYMENT_RELEASED' });
        logger.info(`Auto-released bounty ${bounty.id}`);
      }
    } catch (err) { logger.error('Auto-release cron error: ' + err); }
  }
  run();
  setInterval(run, 3600000);
}
