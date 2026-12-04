-- CreateEnum
CREATE TYPE "FeedbackCategory" AS ENUM ('ANSWERS', 'AUDIO', 'OVERLAY', 'BILLING', 'SIGN_IN', 'CRASH', 'OTHER');

-- CreateEnum
CREATE TYPE "FeedbackStatus" AS ENUM ('NEW', 'TRIAGED', 'FIXED', 'WONT_FIX');

-- CreateTable
CREATE TABLE "feedback" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "session_id" UUID,
    "rating" INTEGER,
    "category" "FeedbackCategory" NOT NULL,
    "message_enc" BYTEA,
    "source" TEXT NOT NULL,
    "app_version" TEXT,
    "platform" TEXT,
    "status" "FeedbackStatus" NOT NULL DEFAULT 'NEW',
    "issue_ref" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "feedback_status_created_at_idx" ON "feedback"("status", "created_at");

-- CreateIndex
CREATE INDEX "feedback_category_created_at_idx" ON "feedback"("category", "created_at");

-- AddForeignKey
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
