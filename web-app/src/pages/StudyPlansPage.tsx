import React, { useState, useEffect } from 'react';
import { AppLayout } from '../components/layout/AppLayout';
import { usePlanStore } from '../stores/planStore';
import { useSubjectStore } from '../stores/subjectStore';
import { Button } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { Select } from '../components/common/Select';
import { Modal } from '../components/common/Modal';
import { Badge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
import { StudyPlan, CreateStudyPlanInput } from '../types';
import { toast } from 'react-hot-toast';
import dayjs from 'dayjs';

export const StudyPlansPage: React.FC = () => {
  const { plans, isLoading, fetchPlans, createPlan, updatePlan, deletePlan } = usePlanStore();
  const { subjects, fetchSubjects } = useSubjectStore();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>('all');

  const [formData, setFormData] = useState<CreateStudyPlanInput>({
    title: '',
    description: '',
    startDate: dayjs().format('YYYY-MM-DD'),
    endDate: dayjs().add(1, 'month').format('YYYY-MM-DD'),
    status: 'active',
    subjectIds: [],
  });

  useEffect(() => {
    fetchPlans();
    fetchSubjects();
  }, [fetchPlans, fetchSubjects]);

  const resetForm = () => {
    setFormData({
      title: '',
      description: '',
      startDate: dayjs().format('YYYY-MM-DD'),
      endDate: dayjs().add(1, 'month').format('YYYY-MM-DD'),
      status: 'active',
      subjectIds: [],
    });
    setEditingId(null);
  };

  const handleOpenModal = (plan?: StudyPlan) => {
    if (plan) {
      setFormData({
        title: plan.title,
        description: plan.description || '',
        startDate: dayjs(plan.startDate).format('YYYY-MM-DD'),
        endDate: dayjs(plan.endDate).format('YYYY-MM-DD'),
        status: plan.status,
        subjectIds: plan.subjects?.map((s) => s.id) || [],
      });
      setEditingId(plan.id);
    } else {
      resetForm();
    }
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    resetForm();
  };

  const handleToggleSubject = (subjectId: string) => {
    setFormData((prev) => {
      const current = prev.subjectIds || [];
      if (current.includes(subjectId)) {
        return { ...prev, subjectIds: current.filter((id) => id !== subjectId) };
      } else {
        return { ...prev, subjectIds: [...current, subjectId] };
      }
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      toast.error('Vui lòng nhập tiêu đề kế hoạch');
      return;
    }
    if (dayjs(formData.endDate).isBefore(dayjs(formData.startDate))) {
      toast.error('Ngày kết thúc không thể trước ngày bắt đầu');
      return;
    }

    try {
      if (editingId) {
        await updatePlan(editingId, formData);
        toast.success('Cập nhật kế hoạch thành công');
      } else {
        await createPlan(formData);
        toast.success('Tạo kế hoạch học tập thành công');
      }
      handleCloseModal();
    } catch (error) {
      console.error('Plan operation failed:', error);
    }
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('Bạn có chắc chắn muốn xóa kế hoạch học tập này?')) {
      try {
        await deletePlan(id);
        toast.success('Đã xóa kế hoạch');
      } catch (error) {
        console.error('Delete plan failed:', error);
      }
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return <Badge variant="blue">Đang thực hiện</Badge>;
      case 'completed':
        return <Badge variant="emerald">Đã hoàn thành</Badge>;
      case 'cancelled':
        return <Badge variant="red">Đã hủy</Badge>;
      default:
        return <Badge variant="slate">{status}</Badge>;
    }
  };

  const filteredPlans = plans.filter((plan) => {
    if (filterStatus === 'all') return true;
    return plan.status === filterStatus;
  });

  return (
    <AppLayout>
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Kế hoạch học tập</h1>
            <p className="text-sm text-slate-500 mt-1">
              Đặt mục tiêu và quản lý lộ trình học tập theo kỳ, tuần hoặc dự án
            </p>
          </div>
          <Button onClick={() => handleOpenModal()} className="flex items-center whitespace-nowrap">
            <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Tạo kế hoạch mới
          </Button>
        </div>

        {/* Filter tabs */}
        <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 mb-6 flex flex-wrap gap-2">
          {[
            { key: 'all', label: 'Tất cả' },
            { key: 'active', label: 'Đang thực hiện' },
            { key: 'completed', label: 'Đã hoàn thành' },
            { key: 'cancelled', label: 'Đã hủy' },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setFilterStatus(tab.key)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                filterStatus === tab.key
                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                  : 'bg-slate-50 text-slate-600 border border-transparent hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {plans.length === 0 ? (
          <EmptyState
            title="Chưa có kế hoạch học tập nào"
            description="Tạo kế hoạch đầu tiên để phân bổ các môn học và quản lý deadline hiệu quả hơn."
            action={<Button onClick={() => handleOpenModal()}>Tạo kế hoạch ngay</Button>}
            icon={
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
            }
          />
        ) : filteredPlans.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl border border-slate-200">
            <p className="text-slate-500">Không tìm thấy kế hoạch nào phù hợp với bộ lọc.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredPlans.map((plan) => {
              const start = dayjs(plan.startDate).format('DD/MM/YYYY');
              const end = dayjs(plan.endDate).format('DD/MM/YYYY');
              const totalDays = dayjs(plan.endDate).diff(dayjs(plan.startDate), 'day');

              return (
                <div
                  key={plan.id}
                  className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden hover:shadow-md transition-shadow duration-200 p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <h3 className="text-lg font-semibold text-slate-900 line-clamp-1" title={plan.title}>
                          {plan.title}
                        </h3>
                        <p className="text-xs text-slate-500 mt-1">
                          📅 {start} — {end} ({totalDays} ngày)
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {getStatusBadge(plan.status)}
                        <button
                          onClick={() => handleOpenModal(plan)}
                          className="text-slate-400 hover:text-blue-600 transition-colors p-1"
                          title="Chỉnh sửa"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                          </svg>
                        </button>
                        <button
                          onClick={() => handleDelete(plan.id)}
                          className="text-slate-400 hover:text-red-500 transition-colors p-1"
                          title="Xóa"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </div>

                    <p className="text-sm text-slate-600 mb-4 line-clamp-2">
                      {plan.description || 'Không có mô tả chi tiết.'}
                    </p>

                    {/* Associated subjects */}
                    <div className="mb-4">
                      <p className="text-xs font-medium text-slate-500 mb-2">Môn học trong kế hoạch:</p>
                      {plan.subjects && plan.subjects.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {plan.subjects.map((sub) => (
                            <span
                              key={sub.id}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 text-slate-700"
                            >
                              <span
                                className="w-2 h-2 rounded-full"
                                style={{ backgroundColor: sub.colorCode || '#3B82F6' }}
                              ></span>
                              {sub.name}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 italic">Chưa liên kết môn học nào</span>
                      )}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex justify-between items-center text-sm text-slate-500">
                    <span>
                      Số môn: <strong className="text-slate-900">{plan.subjectCount || plan.subjects?.length || 0}</strong>
                    </span>
                    <span>
                      Số nhiệm vụ: <strong className="text-slate-900">{plan.taskCount || 0}</strong>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Modal Create/Edit Plan */}
        <Modal
          isOpen={isModalOpen}
          onClose={handleCloseModal}
          title={editingId ? 'Cập nhật kế hoạch học tập' : 'Tạo kế hoạch học tập mới'}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Tiêu đề kế hoạch *"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="Vd: Kế hoạch ôn thi giữa kỳ 1, Kế hoạch tuần 5"
              required
            />

            <div className="mb-4">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Mô tả kế hoạch</label>
              <textarea
                className="w-full px-3 py-2 border border-slate-200 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-white text-slate-900"
                rows={3}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Mục tiêu cụ thể, quy định thời gian..."
              ></textarea>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Ngày bắt đầu *"
                type="date"
                value={formData.startDate}
                onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                required
              />
              <Input
                label="Ngày kết thúc *"
                type="date"
                value={formData.endDate}
                onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                required
              />
            </div>

            <Select
              label="Trạng thái"
              options={[
                { value: 'active', label: 'Đang thực hiện' },
                { value: 'completed', label: 'Đã hoàn thành' },
                { value: 'cancelled', label: 'Đã hủy' },
              ]}
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
            />

            {/* Subject selector */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Liên kết môn học vào kế hoạch
              </label>
              {subjects.length === 0 ? (
                <p className="text-xs text-slate-400">Bạn chưa có môn học nào. Hãy tạo môn học trước.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto p-2 border border-slate-200 rounded-lg bg-slate-50/50">
                  {subjects.map((sub) => {
                    const isChecked = formData.subjectIds?.includes(sub.id);
                    return (
                      <label
                        key={sub.id}
                        className={`flex items-center gap-2 p-2 rounded-md cursor-pointer border transition-colors ${
                          isChecked ? 'bg-blue-50/80 border-blue-200' : 'bg-white border-slate-100 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleSubject(sub.id)}
                          className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4 border-slate-300"
                        />
                        <span
                          className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: sub.colorCode || '#3B82F6' }}
                        ></span>
                        <span className="text-xs font-medium text-slate-800 truncate">{sub.name}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100 mt-6">
              <Button type="button" variant="outline" onClick={handleCloseModal}>
                Hủy
              </Button>
              <Button type="submit" isLoading={isLoading}>
                {editingId ? 'Lưu thay đổi' : 'Tạo kế hoạch'}
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </AppLayout>
  );
};
