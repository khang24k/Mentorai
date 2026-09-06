import { PrismaClient } from '../src/generated/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  const passwordHash = await bcrypt.hash('Password123!', 10);

  const demoUser = await prisma.user.upsert({
    where: { email: 'student@mentorai.edu.vn' },
    update: {},
    create: {
      email: 'student@mentorai.edu.vn',
      username: 'student_demo',
      full_name: 'Nguyễn Văn Demo',
      password_hash: passwordHash,
      avatar_url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=student',
    },
  });

  console.log(`✅ Demo user seeded: ${demoUser.email} (Password: Password123!)`);
}

main()
  .catch((e) => {
    console.error('❌ Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
