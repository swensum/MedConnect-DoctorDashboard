-- DropIndex
DROP INDEX "Appointment_doctorId_idx";

-- AlterTable
ALTER TABLE "Appointment" ADD COLUMN     "patientId" TEXT,
ADD COLUMN     "place" TEXT;

-- CreateTable
CREATE TABLE "Consultation" (
    "id" SERIAL NOT NULL,
    "appointmentId" INTEGER NOT NULL,
    "doctorId" TEXT NOT NULL,
    "patientId" TEXT,
    "patientName" TEXT NOT NULL,
    "notes" TEXT,
    "prescription" JSONB NOT NULL,
    "prescriptionSentAt" TIMESTAMP(3) NOT NULL,
    "messages" JSONB,
    "callKind" TEXT,
    "callSeconds" INTEGER,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Consultation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Consultation_appointmentId_key" ON "Consultation"("appointmentId");

-- CreateIndex
CREATE INDEX "Consultation_doctorId_patientId_idx" ON "Consultation"("doctorId", "patientId");

-- CreateIndex
CREATE INDEX "Appointment_doctorId_patientId_idx" ON "Appointment"("doctorId", "patientId");

-- AddForeignKey
ALTER TABLE "Consultation" ADD CONSTRAINT "Consultation_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
