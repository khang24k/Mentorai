import '../src/config/env';
import { PrismaClient } from '../src/generated/client';
import { DEFAULT_CURRICULUM_TEMPLATES } from '../src/config/iuh-template.config';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding academic-service curriculum templates...');

  for (const tpl of DEFAULT_CURRICULUM_TEMPLATES) {
    await prisma.curriculumTemplate.upsert({
      where: { code: tpl.code },
      update: {
        name: tpl.name,
        university: tpl.university,
        major: tpl.major,
        cohort: tpl.cohort,
        total_credits: tpl.totalCredits,
        grading_scale: tpl.payload.gradingScale as any,
        period_config: tpl.payload.periodConfig as any,
        template_data: tpl.payload as any,
        is_active: true,
      },
      create: {
        code: tpl.code,
        name: tpl.name,
        university: tpl.university,
        major: tpl.major,
        cohort: tpl.cohort,
        total_credits: tpl.totalCredits,
        grading_scale: tpl.payload.gradingScale as any,
        period_config: tpl.payload.periodConfig as any,
        template_data: tpl.payload as any,
        is_active: true,
      },
    });
    console.log(`✅ Template seeded: [${tpl.code}] ${tpl.name}`);
  }
}

main()
  .catch((e) => {
    console.error('❌ Seeding academic-service error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

