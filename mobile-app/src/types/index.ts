export type UserRole = 'USER' | 'ADMIN';

export interface User {
  id?: string;
  username?: string;
  email: string;
  fullName?: string;
  role?: UserRole;
  createdAt?: string;
  updatedAt?: string;
}

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH';
export type TaskSource = 'MANUAL' | 'AI_BREAKDOWN' | 'AI_SCHEDULE';
export type ReminderChannel = 'IN_APP' | 'EMAIL' | 'PUSH';

export interface TaskReminder {
  id: string;
  taskId?: string;
  remindAt: string;
  offsetMinutes?: number | null;
  channel: ReminderChannel;
  message?: string | null;
  isEnabled: boolean;
  isSent?: boolean;
  sentAt?: string | null;
}

export interface TaskItem {
  id: string;
  userId?: string;
  courseId?: string | null;
  courseName?: string | null;
  title: string;
  description?: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate?: string | null;
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
  estimatedMinutes?: number | null;
  completedAt?: string | null;
  source?: TaskSource;
  sortOrder?: number;
  reminders?: TaskReminder[];
  createdAt?: string;
  updatedAt?: string;
}

export type ScheduleSessionType = 'THEORY' | 'PRACTICE' | 'OTHER';

export interface AcademicSchedule {
  id: string;
  dayOfWeek: number;
  dayLabel?: string;
  startTime: string;
  endTime: string;
  startPeriod?: number | null;
  endPeriod?: number | null;
  startDate?: string | null;
  endDate?: string | null;
  weekInterval?: number;
  excludedDates?: string[];
  room?: string | null;
  instructor?: string | null;
  sessionType?: ScheduleSessionType | string;
}

export interface CourseScheduleInput {
  sessionType: ScheduleSessionType;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  startPeriod?: number | null;
  endPeriod?: number | null;
  room?: string | null;
  instructor?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  weekInterval?: number;
  excludedDates?: string[];
}

export interface ScheduleConflictWarning {
  dayOfWeek: number;
  dayLabel: string;
  timeRange: string;
  conflictingCourseId: string;
  conflictingCourseName: string;
  conflictingRoom: string | null;
  message: string;
}

export interface AcademicSemesterCourseSummary {
  id: string;
  curriculumCourseId?: string | null;
  subjectCode?: string | null;
  classCode?: string | null;
  name: string;
  credits: number;
  isConditional?: boolean;
  status: string;
  finalScore10?: number | null;
  finalScore4?: number | null;
  letterGrade?: string | null;
  isPass?: boolean | null;
}

export interface AcademicSemester {
  id: string;
  name: string;
  academicYear?: string | null;
  termOrder: number;
  startDate?: string | null;
  endDate?: string | null;
  status: 'PLANNED' | 'ONGOING' | 'COMPLETED';
  targetGpa4?: number | null;
  notes?: string | null;
  summary?: {
    totalCourses: number;
    accumulatedCredits?: number;
    displayCredits: number;
    semesterGpa4: number | null;
    semesterGpa10?: number | null;
  };
  courses?: AcademicSemesterCourseSummary[];
}

export interface AcademicCourse {
  id: string;
  semesterId: string;
  semester?: Pick<AcademicSemester, 'id' | 'name' | 'academicYear' | 'termOrder' | 'status'>;
  curriculumCourseId?: string | null;
  subjectCode?: string | null;
  classCode?: string | null;
  name: string;
  credits: number;
  theoryPeriods?: number;
  practicePeriods?: number;
  isConditional?: boolean;
  instructorName?: string | null;
  roomDefault?: string | null;
  colorCode?: string | null;
  status: string;
  finalScore10?: number | null;
  finalScore4?: number | null;
  letterGrade?: string | null;
  isPass?: boolean | null;
  targetLetterGrade?: string | null;
  schedules?: AcademicSchedule[];
}

export interface GradeComponent {
  id?: string;
  name: string;
  weightPercent: number;
  score: number | null;
  scores?: number[];
  isFinalExam: boolean;
  sortOrder: number;
  notes?: string | null;
}

export interface GradeScaleRule {
  minScore10: number;
  maxScore10: number;
  letterGrade: string;
  gpa4: number;
  isPass: boolean;
}

export interface CourseGradesData {
  components?: GradeComponent[];
  totalWeight?: number;
  currentProvisionalAverage10?: number | null;
  finalScore10?: number | null;
  finalScore4?: number | null;
  letterGrade?: string | null;
  isPass?: boolean | null;
  gradingScale?: GradeScaleRule[];
}

export type CurriculumGroupType = 'COMPULSORY' | 'ELECTIVE';
export type PrerequisiteType = 'PREVIOUS' | 'PREREQUISITE' | 'COREQUISITE';

export interface CurriculumTemplateSummary {
  id: string;
  code: string;
  name: string;
  university: string;
  major: string;
  cohort?: string | null;
  totalCredits: number;
  description?: string;
  tags?: string[];
  semesterCount?: number;
  courseCount?: number;
}

export interface CurriculumPrerequisiteItem {
  id?: string;
  type: PrerequisiteType;
  flag?: 'a' | 'b' | 'c';
  requiredCourseId?: string;
  requiredSubjectCode?: string;
  subjectCode?: string;
  requiredCourseName?: string;
}

export interface CurriculumCourseItem {
  id: string;
  subjectCode: string;
  courseCode?: string | null;
  name: string;
  credits: number;
  theoryPeriods: number;
  practicePeriods: number;
  isConditional: boolean;
  sortOrder?: number;
  prerequisiteExpression?: string;
  prerequisites?: CurriculumPrerequisiteItem[];
  isPassed?: boolean;
  currentStatus?: string;
  attemptsCount?: number;
}

export interface CurriculumGroupItem {
  id: string;
  name: string;
  groupType: CurriculumGroupType;
  requiredCredits: number;
  listedCredits?: number;
  earnedCredits?: number;
  effectiveEarnedCredits?: number;
  isCompleted?: boolean;
  courses: CurriculumCourseItem[];
}

export interface CurriculumSemesterItem {
  id: string;
  semesterOrder: number;
  name: string;
  requiredCredits?: number;
  earnedCredits?: number;
  groups: CurriculumGroupItem[];
}

export interface CurriculumData {
  id?: string;
  name: string;
  university?: string | null;
  major?: string | null;
  cohort?: string | null;
  totalRequiredCredits?: number;
  sourceTemplateCode?: string | null;
  semesters: CurriculumSemesterItem[];
}

export interface CurriculumProgressData {
  overview?: {
    totalEarnedCredits?: number | null;
    totalRequiredCredits?: number | null;
  };
}

export interface PrerequisiteViolation {
  courseSubjectCode: string;
  courseName: string;
  requiredCourseId: string;
  requiredSubjectCode: string;
  requiredCourseName: string;
  type: PrerequisiteType;
  typeLabel: string;
  reason: string;
}

export type MaterialType = 'FILE' | 'LINK' | 'NOTE';
export type ExtractionStatus = 'NONE' | 'SUCCESS' | 'FAILED' | 'UNSUPPORTED';

export interface CourseMaterialItem {
  id: string;
  courseId: string;
  title: string;
  materialType: MaterialType;
  category?: string | null;
  storageProvider?: string;
  originalFilename?: string | null;
  mimeType?: string | null;
  fileSize?: number | null;
  externalUrl?: string | null;
  downloadUrl?: string | null;
  extractionStatus: ExtractionStatus;
  hasExtractedText: boolean;
  extractedTextLength: number;
  previewText?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type CalendarEventType = 'CLASS_SCHEDULE' | 'TASK_DEADLINE' | 'SELF_STUDY';

export interface CalendarEventItem {
  id: string;
  type: CalendarEventType;
  title: string;
  date?: string;
  startDateTime: string;
  endDateTime?: string | null;
  allDay?: boolean;
  courseId?: string | null;
  courseName?: string | null;
  taskId?: string | null;
  status?: string | null;
  priority?: string | null;
  room?: string | null;
  instructor?: string | null;
  sessionType?: string | null;
}

export interface CalendarEventsData {
  warnings?: string[];
  events: CalendarEventItem[];
}

export interface AiCitationSource {
  materialId: string;
  courseId: string;
  title: string;
  chunkIndex: number;
  score: number;
  excerpt: string;
}

export interface AiConversation {
  id: string;
  courseId?: string | null;
  courseName?: string | null;
  title: string;
  lastMessageAt?: string;
  updatedAt?: string;
}

export interface AiMessage {
  id: string;
  conversationId?: string;
  role: 'USER' | 'ASSISTANT' | 'SYSTEM' | 'TOOL' | string;
  content: string;
  citations?: AiCitationSource[];
  toolCalls?: Array<{ name: string; arguments?: Record<string, unknown> }>;
  createdAt?: string;
}

export interface AiProposedTaskItem {
  courseId?: string | null;
  courseName?: string | null;
  title: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
  estimatedMinutes?: number | null;
  source?: TaskSource;
  sortOrder?: number;
}

export interface AiTaskBreakdownResponse {
  proposalId: string;
  modelUsed: string;
  goal: string;
  strategySummary: string;
  tasks: AiProposedTaskItem[];
}

export interface AiAcademicAdvisorResponse {
  modelUsed: string;
  snapshot: {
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
    coursesNeedingAttention: {
      failedNotPassed: Array<{
        courseId: string;
        name: string;
        credits: number;
        semesterName?: string;
      }>;
      atRiskInProgress: Array<{
        courseId: string;
        name: string;
        credits: number;
        currentProvisionalAverage10: number | null;
        reasons: string[];
      }>;
    };
    workloadSummary: {
      pendingTasksCount: number;
      overdueCount: number;
      upcomingDeadlinesCount: number;
      totalEstimatedMinutesRemaining: number;
    } | null;
  };
  advice: {
    overallAssessment: string;
    strengths: string[];
    risks: string[];
    prioritizedActions: Array<{
      title: string;
      urgency: 'HIGH' | 'MEDIUM' | 'LOW';
      detail: string;
    }>;
    studyRecommendations: string[];
  };
}

export interface AiMaterialSummaryResponse {
  materialId: string;
  title: string;
  cached: boolean;
  summary: {
    overview: string;
    keyTakeaways: string[];
    sections: Array<{
      heading: string;
      bullets: string[];
    }>;
    keyTerms: Array<{
      term: string;
      definition: string;
    }>;
    studyTips: string[];
  };
}

export interface AiMaterialQuizResponse {
  materialId: string;
  title: string;
  cached: boolean;
  quiz: {
    multipleChoice: Array<{
      question: string;
      options: string[];
      correctOptionIndex: number;
      explanation: string;
      difficulty: string;
    }>;
    flashcards: Array<{
      front: string;
      back: string;
    }>;
  };
}
