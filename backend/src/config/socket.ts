import { Server as HTTPServer } from 'http';
import { Server, Socket } from 'socket.io';
import { PrismaClient, MessageType } from '@prisma/client';
import {
  updateDudeLocation, removeDudeFromIndex,
  findNearbyDudes, acquireBountyLock,
  trackPingedDude, getPingedDudes,
} from '../config/redis';
import { verifyAccessToken } from '../utils/jwt';
import { logger } from '../utils/logger';
import { sendPushNotification } from '../services/notifications';

const prisma = new PrismaClient();

// Track socket → userId and userId → socket mappings
const socketToUser = new Map<string, { userId: string; role: string; name?: string }>();
const userToSocket = new Map<string, string>();

export function initSocketServer(httpServer: HTTPServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.FRONTEND_URL || '*',
      methods: ['GET', 'POST'],
    },
    transports: ['websocket', 'polling'],
  });

  // ── JWT Authentication Middleware ─────────────────────────────────────────
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token ||
                  socket.handshake.headers?.authorization?.split(' ')[1];

    if (!token) {
      return next(new Error('Authentication required'));
    }

    try {
      const payload = verifyAccessToken(token);
      socket.data.userId = payload.sub;
      socket.data.role = payload.role;
      socket.data.phone = payload.phone;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  // ── Connection Handler ────────────────────────────────────────────────────
  io.on('connection', (socket: Socket) => {
    const { userId, role } = socket.data;
    logger.info(`Socket connected: ${userId} (${role}) → ${socket.id}`);

    // Track connection
    socketToUser.set(socket.id, { userId, role });
    userToSocket.set(userId, socket.id);

    // ── DUDE: Go Online ───────────────────────────────────────────────────
    socket.on('dude:online', async ({ lat, lng, name }: {
      lat: number; lng: number; name: string;
    }) => {
      try {
        await updateDudeLocation(userId, lat, lng);
        socketToUser.set(socket.id, { userId, role, name });

        // Notify admin dashboard
        io.emit('admin:dude_online', { dudeId: userId, name, lat, lng });

        socket.emit('dude:registered', {
          success: true,
          message: `You're live, ${name}! Ready to accept bounties.`,
        });

        logger.info(`Dude ${userId} online at (${lat}, ${lng})`);
      } catch (err) {
        logger.error('dude:online error', err);
      }
    });

    // ── DUDE: Location Update (every 10 seconds) ──────────────────────────
    socket.on('dude:location_update', async ({ lat, lng }: {
      lat: number; lng: number;
    }) => {
      try {
        await updateDudeLocation(userId, lat, lng);

        // Check if Dude has an active bounty
        const activeBounty = await prisma.bounty.findFirst({
          where: {
            dudeId: userId,
            status: { in: ['ACCEPTED', 'IN_PROGRESS'] },
          },
        });

        if (activeBounty) {
          // Broadcast location to Seeker watching this bounty
          io.to(`bounty:${activeBounty.id}`).emit('seeker:dude_location', {
            dudeId: userId,
            lat, lng,
            bountyId: activeBounty.id,
            timestamp: Date.now(),
          });
        }

        // Broadcast to admin dashboard
        io.to('admin_room').emit('admin:location_update', { dudeId: userId, lat, lng });
      } catch (err) {
        logger.error('dude:location_update error', err);
      }
    });

    // ── DUDE: Accept Bounty ───────────────────────────────────────────────
    socket.on('dude:accept_bounty', async ({ bountyId }: { bountyId: string }) => {
      try {
        // Step 1: Try to acquire the distributed lock
        const won = await acquireBountyLock(bountyId, userId);

        if (!won) {
          socket.emit('dude:bounty_taken', {
            bountyId,
            message: 'Another Dude was faster! Keep looking.',
          });
          return;
        }

        // Step 2: Double-check bounty is still OPEN in DB
        const bounty = await prisma.bounty.findFirst({
          where: { id: bountyId, status: 'OPEN' },
          include: { seeker: true },
        });

        if (!bounty) {
          socket.emit('dude:bounty_taken', { bountyId, message: 'Bounty no longer available.' });
          return;
        }

        // Step 3: Check Dude has bank details
        const bankDetails = await prisma.bankDetails.findUnique({ where: { userId } });
        if (!bankDetails) {
          socket.emit('dude:error', {
            message: 'Please add your UPI/bank details before accepting bounties.',
            code: 'BANK_DETAILS_REQUIRED',
          });
          return;
        }

        // Step 4: Assign bounty to this Dude
        const updated = await prisma.bounty.update({
          where: { id: bountyId },
          data: {
            dudeId: userId,
            status: 'ACCEPTED',
            acceptedAt: new Date(),
          },
          include: { dude: true },
        });

        // Step 5: Put Seeker and Dude in the same bounty room
        socket.join(`bounty:${bountyId}`);

        // Notify Seeker
        const seekerSocketId = userToSocket.get(bounty.seekerId);
        if (seekerSocketId) {
          const seekerSocket = io.sockets.sockets.get(seekerSocketId);
          seekerSocket?.join(`bounty:${bountyId}`);

          io.to(`bounty:${bountyId}`).emit('seeker:dude_assigned', {
            bountyId,
            dudeId: userId,
            dudeName: updated.dude?.fullName || 'Your Dude',
            message: `${updated.dude?.fullName || 'A Dude'} has accepted your bounty!`,
          });
        }

        // Notify winning Dude
        socket.emit('dude:bounty_accepted', {
          bountyId,
          seekerLocation: { lat: bounty.lat, lng: bounty.lng, address: bounty.address },
          message: 'You got the bounty! Head to the area now.',
        });

        // Notify all other pinged Dudes that bounty is taken
        const pingedDudes = await getPingedDudes(bountyId);
        pingedDudes
          .filter((id) => id !== userId)
          .forEach((dudeId) => {
            const dudeSocketId = userToSocket.get(dudeId);
            if (dudeSocketId) {
              io.to(dudeSocketId).emit('dude:bounty_taken', {
                bountyId,
                message: 'This bounty was taken by another Dude.',
              });
            }
          });

        // FCM push to Seeker
        await sendPushNotification(
          bounty.seekerId,
          'Dude Found! 🎉',
          `${updated.dude?.fullName || 'A Dude'} is on the way to scout PGs for you.`,
          { bountyId, type: 'BOUNTY_ACCEPTED' },
        );

        logger.info(`Bounty ${bountyId} accepted by Dude ${userId}`);
        io.to('admin_room').emit('admin:bounty_accepted', { bountyId, dudeId: userId });

      } catch (err) {
        logger.error('dude:accept_bounty error', err);
        socket.emit('dude:error', { message: 'Failed to accept bounty. Please try again.' });
      }
    });

    // ── SEEKER: Join bounty room ───────────────────────────────────────────
    socket.on('seeker:watch_bounty', ({ bountyId }: { bountyId: string }) => {
      socket.join(`bounty:${bountyId}`);
      logger.debug(`Seeker ${userId} watching bounty ${bountyId}`);
    });

    // ── CHAT: Send message ────────────────────────────────────────────────
    socket.on('chat:send', async ({ bountyId, content, mediaUrl, mediaType, lat, lng }: {
      bountyId: string;
      content?: string;
      mediaUrl?: string;
      mediaType?: MessageType;
      lat?: number;
      lng?: number;
    }) => {
      try {
        // Verify sender is a bounty participant
        const bounty = await prisma.bounty.findFirst({
          where: {
            id: bountyId,
            OR: [{ seekerId: userId }, { dudeId: userId }],
          },
        });

        if (!bounty) {
          socket.emit('chat:error', { message: 'Not a participant in this bounty.' });
          return;
        }

        // Save message to database
        const message = await prisma.message.create({
          data: {
            bountyId,
            senderId: userId,
            content,
            mediaUrl,
            mediaType: mediaType || MessageType.TEXT,
            lat,
            lng,
          },
          include: { sender: { select: { id: true, fullName: true, avatarUrl: true } } },
        });

        // Broadcast to all participants in the bounty room
        io.to(`bounty:${bountyId}`).emit('chat:message', message);

        // FCM push to the other party (if not in app)
        const otherUserId = userId === bounty.seekerId ? bounty.dudeId : bounty.seekerId;
        if (otherUserId) {
          await sendPushNotification(
            otherUserId,
            `New message from ${message.sender.fullName || 'Your contact'}`,
            content || '📸 Shared media',
            { bountyId, messageId: message.id, type: 'NEW_MESSAGE' },
          );
        }

      } catch (err) {
        logger.error('chat:send error', err);
      }
    });

    // ── CHAT: Typing indicator ────────────────────────────────────────────
    socket.on('chat:typing', ({ bountyId }: { bountyId: string }) => {
      socket.to(`bounty:${bountyId}`).emit('chat:typing', { userId });
    });

    // ── ADMIN: Join admin room ────────────────────────────────────────────
    socket.on('admin:join', () => {
      if (socket.data.role === 'ADMIN') {
        socket.join('admin_room');
        socket.emit('admin:joined', { message: 'Admin room joined' });
      }
    });

    // ── Disconnect ────────────────────────────────────────────────────────
    socket.on('disconnect', async () => {
      const user = socketToUser.get(socket.id);
      if (user) {
        socketToUser.delete(socket.id);
        userToSocket.delete(user.userId);

        // Remove Dude from geo index
        if (user.role === 'DUDE') {
          await removeDudeFromIndex(user.userId);
          io.to('admin_room').emit('admin:dude_offline', { dudeId: user.userId });
          logger.info(`Dude ${user.userId} went offline`);
        }
      }
    });
  });

  return io;
}

// Helper to get socket ID for a user (used by HTTP routes to emit events)
export function getSocketForUser(userId: string): string | undefined {
  return userToSocket.get(userId);
}

export function emitToUser(io: Server, userId: string, event: string, data: unknown): void {
  const socketId = userToSocket.get(userId);
  if (socketId) {
    io.to(socketId).emit(event, data);
  }
}
