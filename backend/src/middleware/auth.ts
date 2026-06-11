import { Request, Response, NextFunction } from 'express';
import { Role } from '@prisma/client';
import { verifyAccessToken, JWTPayload, errorResponse } from '../utils/jwt';
import { getRedis, RedisKeys } from '../config/redis';

declare global {
  namespace Express {
    interface Request {
      user: JWTPayload;
    }
  }
}

export async function authenticate(
  req: Request, res: Response, next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json(errorResponse('No token provided', 'UNAUTHORIZED'));
    return;
  }
  const token = authHeader.split(' ')[1];
  try {
    const payload = verifyAccessToken(token);
    const blacklisted = await getRedis().exists(
      RedisKeys.blacklistedToken(payload.jti)
    );
    if (blacklisted) {
      res.status(401).json(errorResponse('Token revoked', 'TOKEN_REVOKED'));
      return;
    }
    req.user = payload;
    next();
  } catch (err: any) {
    if (err.name === 'TokenExpiredError') {
      res.status(401).json(errorResponse('Token expired', 'TOKEN_EXPIRED'));
      return;
    }
    res.status(401).json(errorResponse('Invalid token', 'INVALID_TOKEN'));
  }
}

export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json(errorResponse('Not authenticated', 'UNAUTHORIZED'));
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json(errorResponse('Forbidden', 'FORBIDDEN'));
      return;
    }
    next();
  };
}

export const requireSeeker = requireRole(Role.SEEKER, Role.ADMIN);
export const requireDude   = requireRole(Role.DUDE,   Role.ADMIN);
export const requireAdmin  = requireRole(Role.ADMIN);
