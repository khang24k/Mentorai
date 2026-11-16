import React from 'react';
import { AppLayout } from '../components/layout/AppLayout';
import { EmptyState } from '../components/common/EmptyState';

export const AiChatPage: React.FC = () => <AppLayout><div className="mx-auto max-w-5xl"><h1 className="mb-5 text-2xl font-bold">Trợ lý AI</h1><EmptyState title="AI Assistant Service chưa được triển khai" description="Backend hiện chưa có endpoint hội thoại AI. Frontend không gọi các API /ai chưa được service cung cấp." /></div></AppLayout>;
