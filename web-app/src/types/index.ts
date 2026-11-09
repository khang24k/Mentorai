export interface User {
  id: string | number;
  username: string;
  email: string;
  fullName: string;
  avatarUrl?: string | null;
  university?: string | null;
  major?: string | null;
  targetGpa?: number | null;
  createdAt: string;
  updatedAt?: string;
}

export interface UpdateProfileInput {
  fullName?: string;
  university?: string;
  major?: string;
  targetGpa?: number;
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
