export interface User {
  id: number;
  username: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput {
  email: string;
  password: string;
  fullName: string;
  username: string;
}

export interface Subject {
  id: string;
  name: string;
  description?: string;
  creditHours: number;
  targetGrade: 'A' | 'B+' | 'B' | 'C+' | 'C' | 'D';
  colorCode: string;
  taskCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  subjectId: string;
  subjectName?: string;
  planId?: string;
  dueDate: string;
  priority: 'Low' | 'Medium' | 'High';
  status: 'Todo' | 'In Progress' | 'Completed';
  createdAt?: string;
  updatedAt?: string;
}

export interface DashboardStats {
  totalSubjects: number;
  totalTasks: number;
  completedTasks: number;
  completionPercentage: number;
  upcomingDeadlines: Task[];
}

export type CreateSubjectInput = Omit<Subject, 'id' | 'taskCount' | 'createdAt' | 'updatedAt'>;
export type UpdateSubjectInput = Partial<CreateSubjectInput>;
export type CreateTaskInput = Omit<Task, 'id' | 'subjectName' | 'createdAt' | 'updatedAt'>;
export type UpdateTaskInput = Partial<CreateTaskInput>;

export interface StudyPlan {
  id: string;
  title: string;
  description?: string;
  startDate: string;
  endDate: string;
  status: 'active' | 'completed' | 'cancelled';
  subjects?: Subject[];
  tasks?: Task[];
  taskCount?: number;
  subjectCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateStudyPlanInput {
  title: string;
  description?: string;
  startDate: string;
  endDate: string;
  status?: 'active' | 'completed' | 'cancelled';
  subjectIds?: string[];
}

export type UpdateStudyPlanInput = Partial<CreateStudyPlanInput>;

// === AI Chat Types ===
export interface ChatMessage {
  sender: 'user' | 'ai';
  content: string;
  tokensUsed?: number;
  modelVersion?: string;
  createdAt?: string;
}

export interface ChatConversation {
  _id: string;
  userId: number;
  sessionTitle: string;
  contextType: 'general' | 'subject' | 'task';
  contextId?: number;
  totalTokensUsed: number;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
  lastMessage?: string;
}

export interface ChatConversationDetail extends ChatConversation {
  messages: ChatMessage[];
}

// === Grade & GPA Types ===
export interface GradeItem {
  id?: string;
  component_name: string;
  weight: number;
  score: number | null | '';
}

export interface GpaPrediction {
  [targetGrade: string]: number | string;
}

export interface SubjectGradesData {
  subjectId: string;
  subjectName: string;
  creditHours: number;
  targetGrade?: string;
  grades: {
    id: string;
    subject_id: string;
    component_name: string;
    weight: string | number;
    score: string | number | null;
  }[];
  statistics: {
    totalEnteredWeight: number;
    remainingWeight: number;
    currentWeightedSum: number;
    currentScore10: number | null;
    currentConversion: {
      letter: string;
      gpa4: number;
      text: string;
    } | null;
    predictions: GpaPrediction;
  };
}

export interface SemesterGpaSummary {
  totalSubjects: number;
  completedSubjectsCount: number;
  totalCredits: number;
  cumulativeGpa4: number;
  cumulativeScore10: number;
  cumulativeConversion: {
    letter: string;
    gpa4: number;
    text: string;
  };
  subjects: {
    id: string;
    name: string;
    creditHours: number;
    colorCode: string;
    targetGrade?: string;
    finalScore10: number | null;
    letterGrade: string | null;
    gpa4: number | null;
    isFullyGraded: boolean;
  }[];
}

// === Pomodoro Focus Session Types ===
export interface StudySession {
  id: string;
  userId: string;
  subjectId?: string | null;
  taskId?: string | null;
  startTime: string;
  endTime?: string | null;
  durationMinutes: number;
  notes?: string;
  subject?: {
    id: string;
    name: string;
    color_code?: string;
  };
  task?: {
    id: string;
    title: string;
  };
}

export interface StudySessionHistoryResponse {
  sessions: StudySession[];
  stats: {
    todayMinutes: number;
    weekMinutes: number;
    totalMinutes: number;
    totalSessions: number;
  };
}

// === In-App Notification Types ===
export interface AppNotification {
  id: string;
  user_id: string;
  title: string;
  content: string;
  type: 'deadline_24h' | 'deadline_3h' | 'overdue' | 'system';
  is_read: boolean;
  created_at: string;
}

export interface NotificationsResponse {
  notifications: AppNotification[];
  unreadCount: number;
}

