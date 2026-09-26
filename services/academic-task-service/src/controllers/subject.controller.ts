import { Response, NextFunction } from 'express';
import { AuthRequest } from '../types';
import subjectService from '../services/subject.service';

export const getSubjects = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const subjects = await subjectService.getSubjects(req.user!.userId);
    res.json({ success: true, data: subjects });
  } catch (error) {
    next(error);
  }
};

export const createSubject = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const subject = await subjectService.createSubject(req.user!.userId, req.body);
    res.status(201).json({ success: true, data: subject });
  } catch (error) {
    next(error);
  }
};

export const getSubject = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const subject = await subjectService.getSubject(req.user!.userId, BigInt(req.params.id));
    res.json({ success: true, data: subject });
  } catch (error) {
    next(error);
  }
};

export const updateSubject = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const subject = await subjectService.updateSubject(req.user!.userId, BigInt(req.params.id), req.body);
    res.json({ success: true, data: subject });
  } catch (error) {
    next(error);
  }
};

export const deleteSubject = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await subjectService.deleteSubject(req.user!.userId, BigInt(req.params.id));
    res.json({ success: true, message: 'Subject deleted successfully' });
  } catch (error) {
    next(error);
  }
};

export default {
  getSubjects,
  createSubject,
  getSubject,
  updateSubject,
  deleteSubject
};
