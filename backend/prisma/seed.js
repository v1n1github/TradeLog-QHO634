const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  await prisma.reflection.deleteMany({});
  await prisma.trade.deleteMany({});
  await prisma.evaluationResponse.deleteMany({});
  await prisma.user.deleteMany({});

  const adminHash = await bcrypt.hash('admin123', 12);

  await prisma.user.create({
    data: {
      username: 'admin',
      email: 'admin@tradelog.com',
      passwordHash: adminHash,
      role: 'admin',
      isActive: true,
    },
  });

  console.log('Created 1 pre-seeded admin account');
  console.log('\nLogin credentials:');
  console.log('  Admin -> username: admin | password: admin123');
  console.log('\nTrader users should register via the Signup page.');
  console.log('Database ready.\n');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
