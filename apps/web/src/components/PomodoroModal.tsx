import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, RotateCcw, CheckCircle, Clock } from 'lucide-react';
import { Modal } from './common/Modal';
import { Button } from './common/Button';
import { sessionApi } from '../api/sessionApi';
import { useSubjectStore } from '../stores/subjectStore';
import { useTaskStore } from '../stores/taskStore';
import { toast } from 'react-hot-toast';

interface PomodoroModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTaskId?: string;
  defaultSubjectId?: string;
}

export const PomodoroModal: React.FC<PomodoroModalProps> = ({
  isOpen,
  onClose,
  defaultTaskId,
  defaultSubjectId,
}) => {
  const { subjects } = useSubjectStore();
  const { tasks } = useTaskStore();

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(defaultSubjectId || '');
  const [selectedTaskId, setSelectedTaskId] = useState<string>(defaultTaskId || '');
  const [mode, setMode] = useState<'focus' | 'short_break' | 'long_break'>('focus');
  const [duration, setDuration] = useState<number>(25 * 60); // 25 minutes
  const [timeLeft, setTimeLeft] = useState<number>(25 * 60);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [notes, setNotes] = useState<string>('');
  const [todayMinutes, setTodayMinutes] = useState<number>(0);

  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (defaultTaskId) setSelectedTaskId(defaultTaskId);
    if (defaultSubjectId) setSelectedSubjectId(defaultSubjectId);
  }, [defaultTaskId, defaultSubjectId]);

  // Load session history stats
  useEffect(() => {
    if (isOpen) {
      sessionApi.getSessionHistory().then((res) => {
        if (res.data?.stats) {
          setTodayMinutes(res.data.stats.todayMinutes);
        }
      }).catch(() => {});
    }
  }, [isOpen]);

  // Handle countdown
  useEffect(() => {
    if (isRunning) {
      timerRef.current = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            clearInterval(timerRef.current!);
            handleCompleteSession();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRunning]);

  const changeMode = (newMode: 'focus' | 'short_break' | 'long_break') => {
    if (isRunning) {
      if (!window.confirm('Phiên học đang chạy, bạn có muốn đổi chế độ không?')) return;
      setIsRunning(false);
    }
    setMode(newMode);
    let seconds = 25 * 60;
    if (newMode === 'short_break') seconds = 5 * 60;
    if (newMode === 'long_break') seconds = 15 * 60;
    setDuration(seconds);
    setTimeLeft(seconds);
  };

  const handleStart = async () => {
    if (!isRunning && mode === 'focus' && !sessionId) {
      try {
        const res = await sessionApi.startSession({
          subject_id: selectedSubjectId || null,
          task_id: selectedTaskId || null,
          notes,
        });
        if (res.data?.id) {
          setSessionId(String(res.data.id));
        }
      } catch (err) {
        console.error('Failed to log session start:', err);
      }
    }
    setIsRunning(true);
  };

  const handlePause = () => {
    setIsRunning(false);
  };

  const handleReset = () => {
    setIsRunning(false);
    setTimeLeft(duration);
  };

  const handleCompleteSession = async () => {
    setIsRunning(false);
    const elapsedMinutes = Math.max(1, Math.round((duration - timeLeft) / 60));
    if (sessionId) {
      try {
        await sessionApi.endSession(sessionId, {
          duration_minutes: elapsedMinutes,
          notes,
        });
        setTodayMinutes((prev) => prev + elapsedMinutes);
        toast.success(`🎉 Tuyệt vời! Bạn đã hoàn thành ${elapsedMinutes} phút tập trung!`);
      } catch (err) {
        console.error('Failed to end session:', err);
      }
      setSessionId(null);
    } else {
      toast.success('🎉 Đã kết thúc giờ nghỉ giải lao!');
    }
    setTimeLeft(duration);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const percent = Math.round(((duration - timeLeft) / duration) * 100);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="⏱️ Đồng hồ Pomodoro & Tập trung sâu">
      <div className="space-y-6 text-center">
        {/* Mode Selector */}
        <div className="flex justify-center gap-2 p-1 bg-slate-100 rounded-xl max-w-xs mx-auto">
          <button
            onClick={() => changeMode('focus')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              mode === 'focus'
                ? 'bg-white text-indigo-700 shadow-2xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tập trung (25p)
          </button>
          <button
            onClick={() => changeMode('short_break')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              mode === 'short_break'
                ? 'bg-white text-emerald-700 shadow-2xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Nghỉ ngắn (5p)
          </button>
          <button
            onClick={() => changeMode('long_break')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              mode === 'long_break'
                ? 'bg-white text-blue-700 shadow-2xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Nghỉ dài (15p)
          </button>
        </div>

        {/* Big Circular/Digital Countdown Display */}
        <div className="py-4">
          <div className="text-6xl font-mono font-extrabold tracking-tight text-slate-900 tabular-nums select-none">
            {formatTime(timeLeft)}
          </div>
          <p className="text-xs text-slate-400 mt-2">
            {isRunning ? '🔥 Đang trong trạng thái tập trung cao độ...' : 'Sẵn sàng bắt đầu phiên học mới'}
          </p>

          {/* Progress Bar */}
          <div className="w-48 h-1.5 bg-slate-100 rounded-full mx-auto mt-4 overflow-hidden">
            <div
              className={`h-full transition-all duration-1000 ${
                mode === 'focus' ? 'bg-indigo-600' : 'bg-emerald-500'
              }`}
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex justify-center items-center gap-3">
          {!isRunning ? (
            <Button size="lg" onClick={handleStart} className="px-8 shadow-md">
              <Play className="w-4 h-4 mr-2 fill-current" /> Bắt đầu
            </Button>
          ) : (
            <Button size="lg" variant="secondary" onClick={handlePause} className="px-8">
              <Pause className="w-4 h-4 mr-2" /> Tạm dừng
            </Button>
          )}

          <button
            onClick={handleReset}
            className="p-3 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition-colors"
            title="Đặt lại thời gian"
          >
            <RotateCcw className="w-5 h-5" />
          </button>

          {isRunning && (
            <button
              onClick={handleCompleteSession}
              className="p-3 text-emerald-600 hover:text-emerald-700 rounded-xl hover:bg-emerald-50 transition-colors"
              title="Hoàn thành sớm"
            >
              <CheckCircle className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Study Context Selector */}
        <div className="pt-4 border-t border-slate-100 text-left space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Môn học đang học</label>
              <select
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                disabled={isRunning}
                className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="">-- Tự do / Không chọn --</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Nhiệm vụ đang làm</label>
              <select
                value={selectedTaskId}
                onChange={(e) => setSelectedTaskId(e.target.value)}
                disabled={isRunning}
                className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="">-- Không gắn task --</option>
                {tasks
                  .filter((t) => !selectedSubjectId || t.subjectId === selectedSubjectId)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {/* Notes Input */}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Ghi chú mục tiêu phiên học</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="VD: Đọc hết chương 2, gỡ lỗi hàm search..."
              className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          {/* Today stats summary */}
          <div className="flex items-center justify-between text-xs text-slate-500 bg-slate-50 p-2.5 rounded-lg border border-slate-200/60">
            <span className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-indigo-500" /> Tổng giờ tập trung hôm nay:
            </span>
            <span className="font-bold text-indigo-700 font-mono">
              {todayMinutes} phút (~{(todayMinutes / 60).toFixed(1)}h)
            </span>
          </div>
        </div>
      </div>
    </Modal>
  );
};

export default PomodoroModal;
