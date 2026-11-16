import React from 'react';
import { AppLayout } from '../components/layout/AppLayout';
import { EmptyState } from '../components/common/EmptyState';

export const CalendarPage: React.FC = () => <AppLayout><div className="mx-auto max-w-5xl"><h1 className="mb-5 text-2xl font-bold">Lịch deadline</h1><EmptyState title="Chưa có API lịch nhiệm vụ" description="Academic Service hiện cung cấp lịch học theo lớp môn học. Lịch deadline cần Task Service, hiện chưa có implementation backend." /></div></AppLayout>;
