-- DropIndex
DROP INDEX "tasks_status_reminder_sent_at_due_date_idx";

-- CreateIndex
CREATE INDEX "tasks_reminder_sent_at_due_date_idx" ON "tasks"("reminder_sent_at", "due_date");
