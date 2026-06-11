import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { Role } from '@prisma/client';

export interface JWTPayload {
  sub: string;
  phone: string;
  role: Role;
  jti: string;
}
export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}
export function generateTokens(userId: string, phone: string, role: Role): TokenPair {
  const jti = uuidv4();
  const payload: JWTPayload = { sub: userId, phone, role, jti };
  const accessToken = jwt.sign(payload, process.env.JWT_ACCESS_SECRET!, {
    expiresIn: (process.env.JWT_ACCESS_EXPIRES_IN || '15m') as any,
  });
  const refreshToken = jwt.sign({ sub: userId, jti }, process.env.JWT_REFRESH_SECRET!, {
    expiresIn: (process.env.JWT_REFRESH_EXPIRES_IN || '7d') as any,
  });
  return { accessToken, refreshToken };
}
export function verifyAccessToken(token: string): JWTPayload {
  return jwt.verify(token, process.env.JWT_ACCESS_SECRET!) as JWTPayload;
}
export function verifyRefreshToken(token: string): { sub: string; jti: string } {
  return jwt.verify(token, process.env.JWT_REFRESH_SECRET!) as { sub: string; jti: string };
}
export function successResponse<T>(data: T, message?: string) {
  return { success: true, message: message || 'OK', data };
}
export function errorResponse(message: string, code?: string) {
  return { success: false, message, code: code || 'ERROR' };
}
