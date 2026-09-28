import mongoose, { Document, Schema } from 'mongoose';

export interface IMessage {
  sender: 'user' | 'ai';
  content: string;
  tokensUsed?: number;
  modelVersion?: string;
  createdAt: Date;
}

export interface IChatConversation extends Document {
  userId: number; // Storing BigInt as Number, or just Number
  sessionTitle: string;
  contextType?: 'general' | 'subject' | 'task';
  contextId?: number;
  messages: IMessage[];
  totalTokensUsed: number;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const MessageSchema = new Schema<IMessage>({
  sender: { type: String, enum: ['user', 'ai'], required: true },
  content: { type: String, required: true },
  tokensUsed: { type: Number },
  modelVersion: { type: String },
  createdAt: { type: Date, default: Date.now }
}, { _id: false });

const ChatConversationSchema = new Schema<IChatConversation>({
  userId: { type: Number, required: true, index: true },
  sessionTitle: { type: String, default: 'Cuộc hội thoại mới' },
  contextType: { type: String, enum: ['general', 'subject', 'task'] },
  contextId: { type: Number },
  messages: [MessageSchema],
  totalTokensUsed: { type: Number, default: 0 },
  isDeleted: { type: Boolean, default: false }
}, {
  timestamps: true
});

ChatConversationSchema.index({ userId: 1, updatedAt: -1 });
ChatConversationSchema.index({ userId: 1, isDeleted: 1 });

export const ChatConversation = mongoose.model<IChatConversation>('ChatConversation', ChatConversationSchema, 'chat_conversations');
