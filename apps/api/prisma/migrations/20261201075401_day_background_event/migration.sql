-- AlterTable
ALTER TABLE "day_backgrounds" ADD COLUMN     "eventId" TEXT;

-- CreateIndex
CREATE INDEX "day_backgrounds_eventId_idx" ON "day_backgrounds"("eventId");

-- AddForeignKey
ALTER TABLE "day_backgrounds" ADD CONSTRAINT "day_backgrounds_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "calendar_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
