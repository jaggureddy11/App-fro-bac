import Redis from 'ioredis';
import { logger } from '../utils/logger';

// ─────────────────────────────────────────────
// Redis Client Singleton
// ─────────────────────────────────────────────

let redis: Redis;

export function getRedis(): Redis {
  if (!redis) {
    redis = new Redis(process.env.REDIS_URL!, {
      maxRetriesPerRequest: 3,
      retryStrategy: (times) => {
        if (times > 3) {
          logger.error('Redis connection failed after 3 retries');
          return null;
        }
        return Math.min(times * 200, 2000);
      },
      lazyConnect: true,
    });

    redis.on('connect', () => logger.info('Redis connected'));
    redis.on('error', (err) => logger.error('Redis error:', err));
    redis.on('close', () => logger.warn('Redis connection closed'));
  }
  return redis;
}

// ─────────────────────────────────────────────
// Key Helpers — all Redis keys in one place
// ─────────────────────────────────────────────

export const RedisKeys = {
  // OTP
  otp: (phone: string) => `otp:${phone}`,
  otpAttempts: (phone: string) => `otp_attempts:${phone}`,

  // Sessions
  refreshToken: (userId: string) => `refresh:${userId}`,
  blacklistedToken: (jti: string) => `blacklist:${jti}`,
  fcmToken: (userId: string) => `fcm:${userId}`,

  // Dude Location GEO Index
  activeDudes: () => 'active_dudes',
  dudeTTL: (dudeId: string) => `dude_ttl:${dudeId}`,

  // Bounty Matching
  bountyLock: (bountyId: string) => `bounty_lock:${bountyId}`,
  bountyPings: (bountyId: string) => `bounty_pings:${bountyId}`,

  // Rate Limiting
  rateLimit: (key: string) => `rate:${key}`,

  // Cache
  propertyCache: (id: string) => `property:${id}`,
  nearbyProperties: (lat: number, lng: number, radius: number) =>
    `nearby:${lat.toFixed(3)}:${lng.toFixed(3)}:${radius}`,
};

// ─────────────────────────────────────────────
// TTL Constants (seconds)
// ─────────────────────────────────────────────

export const TTL = {
  OTP: 10 * 60,              // 10 minutes
  OTP_ATTEMPTS: 10 * 60,     // 10 minutes
  REFRESH_TOKEN: 7 * 24 * 3600, // 7 days
  BLACKLISTED_TOKEN: 15 * 60,   // 15 minutes (same as access token)
  DUDE_ONLINE: 30,           // 30 seconds — auto-expires if offline
  BOUNTY_LOCK: 30,           // 30 seconds race condition window
  BOUNTY_PINGS: 60,          // 60 seconds ping list
  PROPERTY_CACHE: 5 * 60,    // 5 minutes
  NEARBY_CACHE: 60,          // 60 seconds
};

// ─────────────────────────────────────────────
// OTP Service
// ─────────────────────────────────────────────

export async function storeOTP(phone: string, otp: string): Promise<void> {
  const r = getRedis();
  await r.set(RedisKeys.otp(phone), otp, 'EX', TTL.OTP);
}

export async function verifyOTP(phone: string, otp: string): Promise<boolean> {
  const r = getRedis();
  const stored = await r.get(RedisKeys.otp(phone));

  // Dev override — always accept 123456 in development
  if (process.env.NODE_ENV === 'development' && otp === '123456') {
    return true;
  }

  if (!stored || stored !== otp) return false;

  // Delete OTP after successful verification (one-time use)
  await r.del(RedisKeys.otp(phone));
  return true;
}

export async function checkOTPRateLimit(phone: string): Promise<boolean> {
  const r = getRedis();
  const key = RedisKeys.otpAttempts(phone);
  const attempts = await r.incr(key);

  if (attempts === 1) {
    await r.expire(key, TTL.OTP_ATTEMPTS);
  }

  return attempts <= 5; // Max 5 OTP sends per 10 minutes
}

// ─────────────────────────────────────────────
// Dude Location GEO Index
// ─────────────────────────────────────────────

export async function updateDudeLocation(
  dudeId: string,
  lat: number,
  lng: number,
): Promise<void> {
  const r = getRedis();

  // GEOADD stores as longitude, latitude (Redis convention)
  await r.geoadd(RedisKeys.activeDudes(), lng, lat, dudeId);

  // Per-Dude TTL key — if this expires, Dude went offline
  await r.set(RedisKeys.dudeTTL(dudeId), '1', 'EX', TTL.DUDE_ONLINE);
}

export interface NearbyDude {
  dudeId: string;
  distanceKm: number;
  lat: number;
  lng: number;
}

export async function findNearbyDudes(
  lat: number,
  lng: number,
  radiusKm: number = 5,
  limit: number = 10,
): Promise<NearbyDude[]> {
  const r = getRedis();

  // GEOSEARCH is available in Redis 6.2+
  // Falls back to GEORADIUS for older versions
  const results = await r.call(
    'GEOSEARCH',
    RedisKeys.activeDudes(),
    'FROMLONLAT', String(lng), String(lat),
    'BYRADIUS', String(radiusKm), 'km',
    'ASC',
    'LIMIT', String(limit),
    'WITHCOORD',
    'WITHDIST',
  ) as Array<[string, string, [string, string]]>;

  if (!results || results.length === 0) return [];

  // Filter out Dudes whose TTL has expired (went offline)
  const nearby: NearbyDude[] = [];
  for (const result of results) {
    const [dudeId, distance, [lngStr, latStr]] = result;
    const ttl = await r.exists(RedisKeys.dudeTTL(dudeId));

    if (ttl) {
      nearby.push({
        dudeId,
        distanceKm: parseFloat(distance),
        lat: parseFloat(latStr),
        lng: parseFloat(lngStr),
      });
    }
  }

  return nearby;
}

export async function removeDudeFromIndex(dudeId: string): Promise<void> {
  const r = getRedis();
  await r.zrem(RedisKeys.activeDudes(), dudeId);
  await r.del(RedisKeys.dudeTTL(dudeId));
}

// ─────────────────────────────────────────────
// Bounty Race Condition Lock
// ─────────────────────────────────────────────

export async function acquireBountyLock(
  bountyId: string,
  dudeId: string,
): Promise<boolean> {
  const r = getRedis();
  // SET key value NX EX seconds — atomic, only first caller wins
  const result = await r.set(
    RedisKeys.bountyLock(bountyId),
    dudeId,
    'EX',
    TTL.BOUNTY_LOCK,
    'NX',
  );
  return result === 'OK'; // true = you won the race
}

export async function releaseBountyLock(bountyId: string): Promise<void> {
  const r = getRedis();
  await r.del(RedisKeys.bountyLock(bountyId));
}

// Track which Dudes were pinged for a bounty
export async function trackPingedDude(bountyId: string, dudeId: string): Promise<void> {
  const r = getRedis();
  await r.sadd(RedisKeys.bountyPings(bountyId), dudeId);
  await r.expire(RedisKeys.bountyPings(bountyId), TTL.BOUNTY_PINGS);
}

export async function getPingedDudes(bountyId: string): Promise<string[]> {
  const r = getRedis();
  return r.smembers(RedisKeys.bountyPings(bountyId));
}
