ALTER TYPE "MachineStatus" ADD VALUE 'MAINTENANCE';
ALTER TYPE "MachineStatus" ADD VALUE 'OFFLINE';

ALTER TABLE "machines" ADD COLUMN     "capacity" INTEGER,
ADD COLUMN     "manufacturer" TEXT,
ADD COLUMN     "model" TEXT,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "sector" TEXT,
ALTER COLUMN "status" SET DEFAULT 'STOPPED';
