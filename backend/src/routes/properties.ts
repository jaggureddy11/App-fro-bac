import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate, requireDude } from '../middleware/auth';
import { successResponse, errorResponse } from '../utils/jwt';

const router = Router();
const prisma = new PrismaClient();

// GET /properties?lat=&lng=&radius=&type=&budgetMax=&verified=
router.get('/', async (req: Request, res: Response): Promise<void> => {
  const { lat, lng, radius = 3, type, budgetMax, budgetMin, verified } = req.query;

  if (!lat || !lng) {
    res.status(400).json(errorResponse('lat and lng required', 'VALIDATION_ERROR'));
    return;
  }

  const latF = parseFloat(lat as string);
  const lngF = parseFloat(lng as string);
  const radiusF = parseFloat(radius as string);

  // Haversine bounding box for fast pre-filter
  const latDelta = radiusF / 111;
  const lngDelta = radiusF / (111 * Math.cos(latF * Math.PI / 180));

  const properties = await prisma.property.findMany({
    where: {
      isActive: true,
      lat: { gte: latF - latDelta, lte: latF + latDelta },
      lng: { gte: lngF - lngDelta, lte: lngF + lngDelta },
      ...(type && { type: type as any }),
      ...(budgetMin && { rentMin: { gte: parseInt(budgetMin as string) } }),
      ...(budgetMax && { rentMax: { lte: parseInt(budgetMax as string) } }),
      ...(verified === 'true' && { isVerified: true }),
    },
    include: {
      reports: {
        orderBy: { visitedAt: 'desc' },
        take: 1,
        select: {
          wifiSpeed: true, cleanliness: true, foodQuality: true,
          safety: true, noiseLevel: true, notes: true, photos: true, visitedAt: true,
          dude: { select: { fullName: true, avatarUrl: true } }
        }
      },
      _count: { select: { saves: true } }
    },
    orderBy: { isVerified: 'desc' },
    take: 50,
  });

  // Sort by actual distance
  const withDistance = properties.map(p => ({
    ...p,
    distanceKm: haversine(latF, lngF, p.lat, p.lng)
  })).sort((a, b) => a.distanceKm - b.distanceKm);

  res.json(successResponse(withDistance));
});

// GET /properties/saved
router.get('/saved', authenticate, async (req: Request, res: Response): Promise<void> => {
  const saved = await prisma.savedStay.findMany({
    where: { userId: req.user.sub },
    include: { property: { include: { reports: { take: 1, orderBy: { visitedAt: 'desc' } } } } },
    orderBy: { createdAt: 'desc' },
  });
  res.json(successResponse(saved.map(s => s.property)));
});

// GET /properties/:id
router.get('/:id', async (req: Request, res: Response): Promise<void> => {
  const property = await prisma.property.findUnique({
    where: { id: req.params.id as string, isActive: true },
    include: {
      reports: {
        orderBy: { visitedAt: 'desc' },
        take: 5,
        include: { dude: { select: { fullName: true, avatarUrl: true } } }
      },
      owner: { select: { fullName: true, phone: true } },
      _count: { select: { saves: true } }
    }
  });

  if (!property) {
    res.status(404).json(errorResponse('Property not found', 'NOT_FOUND'));
    return;
  }

  res.json(successResponse(property));
});

// POST /properties/:id/save  — toggle
router.post('/:id/save', authenticate, async (req: Request, res: Response): Promise<void> => {
  const existing = await prisma.savedStay.findUnique({
    where: { userId_propertyId: { userId: req.user.sub, propertyId: req.params.id as string } }
  });

  if (existing) {
    await prisma.savedStay.delete({ where: { id: existing.id } });
    res.json(successResponse({ saved: false }));
  } else {
    await prisma.savedStay.create({ data: { userId: req.user.sub, propertyId: req.params.id as string } });
    res.json(successResponse({ saved: true }));
  }
});

// POST /properties/:id/report  — Dude submits report
router.post('/:id/report', authenticate, requireDude, async (req: Request, res: Response): Promise<void> => {
  const { wifiSpeed, cleanliness, foodQuality, safety, noiseLevel, naturalLight, waterSupply, notes, photos } = req.body;

  const report = await prisma.propertyReport.create({
    data: {
      propertyId: req.params.id as string,
      dudeId: req.user.sub,
      wifiSpeed, cleanliness, foodQuality, safety,
      noiseLevel, naturalLight, waterSupply, notes,
      photos: photos || [],
    }
  });

  // Mark property as verified
  await prisma.property.update({
    where: { id: req.params.id as string },
    data: { isVerified: true, lastScoutedAt: new Date() }
  });

  res.status(201).json(successResponse(report, 'Report submitted'));
});

function haversine(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default router;
