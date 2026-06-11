import { PrismaClient, PropertyType, RoomType, FurnishingType } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding properties into database...');

  // Ensure we have a default owner/user to assign properties to
  let owner = await prisma.user.findFirst({
    where: { phone: '9876543210' }
  });

  if (!owner) {
    owner = await prisma.user.create({
      data: {
        phone: '9876543210',
        fullName: 'Test Owner',
        role: 'OWNER',
      }
    });
  }

  // Clear existing properties to prevent duplicates
  await prisma.property.deleteMany();

  const propertiesToCreate = [
    {
      ownerId: owner.id,
      type: PropertyType.FLAT,
      name: 'Sunrise Apartment',
      address: 'Indiranagar, Bengaluru, Karnataka 560038',
      area: 'Indiranagar',
      city: 'Bengaluru',
      lat: 12.9716,
      lng: 77.6271,
      rentMin: 18500,
      rentMax: 20000,
      deposit: 50000,
      roomTypes: [RoomType.ONE_BHK],
      furnishing: FurnishingType.SEMI_FURNISHED,
      amenities: ['Power Backup', '24/7 Water', 'Gated Security'],
      photos: ['https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=400&q=80'],
      isVerified: true,
    },
    {
      ownerId: owner.id,
      type: PropertyType.FLAT,
      name: 'Green Valley Residency',
      address: 'HSR Layout, Bengaluru, Karnataka 560102',
      area: 'HSR Layout',
      city: 'Bengaluru',
      lat: 12.9141,
      lng: 77.6369,
      rentMin: 22000,
      rentMax: 25000,
      deposit: 60000,
      roomTypes: [RoomType.TWO_BHK],
      furnishing: FurnishingType.FULLY_FURNISHED,
      amenities: ['Gym Access', 'Parking space', 'Balcony view'],
      photos: ['https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=400&q=80'],
      isVerified: true,
    },
    {
      ownerId: owner.id,
      type: PropertyType.FLAT,
      name: 'Metro Heights',
      address: 'Indiranagar Metro Station Rd, Bengaluru 560038',
      area: 'Indiranagar',
      city: 'Bengaluru',
      lat: 12.9784,
      lng: 77.6391,
      rentMin: 28500,
      rentMax: 32000,
      deposit: 80000,
      roomTypes: [RoomType.THREE_BHK],
      furnishing: FurnishingType.SEMI_FURNISHED,
      amenities: ['Lift Access', 'Close to Metro', 'Security Guard'],
      photos: ['https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=400&q=80'],
      isVerified: false,
    },
    {
      ownerId: owner.id,
      type: PropertyType.PG,
      name: 'Starlight Coliving PG',
      address: 'Koramangala 4th Block, Bengaluru, Karnataka 560034',
      area: 'Koramangala',
      city: 'Bengaluru',
      lat: 12.9279,
      lng: 77.6271,
      rentMin: 12000,
      rentMax: 15000,
      deposit: 24000,
      roomTypes: [RoomType.SINGLE],
      furnishing: FurnishingType.FULLY_FURNISHED,
      amenities: ['High-speed Wi-Fi', 'Daily Meals', 'Housekeeping'],
      photos: ['https://images.unsplash.com/photo-1554995207-c18c203602cb?auto=format&fit=crop&w=400&q=80'],
      isVerified: true,
    },
    {
      ownerId: owner.id,
      type: PropertyType.PG,
      name: 'Skyline Luxury Stay PG',
      address: 'Indiranagar, Bengaluru, Karnataka 560038',
      area: 'Indiranagar',
      city: 'Bengaluru',
      lat: 12.9698,
      lng: 77.6413,
      rentMin: 14500,
      rentMax: 17000,
      deposit: 30000,
      roomTypes: [RoomType.DOUBLE],
      furnishing: FurnishingType.FULLY_FURNISHED,
      amenities: ['AC Rooms', 'Lounge Access', 'Weekly Events'],
      photos: ['https://images.unsplash.com/photo-1598928506311-c55ded91a20c?auto=format&fit=crop&w=400&q=80'],
      isVerified: true,
    }
  ];

  for (const data of propertiesToCreate) {
    const p = await prisma.property.create({ data });
    console.log(`Created property: ${p.name} (${p.id})`);
  }

  console.log('Seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
