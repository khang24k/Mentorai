import { Request } from 'express';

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

export interface AuthRequest extends Request {
  user?: {
    userId: bigint;
    email?: string;
    role?: 'USER' | 'ADMIN';
  };
}

export interface AcademicScheduleOccurrence {
  scheduleId: string;
  courseId: string;
  semesterId: string;
  semesterName: string;
  subjectCode: string | null;
  classCode: string | null;
  courseName: string;
  sessionType: string;
  date: string;
  dayOfWeek: number;
  dayLabel: string;
  startTime: string;
  endTime: string;
  startDateTime: string;
  endDateTime: string;
  startPeriod: number | null;
  endPeriod: number | null;
  room: string | null;
  instructor: string | null;
  colorCode: string | null;
  isConditional: boolean;
}

export interface AcademicScheduleResponse {
  userId: string;
  timezone: string;
  range: {
    startDate: string;
    endDate: string;
    daysCount: number;
  };
  totalOccurrences: number;
  occurrences: AcademicScheduleOccurrence[];
  weeklySlots?: any[];
}

export interface AcademicPerformanceSummary {
  userId: string;
  curriculum: {
    id: string;
    name: string;
    university: string | null;
    major: string | null;
    cohort: string | null;
    totalRequiredCredits: number;
  } | null;
  overall: {
    cpa4: number | null;
    cpa10: number | null;
    accumulatedCredits: number;
    totalRequiredCredits: number;
    remainingCredits: number;
    completionPercentage: number;
    inProgressCredits: number;
    academicStanding: string | null;
  };
  semesterGpaTrends: any[];
  gradeDistribution: any;
  activeCourses: any[];
  plannedCourses: any[];
  coursesNeedingAttention: {
    failedNotPassed: any[];
    atRiskInProgress: any[];
  };
  highlights: {
    strongestSubjects: any[];
    weakestPassedSubjects: any[];
  };
}

export interface AcademicMaterialContent {
  materialId: string;
  userId: string;
  courseId: string;
  course: {
    id: string;
    name: string;
    subjectCode: string | null;
    semesterId: string;
  };
  title: string;
  materialType: string;
  category: string | null;
  storageProvider: string;
  filePath: string | null;
  absoluteFilePath: string | null;
  externalUrl: string | null;
  originalFilename: string | null;
  mimeType: string | null;
  fileSize: number | null;
  extractionStatus: string;
  hasExtractedText: boolean;
  extractedTextLength: number;
  extractedText: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskItemDto {
  id: string;
  userId: string;
  courseId: string | null;
  courseName: string | null;
  title: string;
  description: string | null;
  status: 'TODO' | 'IN_PROGRESS' | 'DONE';
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  dueDate: string | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  estimatedMinutes: number | null;
  completedAt: string | null;
  source: 'MANUAL' | 'AI_BREAKDOWN' | 'AI_SCHEDULE';
  sortOrder: number;
}

export interface TaskWorkloadResponse {
  userId: string;
  generatedAt: string;
  horizonDays: number;
  summary: {
    pendingTasksCount: number;
    overdueCount: number;
    upcomingDeadlinesCount: number;
    totalEstimatedMinutesRemaining: number;
  };
  pendingTasks: TaskItemDto[];
  overdueTasks: TaskItemDto[];
  upcomingDeadlines: TaskItemDto[];
  scheduledSelfStudy: TaskItemDto[];
}

export interface BulkTaskItemInput {
  courseId?: string | null;
  courseName?: string | null;
  title: string;
  description?: string | null;
  status?: 'TODO' | 'IN_PROGRESS' | 'DONE';
  priority?: 'LOW' | 'MEDIUM' | 'HIGH';
  dueDate?: string | null;
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
  estimatedMinutes?: number | null;
  source?: 'MANUAL' | 'AI_BREAKDOWN' | 'AI_SCHEDULE';
  sortOrder?: number;
}

export interface CitationSource {
  materialId: string;
  courseId: string;
  title: string;
  chunkIndex: number;
  score: number;
  excerpt: string;
}

export interface OpenRouterToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
  extra_content?: Record<string, any>;
}

export interface OpenRouterMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_call_id?: string;
  name?: string;
  tool_calls?: OpenRouterToolCall[];
  extra_content?: Record<string, any>;
}

export interface OpenRouterToolDefinition {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, any>;
  };
}

export interface AcademicKnowledgeSnapshot {
  userId: string;
  generatedAt: string;
  overall: {
    cpa4: number | null;
    cpa10: number | null;
    accumulatedCredits: number;
    totalRequiredCredits: number;
    academicStanding: string | null;
  };
  curriculum: {
    id: string;
    name: string;
    university: string | null;
    major: string | null;
    cohort: string | null;
    totalRequiredCredits: number;
    semesters: Array<{
      id: string;
      semesterOrder: number;
      name: string;
      groups: Array<{
        id: string;
        name: string;
        groupType: string;
        requiredCredits: number;
        courses: Array<{
          id: string;
          subjectCode: string;
          courseCode: string | null;
          name: string;
          credits: number;
          theoryPeriods: number;
          practicePeriods: number;
          isConditional: boolean;
          isPassed: boolean;
          prerequisites: Array<{
            type: string;
            requiredSubjectCode: string;
            requiredCourseName: string;
          }>;
        }>;
      }>;
    }>;
  } | null;
  semesters: Array<{
    id: string;
    name: string;
    academicYear: string | null;
    termOrder: number;
    startDate: string | null;
    endDate: string | null;
    status: string;
    targetGpa4: number | null;
    semesterGpa4: number | null;
    semesterGpa10: number | null;
    earnedCredits: number | null;
    courses: Array<{
      id: string;
      semesterId: string;
      semesterName: string;
      subjectCode: string | null;
      classCode: string | null;
      name: string;
      credits: number;
      isConditional: boolean;
      status: string;
      instructorName: string | null;
      roomDefault: string | null;
      finalScore10: number | null;
      finalScore4: number | null;
      letterGrade: string | null;
      isPass: boolean | null;
      targetLetterGrade: string | null;
      currentProvisionalAverage10: number | null;
      gradeComponents: Array<{
        name: string;
        weightPercent: number;
        score: number | null;
        isFinalExam: boolean;
      }>;
      schedules: Array<{
        dayOfWeek: number;
        dayLabel: string;
        startTime: string;
        endTime: string;
        room: string | null;
        sessionType: string;
      }>;
    }>;
  }>;
}
