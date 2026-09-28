import { Response, NextFunction } from 'express';
import { AuthRequest, AppError, ApiResponse } from '../types';
import * as chatService from '../services/chat.service';
import * as openaiService from '../services/openai.service';
import { env } from '../config/env';

export const listConversations = async (req: AuthRequest, res: Response<ApiResponse>, next: NextFunction) => {
  try {
    const userId = Number(req.user!.userId);
    const conversations = await chatService.getConversations(userId);
    res.json({ success: true, data: conversations });
  } catch (error) {
    next(error);
  }
};

export const getConversation = async (req: AuthRequest, res: Response<ApiResponse>, next: NextFunction) => {
  try {
    const userId = Number(req.user!.userId);
    const conversation = await chatService.getConversation(userId, req.params.id);
    if (!conversation) {
      throw new AppError(404, 'NOT_FOUND', 'Conversation not found');
    }
    res.json({ success: true, data: conversation });
  } catch (error) {
    next(error);
  }
};

export const createConversation = async (req: AuthRequest, res: Response<ApiResponse>, next: NextFunction) => {
  try {
    const userId = Number(req.user!.userId);
    const { title, contextType, contextId } = req.body;
    const conversation = await chatService.createConversation(userId, title, contextType, contextId);
    res.status(201).json({ success: true, data: conversation });
  } catch (error) {
    next(error);
  }
};

export const deleteConversation = async (req: AuthRequest, res: Response<ApiResponse>, next: NextFunction) => {
  try {
    const userId = Number(req.user!.userId);
    const success = await chatService.deleteConversation(userId, req.params.id);
    if (!success) {
      throw new AppError(404, 'NOT_FOUND', 'Conversation not found');
    }
    res.json({ success: true, message: 'Conversation deleted successfully' });
  } catch (error) {
    next(error);
  }
};

export const updateTitle = async (req: AuthRequest, res: Response<ApiResponse>, next: NextFunction) => {
  try {
    const userId = Number(req.user!.userId);
    const { title } = req.body;
    const success = await chatService.updateConversationTitle(userId, req.params.id, title);
    if (!success) {
      throw new AppError(404, 'NOT_FOUND', 'Conversation not found');
    }
    res.json({ success: true, message: 'Title updated successfully' });
  } catch (error) {
    next(error);
  }
};

export const sendMessage = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = Number(req.user!.userId);
    const { message, conversationId } = req.body;

    const dailyCount = await chatService.getDailyMessageCount(userId);
    if (dailyCount >= env.MAX_MESSAGES_PER_DAY) {
      return res.status(429).json({
        success: false,
        error: { code: 'RATE_LIMIT_EXCEEDED', message: 'Daily message limit reached' }
      });
    }

    let conversation;
    if (conversationId) {
      conversation = await chatService.getConversation(userId, conversationId);
      if (!conversation) {
        return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Conversation not found' } });
      }
    } else {
      conversation = await chatService.createConversation(userId, message.substring(0, 30) + '...');
    }

    // 1. Persist user message IMMEDIATELY to guarantee durability even if streaming fails
    await chatService.addMessageToConversation(String(conversation._id), 'user', message, 0);

    const messagesHistory = chatService.buildConversationHistory(conversation);
    messagesHistory.push({ role: 'user', content: message });

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');

    // First send conversation ID if it's new
    res.write(`data: ${JSON.stringify({ conversationId: conversation._id })}\n\n`);

    let fullAIResponse = '';
    let isFinished = false;
    const abortController = new AbortController();

    req.on('close', () => {
      if (!isFinished) {
        abortController.abort();
        if (fullAIResponse.trim()) {
          chatService.addMessageToConversation(
            String(conversation._id),
            'ai',
            fullAIResponse + ' [Phản hồi bị gián đoạn]',
            0,
            env.DEFAULT_AI_MODEL
          ).catch((e) => console.error('Failed to save interrupted AI message:', e));
        }
      }
    });

    try {
      await openaiService.streamChatCompletion(
        messagesHistory,
        (chunk) => {
          fullAIResponse += chunk;
          res.write(`data: ${JSON.stringify({ content: chunk })}\n\n`);
        },
        async (usage) => {
          isFinished = true;
          await chatService.addMessageToConversation(
            String(conversation._id),
            'ai',
            fullAIResponse,
            usage.totalTokens,
            env.DEFAULT_AI_MODEL
          );
          res.write(`data: ${JSON.stringify({ done: true, usage })}\n\n`);
          res.end();
        },
        abortController.signal
      );
    } catch (streamError: any) {
      isFinished = true;
      if (fullAIResponse.trim()) {
        await chatService.addMessageToConversation(
          String(conversation._id),
          'ai',
          fullAIResponse + ' [Phản hồi bị gián đoạn]',
          0,
          env.DEFAULT_AI_MODEL
        ).catch(() => {});
      }
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify({ error: streamError?.message || 'Lỗi xử lý phản hồi từ AI' })}\n\n`);
        res.end();
      }
    }
  } catch (error) {
    if (!res.headersSent) {
      next(error);
    } else if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({ error: 'Internal Server Error' })}\n\n`);
      res.end();
    }
  }
};
