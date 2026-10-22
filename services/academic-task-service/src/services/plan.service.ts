import { prisma } from '../config/database';
import { AppError } from '../types';

export const getPlans = async (userId: bigint) => {
  const plans = await prisma.studyPlan.findMany({
    where: {
      user_id: userId,
      deleted_at: null,
    },
    include: {
      _count: {
        select: {
          tasks: { where: { deleted_at: null } },
          plan_subjects: true,
        },
      },
      plan_subjects: {
        include: {
          subject: {
            select: {
              id: true,
              name: true,
              color_code: true,
              credit_hours: true,
            },
          },
        },
      },
    },
    orderBy: { created_at: 'desc' },
  });

  return plans.map((plan) => ({
    ...plan,
    subjects: plan.plan_subjects.map((ps) => ps.subject),
    taskCount: plan._count.tasks,
    subjectCount: plan._count.plan_subjects,
  }));
};

export const getPlan = async (userId: bigint, planId: bigint) => {
  const plan = await prisma.studyPlan.findFirst({
    where: {
      id: planId,
      user_id: userId,
      deleted_at: null,
    },
    include: {
      plan_subjects: {
        include: {
          subject: true,
        },
      },
      tasks: {
        where: { deleted_at: null },
        include: {
          subject: {
            select: {
              id: true,
              name: true,
              color_code: true,
            },
          },
        },
        orderBy: { due_date: 'asc' },
      },
    },
  });

  if (!plan) throw new AppError(404, 'NOT_FOUND', 'Study plan not found');

  return {
    ...plan,
    subjects: plan.plan_subjects.map((ps) => ps.subject),
  };
};

export const createPlan = async (userId: bigint, data: any) => {
  const { title, description, start_date, end_date, status = 'active', subject_ids } = data;

  if (new Date(end_date) < new Date(start_date)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'End date cannot be before start date');
  }

  let planSubjectsData;
  if (Array.isArray(subject_ids) && subject_ids.length > 0) {
    const validSubjects = await prisma.subject.findMany({
      where: {
        id: { in: subject_ids.map((id: string | number) => BigInt(id)) },
        user_id: userId,
        deleted_at: null,
      },
      select: { id: true },
    });

    planSubjectsData = {
      create: validSubjects.map((sub) => ({
        subject: { connect: { id: sub.id } },
      })),
    };
  }

  const plan = await prisma.studyPlan.create({
    data: {
      user_id: userId,
      title,
      description,
      start_date: new Date(start_date),
      end_date: new Date(end_date),
      status,
      plan_subjects: planSubjectsData,
    },
    include: {
      plan_subjects: {
        include: {
          subject: {
            select: {
              id: true,
              name: true,
              color_code: true,
            },
          },
        },
      },
    },
  });

  return {
    ...plan,
    subjects: plan.plan_subjects.map((ps) => ps.subject),
  };
};

export const updatePlan = async (userId: bigint, planId: bigint, data: any) => {
  const existingPlan = await prisma.studyPlan.findFirst({
    where: { id: planId, user_id: userId, deleted_at: null },
  });
  if (!existingPlan) throw new AppError(404, 'NOT_FOUND', 'Study plan not found');

  const { title, description, start_date, end_date, status, subject_ids } = data;

  const effectiveStart = start_date ? new Date(start_date) : existingPlan.start_date;
  const effectiveEnd = end_date ? new Date(end_date) : existingPlan.end_date;

  if (effectiveEnd < effectiveStart) {
    throw new AppError(400, 'VALIDATION_ERROR', 'End date cannot be before start date');
  }

  const updateData: any = {};
  if (title !== undefined) updateData.title = title;
  if (description !== undefined) updateData.description = description;
  if (start_date !== undefined) updateData.start_date = new Date(start_date);
  if (end_date !== undefined) updateData.end_date = new Date(end_date);
  if (status !== undefined) updateData.status = status;

  return await prisma.$transaction(async (tx) => {
    if (Array.isArray(subject_ids)) {
      // Delete existing links and re-create with validated user subjects
      await tx.planSubject.deleteMany({
        where: { plan_id: planId },
      });

      if (subject_ids.length > 0) {
        const validSubjects = await tx.subject.findMany({
          where: {
            id: { in: subject_ids.map((id: string | number) => BigInt(id)) },
            user_id: userId,
            deleted_at: null,
          },
          select: { id: true },
        });

        updateData.plan_subjects = {
          create: validSubjects.map((sub) => ({
            subject: { connect: { id: sub.id } },
          })),
        };
      }
    }

    const updatedPlan = await tx.studyPlan.update({
      where: { id: planId },
      data: updateData,
      include: {
        plan_subjects: {
          include: {
            subject: {
              select: {
                id: true,
                name: true,
                color_code: true,
              },
            },
          },
        },
      },
    });

    return {
      ...updatedPlan,
      subjects: updatedPlan.plan_subjects.map((ps) => ps.subject),
    };
  });
};

export const deletePlan = async (userId: bigint, planId: bigint) => {
  const existingPlan = await prisma.studyPlan.findFirst({
    where: { id: planId, user_id: userId, deleted_at: null },
  });
  if (!existingPlan) throw new AppError(404, 'NOT_FOUND', 'Study plan not found');

  return prisma.studyPlan.update({
    where: { id: planId },
    data: { deleted_at: new Date() },
  });
};

export default {
  getPlans,
  getPlan,
  createPlan,
  updatePlan,
  deletePlan,
};
