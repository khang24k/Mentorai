import 'dotenv/config';
import prisma from '../config/database';
import { UserRole } from '../types';

const USAGE =
  'Cách dùng: npm run user:set-role --prefix services/auth-user-service -- <email> [ADMIN|USER]';

const run = async () => {
  const email = process.argv[2]?.trim().toLowerCase();
  const roleArg = (process.argv[3] || 'ADMIN').trim().toUpperCase();

  if (!email) {
    console.error('Thiếu tham số <email>.');
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }

  if (roleArg !== 'ADMIN' && roleArg !== 'USER') {
    console.error(`Vai trò không hợp lệ: "${roleArg}". Chỉ chấp nhận ADMIN hoặc USER.`);
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }

  const nextRole = roleArg as UserRole;

  const user = await prisma.user.findFirst({
    where: {
      email: { equals: email, mode: 'insensitive' },
      deleted_at: null,
    },
  });

  if (!user) {
    console.error(`Không tìm thấy tài khoản đang hoạt động với email: ${email}`);
    process.exitCode = 1;
    return;
  }

  if (user.role === nextRole) {
    console.log(
      `Tài khoản #${user.id.toString()} (${user.full_name} - ${user.email}) đã có vai trò ${nextRole}.`
    );
    return;
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { role: nextRole },
  });

  console.log(
    `Đã cập nhật vai trò tài khoản #${updated.id.toString()} (${updated.full_name} - ${updated.email}): ${user.role} -> ${updated.role}`
  );
};

run()
  .catch((error) => {
    console.error('Cập nhật vai trò thất bại:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
