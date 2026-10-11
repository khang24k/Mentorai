import { Response, NextFunction } from 'express';
import { AuthRequest } from '../types';
import sessionService from '../services/session.service';

export const startSession = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const session = await sessionService.startSession(req.user!.userId, req.body);
    res.status(201).json({ success: true, message: 'Đã bắt đầu phiên tập trung', data: session });
  } catch (error) {
    next(error);
  }
};

export const endSession = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const sessionId = BigInt(req.params.id);
    const session = await sessionService.endSession(req.user!.userId, sessionId, req.body);
    res.json({ success: true, message: 'Đã hoàn thành phiên tập trung!', data: session });
  } catch (error) {
    next(error);
  }
};

export const getSessionHistory = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await sessionService.getSessionHistory(req.user!.userId);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export default {
  startSession,
  endSession,
  getSessionHistory,
};
