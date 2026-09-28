import { ChatConversation, IChatConversation, IMessage } from '../models/ChatConversation';
import { ChatMessage, SYSTEM_PROMPT } from './openai.service';
import { isDatabaseConnected } from '../config/database';

// In-Memory Storage Fallback when MongoDB is offline
interface InMemoryConversation {
  _id: string;
  userId: number;
  sessionTitle: string;
  contextType: 'general' | 'subject' | 'task';
  contextId?: number;
  messages: IMessage[];
  totalTokensUsed: number;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const inMemoryStore = new Map<string, InMemoryConversation>();

export const createConversation = async (
  userId: number,
  title?: string,
  contextType?: 'general' | 'subject' | 'task',
  contextId?: number
): Promise<any> => {
  if (!isDatabaseConnected()) {
    const id = 'mem_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
    const conv: InMemoryConversation = {
      _id: id,
      userId,
      sessionTitle: title || 'Cuộc hội thoại mới',
      contextType: contextType || 'general',
      contextId,
      messages: [],
      totalTokensUsed: 0,
      isDeleted: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    inMemoryStore.set(id, conv);
    return conv;
  }

  const conversation = new ChatConversation({
    userId,
    sessionTitle: title || 'Cuộc hội thoại mới',
    contextType: contextType || 'general',
    contextId,
    messages: [],
  });
  return await conversation.save();
};

export const getConversations = async (userId: number): Promise<any[]> => {
  if (!isDatabaseConnected()) {
    const list: any[] = [];
    inMemoryStore.forEach((conv) => {
      if (conv.userId === userId && !conv.isDeleted) {
        const { messages, ...rest } = conv;
        list.push({
          ...rest,
          lastMessage: messages.length > 0 ? messages[messages.length - 1].content : undefined
        });
      }
    });
    return list.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  }

  return await ChatConversation.find({ userId, isDeleted: false })
    .sort({ updatedAt: -1 })
    .select('-messages');
};

export const getConversation = async (userId: number, conversationId: string): Promise<any | null> => {
  if (!isDatabaseConnected()) {
    const conv = inMemoryStore.get(conversationId);
    if (conv && conv.userId === userId && !conv.isDeleted) {
      return conv;
    }
    return null;
  }

  return await ChatConversation.findOne({ _id: conversationId, userId, isDeleted: false });
};

export const deleteConversation = async (userId: number, conversationId: string): Promise<boolean> => {
  if (!isDatabaseConnected()) {
    const conv = inMemoryStore.get(conversationId);
    if (conv && conv.userId === userId && !conv.isDeleted) {
      conv.isDeleted = true;
      conv.updatedAt = new Date();
      return true;
    }
    return false;
  }

  const result = await ChatConversation.updateOne(
    { _id: conversationId, userId, isDeleted: false },
    { $set: { isDeleted: true } }
  );
  return result.modifiedCount > 0;
};

export const updateConversationTitle = async (userId: number, conversationId: string, title: string): Promise<boolean> => {
  if (!isDatabaseConnected()) {
    const conv = inMemoryStore.get(conversationId);
    if (conv && conv.userId === userId && !conv.isDeleted) {
      conv.sessionTitle = title;
      conv.updatedAt = new Date();
      return true;
    }
    return false;
  }

  const result = await ChatConversation.updateOne(
    { _id: conversationId, userId, isDeleted: false },
    { $set: { sessionTitle: title } }
  );
  return result.modifiedCount > 0;
};

export const addMessageToConversation = async (
  conversationId: string,
  sender: 'user' | 'ai',
  content: string,
  tokensUsed: number = 0,
  modelVersion?: string
): Promise<void> => {
  const message: IMessage = {
    sender,
    content,
    tokensUsed,
    modelVersion,
    createdAt: new Date(),
  };

  if (!isDatabaseConnected()) {
    const conv = inMemoryStore.get(conversationId);
    if (conv) {
      conv.messages.push(message);
      conv.totalTokensUsed += tokensUsed;
      conv.updatedAt = new Date();
    }
    return;
  }

  await ChatConversation.updateOne(
    { _id: conversationId },
    {
      $push: { messages: message },
      $inc: { totalTokensUsed: tokensUsed }
    }
  );
};

export const getDailyMessageCount = async (userId: number): Promise<number> => {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const endOfDay = new Date();
  endOfDay.setHours(23, 59, 59, 999);

  if (!isDatabaseConnected()) {
    let count = 0;
    inMemoryStore.forEach((conv) => {
      if (conv.userId === userId && !conv.isDeleted) {
        for (const msg of conv.messages) {
          if (msg.sender === 'user' && msg.createdAt >= startOfDay && msg.createdAt <= endOfDay) {
            count++;
          }
        }
      }
    });
    return count;
  }

  // Optimized aggregation using $filter & $size instead of heavy $unwind
  const result = await ChatConversation.aggregate([
    { 
      $match: { 
        userId, 
        isDeleted: false,
        'messages.sender': 'user',
        'messages.createdAt': { $gte: startOfDay, $lte: endOfDay }
      } 
    },
    {
      $project: {
        dailyUserCount: {
          $size: {
            $filter: {
              input: '$messages',
              as: 'msg',
              cond: {
                $and: [
                  { $eq: ['$$msg.sender', 'user'] },
                  { $gte: ['$$msg.createdAt', startOfDay] },
                  { $lte: ['$$msg.createdAt', endOfDay] }
                ]
              }
            }
          }
        }
      }
    },
    {
      $group: {
        _id: null,
        total: { $sum: '$dailyUserCount' }
      }
    }
  ]);

  return result[0]?.total || 0;
};

export const buildConversationHistory = (conversation: IChatConversation, maxHistory: number = 10): ChatMessage[] => {
  const history: ChatMessage[] = [{ role: 'system', content: SYSTEM_PROMPT }];
  
  // Sliding Window: Only include the most recent N messages to control token usage and cost
  const recentMessages = conversation.messages.slice(-maxHistory);
  
  for (const msg of recentMessages) {
    history.push({
      role: msg.sender === 'user' ? 'user' : 'assistant',
      content: msg.content
    });
  }
  
  return history;
};
