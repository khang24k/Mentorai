import mongoose from 'mongoose';
import { env } from './env';
import { logger } from '../utils/logger';

let isConnected = false;

export const isDatabaseConnected = (): boolean => isConnected;

export const connectDatabase = async (): Promise<boolean> => {
  try {
    logger.info(`Connecting to MongoDB at: ${env.MONGODB_URI}...`);
    await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
    });
    isConnected = true;
    logger.info('Successfully connected to MongoDB');
    return true;
  } catch (error: any) {
    isConnected = false;
    logger.warn('⚠️ [MongoDB Warning] Không thể kết nối đến MongoDB: ' + (error?.message || error));
    logger.warn('💡 [Hướng dẫn]: Hãy đảm bảo dịch vụ MongoDB đang chạy tại localhost:27017,');
    logger.warn('   hoặc cấu hình connection string MongoDB Atlas Cloud vào AI_MONGODB_URI trong file services/ai-assistant-service/.env.');
    return false;
  }
};
