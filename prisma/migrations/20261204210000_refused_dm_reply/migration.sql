-- Additive only: per-campaign settings of the second public reply sent when
-- Instagram refuses the private reply.
ALTER TABLE "Automation" ADD COLUMN "refusedDmReplyEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Automation" ADD COLUMN "refusedDmReplyMessage" TEXT;
