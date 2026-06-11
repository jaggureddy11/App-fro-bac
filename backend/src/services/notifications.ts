import { PrismaClient, NotificationType } from '@prisma/client';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();

export async function sendPushNotification(
  userId: string,
  title: string,
  body: string,
  data: Record<string, string> = {},
  type: NotificationType = NotificationType.GENERAL
): Promise<void> {
  try {
    await prisma.notification.create({
      data: { userId, type, title, body, data },
    });
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { fcmToken: true },
    });
    if (!user?.fcmToken) return;
    // FCM sending — add Firebase Admin SDK later
    logger.debug(`Push queued for ${userId}: ${title}`);
  } catch (err) {
    logger.error('Push notification failed: ' + err);
  }
}

export async function sendPushToMany(
  userIds: string[],
  title: string,
  body: string,
  data: Record<string, string> = {}
): Promise<void> {
  await Promise.allSettled(
    userIds.map((id) => sendPushNotification(id, title, body, data))
  );
}
