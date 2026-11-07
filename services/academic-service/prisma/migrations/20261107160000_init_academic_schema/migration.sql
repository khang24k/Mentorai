-- CreateEnum
CREATE TYPE "CurriculumGroupType" AS ENUM ('COMPULSORY', 'ELECTIVE');

-- CreateEnum
CREATE TYPE "PrerequisiteType" AS ENUM ('PREVIOUS', 'PREREQUISITE', 'COREQUISITE');

-- CreateEnum
CREATE TYPE "SemesterStatus" AS ENUM ('PLANNED', 'ONGOING', 'COMPLETED');

-- CreateEnum
CREATE TYPE "CourseStatus" AS ENUM ('PLANNED', 'IN_PROGRESS', 'PASSED', 'FAILED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "ScheduleSessionType" AS ENUM ('THEORY', 'PRACTICE', 'OTHER');

-- CreateEnum
CREATE TYPE "MaterialType" AS ENUM ('FILE', 'LINK', 'NOTE');

-- CreateEnum
CREATE TYPE "ExtractionStatus" AS ENUM ('NONE', 'SUCCESS', 'FAILED', 'UNSUPPORTED');

-- CreateTable
CREATE TABLE "curriculum_templates" (
    "id" BIGSERIAL NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "university" VARCHAR(255) NOT NULL,
    "major" VARCHAR(255) NOT NULL,
    "cohort" VARCHAR(50),
    "total_credits" INTEGER NOT NULL DEFAULT 0,
    "grading_scale" JSONB NOT NULL,
    "period_config" JSONB,
    "template_data" JSONB NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "curriculum_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculums" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "university" VARCHAR(255),
    "major" VARCHAR(255),
    "cohort" VARCHAR(50),
    "total_required_credits" INTEGER NOT NULL DEFAULT 0,
    "grading_scale" JSONB NOT NULL,
    "period_config" JSONB,
    "source_template_code" VARCHAR(50),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "curriculums_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_semesters" (
    "id" BIGSERIAL NOT NULL,
    "curriculum_id" BIGINT NOT NULL,
    "semester_order" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "curriculum_semesters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_groups" (
    "id" BIGSERIAL NOT NULL,
    "curriculum_semester_id" BIGINT NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "group_type" "CurriculumGroupType" NOT NULL DEFAULT 'COMPULSORY',
    "required_credits" INTEGER NOT NULL DEFAULT 0,
    "sort_order" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "curriculum_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_courses" (
    "id" BIGSERIAL NOT NULL,
    "curriculum_id" BIGINT NOT NULL,
    "group_id" BIGINT NOT NULL,
    "subject_code" VARCHAR(50) NOT NULL,
    "course_code" VARCHAR(50),
    "name" VARCHAR(255) NOT NULL,
    "credits" INTEGER NOT NULL DEFAULT 0,
    "theory_periods" INTEGER NOT NULL DEFAULT 0,
    "practice_periods" INTEGER NOT NULL DEFAULT 0,
    "is_conditional" BOOLEAN NOT NULL DEFAULT false,
    "syllabus_url" VARCHAR(1000),
    "syllabus_summary" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "curriculum_courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_prerequisites" (
    "id" BIGSERIAL NOT NULL,
    "course_id" BIGINT NOT NULL,
    "required_course_id" BIGINT NOT NULL,
    "type" "PrerequisiteType" NOT NULL DEFAULT 'PREVIOUS',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "curriculum_prerequisites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "semesters" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "academic_year" VARCHAR(30),
    "term_order" INTEGER NOT NULL,
    "start_date" DATE,
    "end_date" DATE,
    "status" "SemesterStatus" NOT NULL DEFAULT 'PLANNED',
    "target_gpa_4" DECIMAL(3,2),
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "semesters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "courses" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "semester_id" BIGINT NOT NULL,
    "curriculum_course_id" BIGINT,
    "subject_code" VARCHAR(50),
    "class_code" VARCHAR(80),
    "name" VARCHAR(255) NOT NULL,
    "credits" INTEGER NOT NULL DEFAULT 0,
    "theory_periods" INTEGER NOT NULL DEFAULT 0,
    "practice_periods" INTEGER NOT NULL DEFAULT 0,
    "is_conditional" BOOLEAN NOT NULL DEFAULT false,
    "instructor_name" VARCHAR(150),
    "instructor_email" VARCHAR(255),
    "room_default" VARCHAR(100),
    "syllabus_url" VARCHAR(1000),
    "notes" TEXT,
    "color_code" VARCHAR(20) DEFAULT '#3B82F6',
    "status" "CourseStatus" NOT NULL DEFAULT 'PLANNED',
    "is_manual_final_score" BOOLEAN NOT NULL DEFAULT false,
    "final_score_10" DECIMAL(4,2),
    "final_score_4" DECIMAL(3,2),
    "letter_grade" VARCHAR(5),
    "is_pass" BOOLEAN,
    "target_letter_grade" VARCHAR(5),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_schedules" (
    "id" BIGSERIAL NOT NULL,
    "course_id" BIGINT NOT NULL,
    "session_type" "ScheduleSessionType" NOT NULL DEFAULT 'THEORY',
    "day_of_week" INTEGER NOT NULL,
    "start_time" VARCHAR(5) NOT NULL,
    "end_time" VARCHAR(5) NOT NULL,
    "start_period" INTEGER,
    "end_period" INTEGER,
    "room" VARCHAR(100),
    "instructor" VARCHAR(150),
    "start_date" DATE,
    "end_date" DATE,
    "week_interval" INTEGER NOT NULL DEFAULT 1,
    "excluded_dates" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "course_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_materials" (
    "id" BIGSERIAL NOT NULL,
    "course_id" BIGINT NOT NULL,
    "user_id" BIGINT NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "material_type" "MaterialType" NOT NULL DEFAULT 'FILE',
    "category" VARCHAR(50),
    "storage_provider" VARCHAR(30) NOT NULL DEFAULT 'LOCAL',
    "file_path" VARCHAR(1000),
    "original_filename" VARCHAR(255),
    "mime_type" VARCHAR(100),
    "file_size" INTEGER,
    "extracted_text" TEXT,
    "extraction_status" "ExtractionStatus" NOT NULL DEFAULT 'NONE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "course_materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grade_components" (
    "id" BIGSERIAL NOT NULL,
    "course_id" BIGINT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "weight_percent" DECIMAL(5,2) NOT NULL,
    "score" DECIMAL(4,2),
    "is_final_exam" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 1,
    "notes" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "grade_components_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_templates_code_key" ON "curriculum_templates"("code");

-- CreateIndex
CREATE UNIQUE INDEX "curriculums_user_id_key" ON "curriculums"("user_id");

-- CreateIndex
CREATE INDEX "curriculums_user_id_idx" ON "curriculums"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_semesters_curriculum_id_semester_order_key" ON "curriculum_semesters"("curriculum_id", "semester_order");

-- CreateIndex
CREATE INDEX "curriculum_groups_curriculum_semester_id_sort_order_idx" ON "curriculum_groups"("curriculum_semester_id", "sort_order");

-- CreateIndex
CREATE INDEX "curriculum_courses_group_id_sort_order_idx" ON "curriculum_courses"("group_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_courses_curriculum_id_subject_code_key" ON "curriculum_courses"("curriculum_id", "subject_code");

-- CreateIndex
CREATE INDEX "curriculum_prerequisites_required_course_id_idx" ON "curriculum_prerequisites"("required_course_id");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_prerequisites_course_id_required_course_id_key" ON "curriculum_prerequisites"("course_id", "required_course_id");

-- CreateIndex
CREATE INDEX "semesters_user_id_term_order_idx" ON "semesters"("user_id", "term_order");

-- CreateIndex
CREATE INDEX "semesters_user_id_status_idx" ON "semesters"("user_id", "status");

-- CreateIndex
CREATE INDEX "courses_user_id_semester_id_idx" ON "courses"("user_id", "semester_id");

-- CreateIndex
CREATE INDEX "courses_user_id_curriculum_course_id_idx" ON "courses"("user_id", "curriculum_course_id");

-- CreateIndex
CREATE INDEX "courses_user_id_status_idx" ON "courses"("user_id", "status");

-- CreateIndex
CREATE INDEX "course_schedules_course_id_day_of_week_idx" ON "course_schedules"("course_id", "day_of_week");

-- CreateIndex
CREATE INDEX "course_materials_course_id_idx" ON "course_materials"("course_id");

-- CreateIndex
CREATE INDEX "course_materials_user_id_idx" ON "course_materials"("user_id");

-- CreateIndex
CREATE INDEX "grade_components_course_id_sort_order_idx" ON "grade_components"("course_id", "sort_order");

-- AddForeignKey
ALTER TABLE "curriculum_semesters" ADD CONSTRAINT "curriculum_semesters_curriculum_id_fkey" FOREIGN KEY ("curriculum_id") REFERENCES "curriculums"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_groups" ADD CONSTRAINT "curriculum_groups_curriculum_semester_id_fkey" FOREIGN KEY ("curriculum_semester_id") REFERENCES "curriculum_semesters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_courses" ADD CONSTRAINT "curriculum_courses_curriculum_id_fkey" FOREIGN KEY ("curriculum_id") REFERENCES "curriculums"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_courses" ADD CONSTRAINT "curriculum_courses_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "curriculum_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_prerequisites" ADD CONSTRAINT "curriculum_prerequisites_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "curriculum_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_prerequisites" ADD CONSTRAINT "curriculum_prerequisites_required_course_id_fkey" FOREIGN KEY ("required_course_id") REFERENCES "curriculum_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_semester_id_fkey" FOREIGN KEY ("semester_id") REFERENCES "semesters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_curriculum_course_id_fkey" FOREIGN KEY ("curriculum_course_id") REFERENCES "curriculum_courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_schedules" ADD CONSTRAINT "course_schedules_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_materials" ADD CONSTRAINT "course_materials_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grade_components" ADD CONSTRAINT "grade_components_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

