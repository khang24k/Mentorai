import React from 'react';
import { AppLayout } from '../components/layout/AppLayout';
import { EmptyState } from '../components/common/EmptyState';

export const TasksPage: React.FC = () => <AppLayout><div className="mx-auto max-w-5xl"><h1 className="mb-5 text-2xl font-bold">Nhiệm vụ</h1><EmptyState title="Task Service chưa được triển khai" description="Backend hiện chưa có API tạo, đọc, cập nhật hoặc xóa nhiệm vụ. Màn hình này sẽ không gửi yêu cầu tới endpoint không tồn tại." /></div></AppLayout>;
