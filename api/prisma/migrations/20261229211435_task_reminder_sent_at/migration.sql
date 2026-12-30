-- AlterTable
ALTER TABLE "tasks" ADD COLUMN     "reminder_sent_at" TIMESTAMPTZ;

-- CreateIndex
CREATE INDEX "tasks_status_reminder_sent_at_due_date_idx" ON "tasks"("status", "reminder_sent_at", "due_date");
