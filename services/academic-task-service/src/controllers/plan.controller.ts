import { Response, NextFunction } from 'express';
import { AuthRequest } from '../types';
import planService from '../services/plan.service';

export const getPlans = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const plans = await planService.getPlans(req.user!.userId);
    res.json({ success: true, data: plans });
  } catch (error) {
    next(error);
  }
};

export const createPlan = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const plan = await planService.createPlan(req.user!.userId, req.body);
    res.status(201).json({ success: true, data: plan });
  } catch (error) {
    next(error);
  }
};

export const getPlan = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const plan = await planService.getPlan(req.user!.userId, BigInt(req.params.id));
    res.json({ success: true, data: plan });
  } catch (error) {
    next(error);
  }
};

export const updatePlan = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const plan = await planService.updatePlan(req.user!.userId, BigInt(req.params.id), req.body);
    res.json({ success: true, data: plan });
  } catch (error) {
    next(error);
  }
};

export const deletePlan = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await planService.deletePlan(req.user!.userId, BigInt(req.params.id));
    res.json({ success: true, message: 'Study plan deleted successfully' });
  } catch (error) {
    next(error);
  }
};

export default {
  getPlans,
  createPlan,
  getPlan,
  updatePlan,
  deletePlan,
};
