import { prisma } from '../config/database';
import { AppError } from '../types';

export const getSubjects = async (userId: bigint) => {
  return prisma.subject.findMany({
    where: {
      user_id: userId,
      deleted_at: null
    },
    orderBy: { created_at: 'desc' }
  });
};

export const createSubject = async (userId: bigint, data: any) => {
  return prisma.subject.create({
    data: {
      ...data,
      user_id: userId
    }
  });
};

export const getSubject = async (userId: bigint, subjectId: bigint) => {
  const subject = await prisma.subject.findFirst({
    where: {
      id: subjectId,
      user_id: userId,
      deleted_at: null
    },
    include: {
      _count: {
        select: { tasks: { where: { deleted_at: null } } }
      }
    }
  });

  if (!subject) throw new AppError(404, 'NOT_FOUND', 'Subject not found');
  return subject;
};

export const updateSubject = async (userId: bigint, subjectId: bigint, data: any) => {
  const subject = await prisma.subject.findFirst({
    where: { id: subjectId, user_id: userId, deleted_at: null }
  });
  if (!subject) throw new AppError(404, 'NOT_FOUND', 'Subject not found');

  return prisma.subject.update({
    where: { id: subjectId },
    data
  });
};

export const deleteSubject = async (userId: bigint, subjectId: bigint) => {
  const subject = await prisma.subject.findFirst({
    where: { id: subjectId, user_id: userId, deleted_at: null }
  });
  if (!subject) throw new AppError(404, 'NOT_FOUND', 'Subject not found');

  return prisma.subject.update({
    where: { id: subjectId },
    data: { deleted_at: new Date() }
  });
};

export default {
  getSubjects,
  createSubject,
  getSubject,
  updateSubject,
  deleteSubject
};
