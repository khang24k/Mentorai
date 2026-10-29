import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { useSubjectStore } from '../stores/subjectStore';
import { Button } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { Select } from '../components/common/Select';
import { Modal } from '../components/common/Modal';
import { Badge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
import { CreateSubjectInput, Subject } from '../types';
import { toast } from 'react-hot-toast';

export const SubjectsPage: React.FC = () => {
  const { subjects, isLoading, fetchSubjects, createSubject, updateSubject, deleteSubject } = useSubjectStore();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  
  const [formData, setFormData] = useState<CreateSubjectInput>({
    name: '',
    description: '',
    creditHours: 3,
    targetGrade: 'A',
    colorCode: '#3B82F6',
  });

  useEffect(() => {
    fetchSubjects();
  }, [fetchSubjects]);

  const resetForm = () => {
    setFormData({
      name: '',
      description: '',
      creditHours: 3,
      targetGrade: 'A',
      colorCode: '#3B82F6',
    });
    setEditingId(null);
  };

  const handleOpenModal = (subject?: Subject) => {
    if (subject) {
      setFormData({
        name: subject.name,
        description: subject.description || '',
        creditHours: subject.creditHours,
        targetGrade: subject.targetGrade,
        colorCode: subject.colorCode,
      });
      setEditingId(subject.id);
    } else {
      resetForm();
    }
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    resetForm();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name) {
      toast.error('Vui lòng nhập tên môn học');
      return;
    }

    try {
      if (editingId) {
        await updateSubject(editingId, formData);
        toast.success('Cập nhật môn học thành công');
      } else {
        await createSubject(formData);
        toast.success('Thêm môn học thành công');
      }
      handleCloseModal();
    } catch (error) {
      console.error('Operation failed:', error);
      // Error handled in store
    }
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('Bạn có chắc chắn muốn xóa môn học này? Các nhiệm vụ liên quan có thể bị ảnh hưởng.')) {
      try {
        await deleteSubject(id);
        toast.success('Đã xóa môn học');
      } catch (error) {
        console.error('Operation failed:', error);
        // Error handled in store
      }
    }
  };

  const gradeOptions = [
    { value: 'A', label: 'A (Xuất sắc)' },
    { value: 'B+', label: 'B+ (Giỏi)' },
    { value: 'B', label: 'B (Khá)' },
    { value: 'C+', label: 'C+ (Trung bình khá)' },
    { value: 'C', label: 'C (Trung bình)' },
    { value: 'D', label: 'D (Yếu)' },
  ];

  const presetColors = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4'];

  const filteredSubjects = subjects.filter(
    (s) =>
      s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (s.description && s.description.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <AppLayout>
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Môn học</h1>
            <p className="text-sm text-slate-500 mt-1">Quản lý các môn học trong học kỳ của bạn</p>
          </div>
          <Button onClick={() => handleOpenModal()} className="flex items-center">
            <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Thêm môn học
          </Button>
        </div>

        {/* Search bar */}
        {subjects.length > 0 && (
          <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 mb-6">
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <input
                type="text"
                placeholder="Tìm kiếm môn học theo tên hoặc mô tả..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>
        )}

        {subjects.length === 0 ? (
          <EmptyState
            title="Chưa có môn học nào"
            description="Bắt đầu bằng cách thêm môn học đầu tiên của bạn vào hệ thống."
            action={<Button onClick={() => handleOpenModal()}>Thêm môn học ngay</Button>}
            icon={
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
            }
          />
        ) : filteredSubjects.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl border border-slate-200">
            <p className="text-slate-500">Không tìm thấy môn học nào khớp với từ khóa "{searchTerm}".</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {filteredSubjects.map((subject) => (
              <div 
                key={subject.id} 
                className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden hover:shadow-md transition-shadow duration-200 flex flex-col justify-between"
              >
                <div>
                  <div className="h-2 w-full" style={{ backgroundColor: subject.colorCode }}></div>
                  <div className="p-5">
                    <div className="flex justify-between items-start mb-3">
                      <Link
                        to={`/subjects/${subject.id}`}
                        className="text-lg font-semibold text-slate-900 hover:text-blue-600 transition-colors line-clamp-1"
                        title={subject.name}
                      >
                        {subject.name}
                      </Link>
                      <div className="flex space-x-1 flex-shrink-0">
                        <button 
                          onClick={() => handleOpenModal(subject)}
                          className="text-slate-400 hover:text-blue-600 transition-colors p-1"
                          title="Chỉnh sửa"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                          </svg>
                        </button>
                        <button 
                          onClick={() => handleDelete(subject.id)}
                          className="text-slate-400 hover:text-red-500 transition-colors p-1"
                          title="Xóa"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </div>
                    
                    <p className="text-sm text-slate-500 h-10 line-clamp-2 mb-4">
                      {subject.description || 'Không có mô tả'}
                    </p>
                    
                    <div className="flex flex-wrap gap-2 mb-4">
                      <Badge variant="slate">{subject.creditHours} tín chỉ</Badge>
                      <Badge variant="blue">Mục tiêu: {subject.targetGrade}</Badge>
                    </div>
                  </div>
                </div>

                <div className="px-5 pb-4 pt-3 border-t border-slate-100 flex justify-between items-center text-sm">
                  <span className="text-slate-500">
                    Nhiệm vụ: <strong className="text-slate-900">{subject.taskCount || 0}</strong>
                  </span>
                  <Link
                    to={`/subjects/${subject.id}`}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-800 transition-colors flex items-center gap-1"
                  >
                    Chi tiết & GPA →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}

        <Modal
          isOpen={isModalOpen}
          onClose={handleCloseModal}
          title={editingId ? 'Cập nhật môn học' : 'Thêm môn học mới'}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Tên môn học *"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="Vd: Nhập môn Trí tuệ nhân tạo"
              required
            />
            
            <div className="mb-4">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Mô tả
              </label>
              <textarea
                className="w-full px-3 py-2 border border-slate-200 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-white text-slate-900"
                rows={3}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Mô tả ngắn gọn về môn học"
              ></textarea>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Số tín chỉ"
                type="number"
                min="1"
                max="10"
                value={formData.creditHours}
                onChange={(e) => setFormData({ ...formData, creditHours: parseInt(e.target.value) || 0 })}
              />
              <Select
                label="Mục tiêu điểm"
                options={gradeOptions}
                value={formData.targetGrade}
                onChange={(e) => setFormData({ ...formData, targetGrade: e.target.value as any })}
              />
            </div>

            <div className="mb-6">
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Màu sắc nhận diện
              </label>
              <div className="flex flex-wrap gap-3">
                {presetColors.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className={`w-8 h-8 rounded-full border-2 focus:outline-none transition-transform ${
                      formData.colorCode === color 
                        ? 'border-slate-400 scale-110 shadow-sm' 
                        : 'border-transparent hover:scale-105'
                    }`}
                    style={{ backgroundColor: color }}
                    onClick={() => setFormData({ ...formData, colorCode: color })}
                  />
                ))}
              </div>
            </div>

            <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100">
              <Button type="button" variant="outline" onClick={handleCloseModal}>
                Hủy
              </Button>
              <Button type="submit" isLoading={isLoading}>
                {editingId ? 'Lưu thay đổi' : 'Tạo môn học'}
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </AppLayout>
  );
};
