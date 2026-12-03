-- AlterTable
ALTER TABLE "refresh_tokens" ADD COLUMN     "mfa" BOOLEAN NOT NULL DEFAULT false;
