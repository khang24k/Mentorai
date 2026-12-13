export type ViewMode = 'today' | 'dashboard' | 'timetable';

export const SYSTEM_META = {
  appName: '',
  fullName: 'Hệ thống quản lý học tập cá nhân',
  tagline: 'Chủ động việc học, bứt phá không áp lực.',
  version: '1.0.0',
} as const;

export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type UserRole = 'USER' | 'ADMIN';

export interface User {
  id: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  createdAt: string;
  updatedAt?: string;
}

export interface AdminOverviewStats {
  totalUsers: number;
  totalAdmins: number;
  totalRegularUsers: number;
  newUsersLast7Days: number;
  activeRefreshSessions: number;
}

export interface AdminUserListResponse {
  items: User[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AdminDeleteUserResponse {
  id: string;
  deletedAt: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput {
  email: string;
  password: string;
  fullName: string;
  username?: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export interface RefreshTokenResponse {
  accessToken: string;
  refreshToken: string;
}

export interface UpdateProfileInput {
  fullName: string;
}

export interface ChangePasswordInput {
  oldPassword: string;
  newPassword: string;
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

export type ScheduleSessionType = 'THEORY' | 'PRACTICE' | 'OTHER';

export interface AcademicSchedule {
  id: string;
  dayOfWeek: number;
  dayLabel: string;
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

export interface AcademicCourse {
  id: string;
  semesterId: string;
  semester: Pick<AcademicSemester, 'id' | 'name' | 'academicYear' | 'termOrder' | 'status'>;
  curriculumCourseId?: string | null;
  subjectCode?: string | null;
  classCode?: string | null;
  name: string;
  credits: number;
  theoryPeriods: number;
  practicePeriods: number;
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
  schedules: AcademicSchedule[];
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
  requiredSubjectCode: string;
  requiredCourseName?: string;
}

export interface CurriculumCourseBestResult {
  courseId: string;
  semesterId: string;
  semesterName: string;
  finalScore10: number;
  finalScore4: number | null;
  letterGrade: string | null;
  isPass: boolean | null;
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
  syllabusUrl?: string | null;
  syllabusSummary?: string | null;
  sortOrder: number;
  prerequisiteExpression: string;
  prerequisites: CurriculumPrerequisiteItem[];
  isPassed: boolean;
  currentStatus: string;
  attemptsCount: number;
  bestResult?: CurriculumCourseBestResult | null;
}

export interface CurriculumGroupItem {
  id: string;
  name: string;
  groupType: CurriculumGroupType;
  requiredCredits: number;
  listedCredits: number;
  earnedCredits: number;
  effectiveEarnedCredits: number;
  isCompleted: boolean;
  sortOrder: number;
  courses: CurriculumCourseItem[];
}

export interface CurriculumSemesterItem {
  id: string;
  semesterOrder: number;
  name: string;
  requiredCredits: number;
  earnedCredits: number;
  groups: CurriculumGroupItem[];
}

export interface CurriculumData {
  id: string;
  userId: string;
  name: string;
  university?: string | null;
  major?: string | null;
  cohort?: string | null;
  totalRequiredCredits: number;
  sourceTemplateCode?: string | null;
  semesters: CurriculumSemesterItem[];
  updatedAt: string;
}

export interface CurriculumDraftCourse {
  clientKey: string;
  subjectCode: string;
  courseCode?: string;
  name: string;
  credits: number;
  theoryPeriods: number;
  practicePeriods: number;
  isConditional: boolean;
  prerequisitesText: string;
}

export interface CurriculumDraftGroup {
  clientKey: string;
  name: string;
  groupType: CurriculumGroupType;
  requiredCredits: number;
  courses: CurriculumDraftCourse[];
}

export interface CurriculumDraftSemester {
  clientKey: string;
  semesterOrder: number;
  name: string;
  groups: CurriculumDraftGroup[];
}

export interface CurriculumDraft {
  name: string;
  university: string;
  major: string;
  cohort: string;
  totalRequiredCredits: number | '';
  autoComputeCredits: boolean;
  sourceTemplateCode?: string | null;
  semesters: CurriculumDraftSemester[];
}

export interface CurriculumImportPreviewCourse {
  subjectCode: string;
  courseCode?: string | null;
  name: string;
  credits: number;
  theoryPeriods?: number;
  practicePeriods?: number;
  isConditional?: boolean;
  prerequisites?: Array<{ subjectCode: string; type: PrerequisiteType }> | string;
}

export interface CurriculumImportPreviewGroup {
  name: string;
  groupType: CurriculumGroupType;
  requiredCredits?: number;
  sortOrder?: number;
  courses: CurriculumImportPreviewCourse[];
}

export interface CurriculumImportPreviewSemester {
  semesterOrder: number;
  name?: string;
  groups: CurriculumImportPreviewGroup[];
}

export interface CurriculumImportPreviewPayload {
  name: string;
  university?: string | null;
  major?: string | null;
  cohort?: string | null;
  totalRequiredCredits?: number;
  sourceTemplateCode?: string | null;
  semesters: CurriculumImportPreviewSemester[];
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

export interface GradeComponent {
  id: string;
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

export interface GpaSemesterTrend {
  semesterId?: string;
  semesterName: string;
  gpa4?: number | null;
}

export interface GpaTrendsData {
  summary?: {
    currentCpa4?: number | null;
    accumulatedCredits?: number | null;
    totalRequiredCredits?: number | null;
    totalSemesters?: number | null;
  };
  semesters?: GpaSemesterTrend[];
}

export interface CurriculumProgressData {
  overview?: {
    totalEarnedCredits?: number | null;
    totalRequiredCredits?: number | null;
  };
}

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH';
export type TaskSource = 'MANUAL' | 'AI_BREAKDOWN' | 'AI_SCHEDULE';
export type ReminderChannel = 'IN_APP' | 'EMAIL' | 'PUSH';

export interface TaskReminder {
  id: string;
  taskId: string;
  remindAt: string;
  offsetMinutes?: number | null;
  channel: ReminderChannel;
  message?: string | null;
  isEnabled: boolean;
  isSent: boolean;
  sentAt?: string | null;
}

export interface TaskItem {
  id: string;
  userId: string;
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
  source: TaskSource;
  sortOrder: number;
  reminders: TaskReminder[];
  createdAt: string;
  updatedAt: string;
}

export type DeadlineUrgency = 'OVERDUE' | 'CRITICAL_24H' | 'SOON_3D' | 'UPCOMING_7D';

export interface DeadlineTaskItem extends TaskItem {
  hoursRemaining: number;
  urgency: DeadlineUrgency;
}

export interface UpcomingDeadlinesData {
  windowHours: number;
  generatedAt: string;
  summary: {
    overdueCount: number;
    upcomingCount: number;
    critical24hCount: number;
  };
  overdue: DeadlineTaskItem[];
  upcoming: DeadlineTaskItem[];
}

export interface ProductivityAnalyticsData {
  range: {
    startDate: string;
    endDate: string;
    daysCount: number;
  };
  tasks: {
    total: number;
    todo: number;
    inProgress: number;
    done: number;
    overdue: number;
    onTimeCount: number;
    lateCount: number;
    noDeadlineDoneCount: number;
    completionRatePercent: number;
    onTimeRatePercent: number;
    byCourse: Array<{
      courseId: string | null;
      courseName: string | null;
      total: number;
      done: number;
    }>;
    byDay: Array<{
      date: string;
      completedCount: number;
    }>;
  };
}

export type CalendarEventType = 'CLASS_SCHEDULE' | 'TASK_DEADLINE' | 'SELF_STUDY';

export interface CalendarEventItem {
  id: string;
  type: CalendarEventType;
  title: string;
  date: string;
  startDateTime: string;
  endDateTime?: string | null;
  allDay: boolean;
  courseId?: string | null;
  courseName?: string | null;
  taskId?: string | null;
  status?: string | null;
  priority?: string | null;
  room?: string | null;
  instructor?: string | null;
  sessionType?: string | null;
  colorCode?: string | null;
  metadata?: Record<string, unknown>;
}

export interface CalendarEventsData {
  userId: string;
  timezone: string;
  range: {
    startDate: string;
    endDate: string;
    daysCount: number;
  };
  academicServiceAvailable: boolean;
  warnings: string[];
  summary: {
    totalEvents: number;
    classScheduleCount: number;
    deadlineCount: number;
    selfStudyCount: number;
  };
  events: CalendarEventItem[];
}

export type MaterialType = 'FILE' | 'LINK' | 'NOTE';
export type ExtractionStatus = 'NONE' | 'SUCCESS' | 'FAILED' | 'UNSUPPORTED';

export interface CourseMaterialItem {
  id: string;
  courseId: string;
  title: string;
  materialType: MaterialType;
  category?: string | null;
  storageProvider: string;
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

export interface AiCitationSource {
  materialId: string;
  courseId: string;
  title: string;
  chunkIndex: number;
  score: number;
  excerpt: string;
}

export interface AiToolCallTrace {
  name: string;
  status: string;
}

export interface AiConversation {
  id: string;
  userId: string;
  courseId?: string | null;
  courseName?: string | null;
  title: string;
  rollingSummary?: string | null;
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
  messageCount?: number;
}

export interface AiMessage {
  id: string;
  conversationId: string;
  userId: string;
  role: 'USER' | 'ASSISTANT' | 'SYSTEM' | 'TOOL';
  content: string;
  citations?: AiCitationSource[];
  toolCalls?: AiToolCallTrace[] | null;
  modelUsed?: string | null;
  promptTokens?: number | null;
  completionTokens?: number | null;
  createdAt: string;
}

export interface AiSendMessageResponse {
  conversationId: string;
  userMessage: AiMessage;
  assistantMessage: AiMessage;
  citations: AiCitationSource[];
  usage: {
    modelUsed: string;
    promptTokens: number;
    completionTokens: number;
  };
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

export interface AiApplyTasksResponse {
  proposalId: string | null;
  source: 'AI_BREAKDOWN' | 'AI_SCHEDULE';
  createdCount: number;
  tasks: TaskItem[];
}

export interface AiFreeTimeSlot {
  slotId: string;
  date: string;
  startTime: string;
  endTime: string;
  startDateTime: string;
  endDateTime: string;
  durationMinutes: number;
}

export interface AiSuggestedStudySession {
  slotId: string;
  date: string;
  startTime: string;
  endTime: string;
  scheduledStart: string;
  scheduledEnd: string;
  sourceTaskId: string | null;
  courseId: string | null;
  courseName: string | null;
  title: string;
  priority: TaskPriority;
  estimatedMinutes: number;
  reason: string;
}

export interface AiScheduleOptimizerResponse {
  proposalId: string | null;
  modelUsed?: string;
  range: {
    startDate: string;
    endDate: string;
  };
  freeSlotsCount: number;
  freeSlots: AiFreeTimeSlot[];
  summary: string;
  suggestedSessions: AiSuggestedStudySession[];
  tasksForApply?: AiProposedTaskItem[];
  appliedResult?: {
    userId: string;
    createdCount: number;
    tasks: TaskItem[];
  } | null;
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
  course: {
    id: string;
    name: string;
    subjectCode?: string | null;
    semesterId: string;
  };
  cached: boolean;
  modelUsed: string | null;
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
  course: {
    id: string;
    name: string;
    subjectCode?: string | null;
    semesterId: string;
  };
  cached: boolean;
  modelUsed: string | null;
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

export interface AiKnowledgeStatus {
  totalAcademicChunks: number;
  embeddedAcademicChunks: number;
  curriculumChunks: number;
  semesterChunks: number;
  courseChunks: number;
  materialChunks: number;
  lastSyncedAt: string | null;
}

export interface AiKnowledgeSyncResult {
  totalDocs: number;
  embeddedOrUpdatedCount: number;
  skippedUnchangedCount: number;
  deletedStaleCount: number;
  hasEmbeddings: boolean;
  vectorDimensions: number | null;
  status: AiKnowledgeStatus;
}

export type AiApiKeyStatus = 'ACTIVE' | 'COOLDOWN' | 'INVALID' | 'DISABLED';

export interface AiApiKeyItem {
  id: string;
  label: string;
  maskedKey: string;
  sourceEnv: string;
  status: AiApiKeyStatus;
  isCurrent: boolean;
  cooldownUntil: string | null;
  cooldownRemainingMs: number;
  totalRequests: number;
  successCount: number;
  failureCount: number;
  consecutiveFailures: number;
  rateLimitCount: number;
  timeoutCount: number;
  lastUsedAt: string | null;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastHttpStatus: number | null;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  lastModelUsed: string | null;
  lastLatencyMs: number | null;
}

export interface AiFailoverEvent {
  id: string;
  timestamp: string;
  type: 'KEY_SWITCH' | 'MODEL_SWITCH' | 'KEY_ERROR' | 'KEY_RECOVERED' | 'KEY_TEST';
  keyId?: string;
  keyLabel?: string;
  model?: string;
  httpStatus?: number | null;
  message: string;
}

export interface AiKeyPoolStatus {
  provider: string;
  baseUrl: string;
  timeoutMs: number;
  currentKeyId: string | null;
  models: {
    chat: string;
    reasoning: string;
    embedding: string;
    chatFallbacks: string[];
    reasoningFallbacks: string[];
  };
  summary: {
    total: number;
    active: number;
    cooldown: number;
    invalid: number;
    disabled: number;
    totalRequests: number;
    totalSuccess: number;
    totalFailures: number;
  };
  keys: AiApiKeyItem[];
  recentEvents: AiFailoverEvent[];
}

export interface AiKeyTestResult {
  results: Array<{
    keyId: string;
    label: string;
    maskedKey: string;
    ok: boolean;
    status: number | null;
    latencyMs: number;
    modelUsed: string;
    errorCode: string | null;
    message: string;
  }>;
  status: AiKeyPoolStatus;
}
