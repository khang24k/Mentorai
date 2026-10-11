import { Response, NextFunction } from 'express';
import { AuthRequest } from '../types';
import gradeService from '../services/grade.service';

export const getSubjectGrades = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const subjectId = BigInt(req.params.id);
    const result = await gradeService.getSubjectGrades(req.user!.userId, subjectId);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const updateSubjectGrades = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const subjectId = BigInt(req.params.id);
    const { grades } = req.body;
    const result = await gradeService.updateSubjectGrades(req.user!.userId, subjectId, grades);
    res.json({ success: true, message: 'Đã lưu bảng điểm thành công', data: result });
  } catch (error) {
    next(error);
  }
};

export const getSemesterGpaSummary = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await gradeService.getSemesterGpaSummary(req.user!.userId);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export default {
  getSubjectGrades,
  updateSubjectGrades,
  getSemesterGpaSummary,
};
