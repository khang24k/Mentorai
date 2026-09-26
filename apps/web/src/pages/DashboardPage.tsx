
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
import React, { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { useAuthStore } from '../stores/authStore';
import { useTaskStore } from '../stores/taskStore';
import { useSubjectStore } from '../stores/subjectStore';
import { usePlanStore } from '../stores/planStore';
import { useDashboardStore } from '../stores/dashboardStore';
import dayjs from 'dayjs';

export const DashboardPage: React.FC = () => {
  const { user } = useAuthStore();
  const { tasks, fetchTasks } = useTaskStore();
  const { subjects, fetchSubjects } = useSubjectStore();
  const { plans, fetchPlans } = usePlanStore();
  const { stats, fetchStats, isLoading } = useDashboardStore();

  useEffect(() => {
    fetchTasks();
    fetchSubjects();
    fetchPlans();
    fetchStats();
  }, [fetchTasks, fetchSubjects, fetchPlans, fetchStats]);

  const overdueCount = useMemo(() => {
    return tasks.filter((t) => dayjs(t.dueDate).isBefore(dayjs()) && t.status !== 'Completed').length;
  }, [tasks]);

  const activePlans = useMemo(() => {
    return plans.filter((p) => p.status === 'active');
  }, [plans]);

  // Breakdown statistics
  const breakdown = useMemo(() => {
    const total = tasks.length;
    const todo = tasks.filter((t) => t.status === 'Todo').length;
    const inProgress = tasks.filter((t) => t.status === 'In Progress').length;
    const completed = tasks.filter((t) => t.status === 'Completed').length;

    const highPrio = tasks.filter((t) => t.priority === 'High' && t.status !== 'Completed').length;
    const medPrio = tasks.filter((t) => t.priority === 'Medium' && t.status !== 'Completed').length;
    const lowPrio = tasks.filter((t) => t.priority === 'Low' && t.status !== 'Completed').length;

    const todoPct = total > 0 ? Math.round((todo / total) * 100) : 0;
    const inProgressPct = total > 0 ? Math.round((inProgress / total) * 100) : 0;
    const completedPct = total > 0 ? Math.round((completed / total) * 100) : 0;

    return {
      total,
      todo,
      inProgress,
      completed,
      todoPct,
      inProgressPct,
      completedPct,
      highPrio,
      medPrio,
      lowPrio,
    };
  }, [tasks]);

  const getRelativeTime = (date: string) => {
    const diffDays = dayjs(date).diff(dayjs(), 'day');
    if (diffDays < 0) return `Đã qua ${Math.abs(diffDays)} ngày`;
    if (diffDays === 0) return 'Hôm nay';
    return `Trong ${diffDays} ngày`;
  };

  return (
    <AppLayout>
      <div className="max-w-6xl mx-auto">
        <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Chào mừng trở lại, {user?.fullName}! 👋
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Đây là tổng quan tình hình học tập và kế hoạch của bạn.
            </p>
          </div>
          <div className="mt-4 sm:mt-0 flex space-x-3">
            <Link
              to="/plans"
              className="inline-flex items-center px-4 py-2 border border-slate-200 rounded-lg shadow-sm text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 transition-colors"
            >
              📅 Xem kế hoạch
            </Link>
            <Link
              to="/tasks"
              className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors"
            >
              + Thêm nhiệm vụ
            </Link>
          </div>
        </div>

        {isLoading ? (
          <div className="animate-pulse space-y-6">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-28 bg-slate-200 rounded-xl"></div>
              ))}
            </div>
            <div className="h-64 bg-slate-200 rounded-xl"></div>
          </div>
        ) : (
          <>
            {/* 4 Stat Cards */}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 mb-8">
              {/* Môn học */}
              <div className="bg-white overflow-hidden rounded-xl shadow-sm border border-slate-200">
                <div className="p-5">
                  <div className="flex items-center">
                    <div className="flex-shrink-0 bg-blue-50 rounded-lg p-3">
                      <svg className="h-6 w-6 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                      </svg>
                    </div>
                    <div className="ml-5 w-0 flex-1">
                      <dl>
                        <dt className="text-sm font-medium text-slate-500 truncate">Tổng môn học</dt>
                        <dd className="flex items-baseline">
                          <div className="text-2xl font-bold text-slate-900">{subjects.length}</div>
                        </dd>
                      </dl>
                    </div>
                  </div>
                </div>
                <div className="bg-slate-50 px-5 py-3 border-t border-slate-100">
                  <div className="text-sm">
                    <Link to="/subjects" className="font-medium text-blue-600 hover:text-blue-800 transition-colors">
                      Xem danh sách →
                    </Link>
                  </div>
                </div>
              </div>

              {/* Nhiệm vụ */}
              <div className="bg-white overflow-hidden rounded-xl shadow-sm border border-slate-200">
                <div className="p-5">
                  <div className="flex items-center">
                    <div className="flex-shrink-0 bg-emerald-50 rounded-lg p-3">
                      <svg className="h-6 w-6 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                      </svg>
                    </div>
                    <div className="ml-5 w-0 flex-1">
                      <dl>
                        <dt className="text-sm font-medium text-slate-500 truncate">Tổng nhiệm vụ</dt>
                        <dd className="flex items-baseline">
                          <div className="text-2xl font-bold text-slate-900">{tasks.length}</div>
                        </dd>
                      </dl>
                    </div>
                  </div>
                </div>
                <div className="bg-slate-50 px-5 py-3 border-t border-slate-100">
                  <div className="text-sm">
                    <Link to="/tasks" className="font-medium text-emerald-600 hover:text-emerald-800 transition-colors">
                      Quản lý nhiệm vụ →
                    </Link>
                  </div>
                </div>
              </div>

              {/* Tiến độ hoàn thành */}
              <div className="bg-white overflow-hidden rounded-xl shadow-sm border border-slate-200">
                <div className="p-5">
                  <div className="flex items-center">
                    <div className="flex-shrink-0 bg-blue-50 rounded-lg p-3">
                      <svg className="h-6 w-6 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                      </svg>
                    </div>
                    <div className="ml-5 w-0 flex-1">
                      <dl>
                        <dt className="text-sm font-medium text-slate-500 truncate">Tiến độ chung</dt>
                        <dd className="flex items-baseline">
                          <div className="text-2xl font-bold text-slate-900">{stats.completionPercentage}%</div>
                        </dd>
                      </dl>
                    </div>
                  </div>
                </div>
                <div className="bg-slate-50 px-5 py-3 border-t border-slate-100">
                  <div className="w-full bg-slate-200 rounded-full h-1.5 mt-2">
                    <div className="bg-blue-600 h-1.5 rounded-full" style={{ width: `${stats.completionPercentage}%` }}></div>
                  </div>
                </div>
              </div>

              {/* Quá hạn */}
              <div className="bg-white overflow-hidden rounded-xl shadow-sm border border-slate-200">
                <div className="p-5">
                  <div className="flex items-center">
                    <div className={`flex-shrink-0 rounded-lg p-3 ${overdueCount > 0 ? 'bg-red-50 text-red-500' : 'bg-amber-50 text-amber-500'}`}>
                      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    </div>
                    <div className="ml-5 w-0 flex-1">
                      <dl>
                        <dt className="text-sm font-medium text-slate-500 truncate">Quá hạn</dt>
                        <dd className="flex items-baseline">
                          <div className={`text-2xl font-bold ${overdueCount > 0 ? 'text-red-600' : 'text-slate-900'}`}>{overdueCount}</div>
                        </dd>
                      </dl>
                    </div>
                  </div>
                </div>
                <div className="bg-slate-50 px-5 py-3 border-t border-slate-100">
                  <div className={`text-sm ${overdueCount > 0 ? 'text-red-600 font-semibold' : 'text-slate-500'}`}>
                    {overdueCount === 0 ? 'Tuyệt vời! Không có task quá hạn.' : `${overdueCount} nhiệm vụ cần xử lý ngay!`}
                  </div>
                </div>
              </div>
            </div>

            {/* Visual Task Status Breakdown Card */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 mb-8">
              <h3 className="text-base font-bold text-slate-900 mb-2">Phân bố trạng thái nhiệm vụ</h3>
              
              {/* Multi-segment stacked bar */}
              <div className="w-full bg-slate-100 h-3 rounded-full flex overflow-hidden mb-4">
                <div style={{ width: `${breakdown.completedPct}%` }} className="bg-emerald-500 transition-all duration-300" title={`Đã xong: ${breakdown.completed}`}></div>
                <div style={{ width: `${breakdown.inProgressPct}%` }} className="bg-blue-500 transition-all duration-300" title={`Đang làm: ${breakdown.inProgress}`}></div>
                <div style={{ width: `${breakdown.todoPct}%` }} className="bg-slate-300 transition-all duration-300" title={`Cần làm: ${breakdown.todo}`}></div>
              </div>

              {/* Legend & stats */}
              <div className="grid grid-cols-3 gap-4 text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-emerald-500"></span>
                  <span className="text-slate-600">
                    Đã xong: <strong>{breakdown.completed}</strong> ({breakdown.completedPct}%)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-blue-500"></span>
                  <span className="text-slate-600">
                    Đang làm: <strong>{breakdown.inProgress}</strong> ({breakdown.inProgressPct}%)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-slate-300"></span>
                  <span className="text-slate-600">
                    Cần làm: <strong>{breakdown.todo}</strong> ({breakdown.todoPct}%)
                  </span>
                </div>
              </div>
            </div>

            {/* 2-Column Section: Active Plans & Upcoming Tasks */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
              {/* Left: Active Study Plans */}
              <div className="bg-white shadow-sm rounded-xl border border-slate-200 overflow-hidden flex flex-col justify-between">
                <div>
                  <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
                    <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <span>📅</span> Kế hoạch đang thực hiện
                    </h3>
                    <Link to="/plans" className="text-xs font-semibold text-blue-600 hover:text-blue-800">
                      Tất cả ({plans.length}) →
                    </Link>
                  </div>

                  <div className="p-6">
                    {activePlans.length === 0 ? (
                      <div className="py-8 text-center text-slate-400 text-sm">
                        Chưa có kế hoạch nào đang kích hoạt.{' '}
                        <Link to="/plans" className="text-blue-600 hover:underline">
                          Tạo ngay
                        </Link>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {activePlans.slice(0, 3).map((plan) => (
                          <div
                            key={plan.id}
                            className="p-4 rounded-xl border border-slate-100 bg-slate-50/60 hover:bg-slate-100/60 transition-colors"
                          >
                            <div className="flex justify-between items-start mb-1">
                              <h4 className="text-sm font-semibold text-slate-900">{plan.title}</h4>
                              <span className="text-[11px] text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full font-medium border border-blue-100">
                                {dayjs(plan.endDate).diff(dayjs(), 'day')} ngày còn lại
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mb-2">
                              {dayjs(plan.startDate).format('DD/MM')} — {dayjs(plan.endDate).format('DD/MM/YYYY')}
                            </p>
                            {plan.subjects && plan.subjects.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {plan.subjects.map((s) => (
                                  <span
                                    key={s.id}
                                    className="text-[10px] px-2 py-0.5 rounded bg-white text-slate-700 border border-slate-200"
                                  >
                                    {s.name}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-6 py-3 bg-slate-50 border-t border-slate-100 text-right">
                  <Link to="/plans" className="text-xs font-medium text-slate-600 hover:text-slate-900">
                    + Quản lý kế hoạch học tập
                  </Link>
                </div>
              </div>

              {/* Right: Upcoming Tasks */}
              <div className="bg-white shadow-sm rounded-xl border border-slate-200 overflow-hidden flex flex-col justify-between">
                <div>
                  <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
                    <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <span>⏰</span> Nhiệm vụ sắp tới
                    </h3>
                    <Link to="/tasks" className="text-xs font-semibold text-blue-600 hover:text-blue-800">
                      Xem tất cả →
                    </Link>
                  </div>

                  <ul className="divide-y divide-slate-100">
                    {stats.upcomingDeadlines && stats.upcomingDeadlines.length > 0 ? (
                      stats.upcomingDeadlines.map((task) => (
                        <li key={task.id} className="px-6 py-3.5 hover:bg-slate-50 transition-colors">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className="w-2 h-2 rounded-full bg-amber-400 flex-shrink-0"></div>
                              <div>
                                <p className="text-sm font-medium text-slate-900">{task.title}</p>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  {dayjs(task.dueDate).format('DD/MM/YYYY HH:mm')} ({getRelativeTime(task.dueDate)})
                                </p>
                              </div>
                            </div>
                            <div className="flex-shrink-0">
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100">
                                {task.subjectName || subjects.find((s) => s.id === task.subjectId)?.name || 'Chung'}
                              </span>
                            </div>
                          </div>
                        </li>
                      ))
                    ) : (
                      <li className="px-6 py-12 text-center text-slate-400 text-sm">
                        Tuyệt vời! Không có nhiệm vụ nào đang chờ xử lý.
                      </li>
                    )}
                  </ul>
                </div>

                <div className="px-6 py-3 bg-slate-50 border-t border-slate-100 text-right">
                  <Link to="/tasks" className="text-xs font-medium text-slate-600 hover:text-slate-900">
                    + Thêm nhiệm vụ mới
                  </Link>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </AppLayout>
  );
};

