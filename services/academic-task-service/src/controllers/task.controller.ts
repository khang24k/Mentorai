import { Response, NextFunction } from 'express';
import { AuthRequest } from '../types';
import taskService from '../services/task.service';

export const getTasks = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const tasks = await taskService.getTasks(req.user!.userId, req.query);
    res.json({ success: true, data: tasks });
  } catch (error) {
    next(error);
  }
};

export const createTask = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const task = await taskService.createTask(req.user!.userId, req.body);
    res.status(201).json({ success: true, data: task });
  } catch (error) {
    next(error);
  }
};

export const getTask = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const task = await taskService.getTask(req.user!.userId, BigInt(req.params.id));
    res.json({ success: true, data: task });
  } catch (error) {
    next(error);
  }
};

export const updateTask = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const task = await taskService.updateTask(req.user!.userId, BigInt(req.params.id), req.body);
    res.json({ success: true, data: task });
  } catch (error) {
    next(error);
  }
};

export const updateTaskStatus = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const task = await taskService.updateTaskStatus(req.user!.userId, BigInt(req.params.id), req.body.status);
    res.json({ success: true, data: task });
  } catch (error) {
    next(error);
  }
};

export const deleteTask = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await taskService.deleteTask(req.user!.userId, BigInt(req.params.id));
    res.json({ success: true, message: 'Task deleted successfully' });
  } catch (error) {
    next(error);
  }
};

export const getStats = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const stats = await taskService.getDashboardStats(req.user!.userId);
    res.json({ success: true, data: stats });
  } catch (error) {
    next(error);
  }
};

export const bulkUpdateStatus = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { ids, status } = req.body;
    await taskService.bulkUpdateStatus(req.user!.userId, ids, status);
    res.json({ success: true, message: 'Tasks updated successfully' });
  } catch (error) {
    next(error);
  }
};

export const bulkDeleteTasks = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { ids } = req.body;
    await taskService.bulkDeleteTasks(req.user!.userId, ids);
    res.json({ success: true, message: 'Tasks deleted successfully' });
  } catch (error) {
    next(error);
  }
};

export default {
  getTasks,
  createTask,
  getTask,
  updateTask,
  updateTaskStatus,
  deleteTask,
  getStats,
  bulkUpdateStatus,
  bulkDeleteTasks,
};
