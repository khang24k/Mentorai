import { prisma } from '../config/database';
import { AppError } from '../types';

export const getTasks = async (userId: bigint, query: any) => {
  const where: any = {
    user_id: userId,
    deleted_at: null
  };

  if (query.status) where.status = query.status;
  if (query.subjectId) where.subject_id = BigInt(query.subjectId);
  if (query.priority) where.priority = query.priority;
  if (query.search) {
    where.title = { contains: query.search, mode: 'insensitive' };
  }

  return prisma.task.findMany({
    where,
    include: {
      subject: {
        select: {
          id: true,
          name: true,
          color_code: true
        }
      }
    },
    orderBy: { due_date: 'asc' }
  });
};

export const createTask = async (userId: bigint, data: any) => {
  if (new Date(data.due_date) < new Date()) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Deadline cannot be in the past');
  }

  const taskData: any = {
    ...data,
    user_id: userId
  };
  
  if (data.subject_id) taskData.subject_id = BigInt(data.subject_id);

  return prisma.task.create({
    data: taskData,
    include: {
      subject: {
        select: {
          id: true,
          name: true,
          color_code: true
        }
      }
    }
  });
};

export const getTask = async (userId: bigint, taskId: bigint) => {
  const task = await prisma.task.findFirst({
    where: {
      id: taskId,
      user_id: userId,
      deleted_at: null
    },
    include: {
      subject: {
        select: {
          id: true,
          name: true,
          color_code: true
        }
      }
    }
  });

  if (!task) throw new AppError(404, 'NOT_FOUND', 'Task not found');
  return task;
};

export const updateTask = async (userId: bigint, taskId: bigint, data: any) => {
  const task = await prisma.task.findFirst({
    where: { id: taskId, user_id: userId, deleted_at: null }
  });
  if (!task) throw new AppError(404, 'NOT_FOUND', 'Task not found');
  
  if (data.due_date && new Date(data.due_date) < new Date()) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Deadline cannot be in the past');
  }

  const updateData = { ...data };
  if (updateData.subject_id) updateData.subject_id = BigInt(updateData.subject_id);

  return prisma.task.update({
    where: { id: taskId },
    data: updateData,
    include: {
      subject: {
        select: {
          id: true,
          name: true,
          color_code: true
        }
      }
    }
  });
};

export const updateTaskStatus = async (userId: bigint, taskId: bigint, status: string) => {
  const task = await prisma.task.findFirst({
    where: { id: taskId, user_id: userId, deleted_at: null }
  });
  if (!task) throw new AppError(404, 'NOT_FOUND', 'Task not found');

  return prisma.task.update({
    where: { id: taskId },
    data: { status },
    include: {
      subject: {
        select: {
          id: true,
          name: true,
          color_code: true
        }
      }
    }
  });
};

export const deleteTask = async (userId: bigint, taskId: bigint) => {
  const task = await prisma.task.findFirst({
    where: { id: taskId, user_id: userId, deleted_at: null }
  });
  if (!task) throw new AppError(404, 'NOT_FOUND', 'Task not found');

  return prisma.task.update({
    where: { id: taskId },
    data: { deleted_at: new Date() }
  });
};

export const getDashboardStats = async (userId: bigint) => {
  const totalSubjects = await prisma.subject.count({
    where: { user_id: userId, deleted_at: null }
  });

  const totalTasks = await prisma.task.count({
    where: { user_id: userId, deleted_at: null }
  });

  const completedTasks = await prisma.task.count({
    where: { user_id: userId, status: 'completed', deleted_at: null }
  });

  const completionPercentage = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;

  const upcomingDeadlines = await prisma.task.findMany({
    where: {
      user_id: userId,
      deleted_at: null,
      status: { not: 'completed' },
      due_date: { gte: new Date() }
    },
    include: {
      subject: {
        select: {
          id: true,
          name: true,
          color_code: true
        }
      }
    },
    orderBy: { due_date: 'asc' },
    take: 5
  });

  return {
    totalSubjects,
    totalTasks,
    completedTasks,
    completionPercentage,
    upcomingDeadlines
  };
};

export default {
  getTasks,
  createTask,
  getTask,
  updateTask,
  updateTaskStatus,
  deleteTask,
  getDashboardStats
};
