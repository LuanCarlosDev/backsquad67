-- AlterTable
ALTER TABLE "machines" ADD COLUMN     "notes" TEXT,
ALTER COLUMN "status" SET DEFAULT 'STOPPED';
