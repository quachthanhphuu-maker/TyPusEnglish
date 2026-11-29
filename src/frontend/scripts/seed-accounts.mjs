import { PrismaClient } from '@prisma/client';
import { hash } from '@node-rs/argon2';

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL || 'postgresql://typusenglish:localdev-only@127.0.0.1:5433/typusenglish_auth?schema=public',
    },
  },
});

const ARGON2ID_OPTIONS = {
  algorithm: 2,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
};

async function main() {
  const commonPassword = 'Password123!';
  const passwordHash = await hash(commonPassword, ARGON2ID_OPTIONS);
  const now = new Date();

  // 1. Update existing registered user phut0522@gmail.com / giaovien
  const existingUser = await prisma.user.findFirst({
    where: { OR: [{ email: 'phut0522@gmail.com' }, { username: 'giaovien' }] },
  });

  if (existingUser) {
    await prisma.user.update({
      where: { id: existingUser.id },
      data: {
        emailVerified: now,
        passwordHash,
        onboardingStatus: 'COMPLETE',
      },
    });

    await prisma.userRole.upsert({
      where: { userId_role: { userId: existingUser.id, role: 'TUTOR' } },
      create: { userId: existingUser.id, role: 'TUTOR' },
      update: {},
    });

    await prisma.userPreference.upsert({
      where: { userId: existingUser.id },
      create: { userId: existingUser.id, activeWorkspaceRole: 'TUTOR' },
      update: { activeWorkspaceRole: 'TUTOR' },
    });

    console.log(`Updated existing user: ${existingUser.email} / ${existingUser.username}`);
  }

  // 2. Seed standard role accounts for easy testing
  const seedAccounts = [
    { email: 'tutor@typus.local', username: 'tutor', name: 'Giáo Viên Test', role: 'TUTOR' },
    { email: 'student@typus.local', username: 'student', name: 'Học Sinh Test', role: 'STUDENT' },
    { email: 'parent@typus.local', username: 'parent', name: 'Phụ Huynh Test', role: 'PARENT' },
    { email: 'learner@typus.local', username: 'learner', name: 'Tự Học Test', role: 'INDEPENDENT_LEARNER' },
  ];

  for (const acc of seedAccounts) {
    const user = await prisma.user.upsert({
      where: { email: acc.email },
      create: {
        email: acc.email,
        username: acc.username,
        name: acc.name,
        passwordHash,
        emailVerified: now,
        onboardingStatus: 'COMPLETE',
      },
      update: {
        username: acc.username,
        name: acc.name,
        passwordHash,
        emailVerified: now,
        onboardingStatus: 'COMPLETE',
      },
    });

    await prisma.userRole.upsert({
      where: { userId_role: { userId: user.id, role: acc.role } },
      create: { userId: user.id, role: acc.role },
      update: {},
    });

    await prisma.userPreference.upsert({
      where: { userId: user.id },
      create: { userId: user.id, activeWorkspaceRole: acc.role },
      update: { activeWorkspaceRole: acc.role },
    });

    console.log(`Seeded account: ${acc.email} (${acc.username}) - Role: ${acc.role}`);
  }

  console.log(`\nAll test accounts configured with password: ${commonPassword}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
