import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { TodayView } from '../components/views/TodayView';
import { DashboardView } from '../components/views/DashboardView';
import { TimetableView } from '../components/views/TimetableView';
import { ViewMode } from '../design-system/tokens';

export const DashboardPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  
  const initialView = (searchParams.get('view') as ViewMode) || 'today';
  const [currentView, setCurrentView] = useState<ViewMode>(
    ['today', 'dashboard', 'timetable'].includes(initialView) ? initialView : 'today'
  );

  useEffect(() => {
    const viewParam = searchParams.get('view') as ViewMode;
    if (viewParam && ['today', 'dashboard', 'timetable'].includes(viewParam)) {
      setCurrentView(viewParam);
    }
  }, [searchParams]);

  return (
    <AppLayout>
      <div className="w-full">
        {currentView === 'today' && <TodayView />}
        {currentView === 'dashboard' && <DashboardView />}
        {currentView === 'timetable' && <TimetableView />}
      </div>
    </AppLayout>
  );
};
