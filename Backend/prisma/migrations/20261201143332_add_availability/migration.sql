-- AlterTable
ALTER TABLE "Doctor" ADD COLUMN     "onsiteFee" INTEGER,
ADD COLUMN     "slotMinutes" INTEGER NOT NULL DEFAULT 20,
ADD COLUMN     "videoFee" INTEGER;

-- CreateTable
CREATE TABLE "AvailabilitySession" (
    "id" SERIAL NOT NULL,
    "doctorId" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "fromMin" INTEGER NOT NULL,
    "toMin" INTEGER NOT NULL,
    "place" TEXT,

    CONSTRAINT "AvailabilitySession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AvailabilitySession_doctorId_day_idx" ON "AvailabilitySession"("doctorId", "day");

-- AddForeignKey
ALTER TABLE "AvailabilitySession" ADD CONSTRAINT "AvailabilitySession_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor"("id") ON DELETE CASCADE ON UPDATE CASCADE;
