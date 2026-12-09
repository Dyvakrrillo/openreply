-- Additive only: a workspace-wide library of public comment replies, and the
-- per-campaign choice between it and the campaign's own replies.
ALTER TABLE "Workspace" ADD COLUMN "replyLibrary" JSONB;
ALTER TABLE "Automation" ADD COLUMN "publicReplySource" TEXT NOT NULL DEFAULT 'own';
ALTER TABLE "Automation" ADD COLUMN "lastPublicReply" TEXT;
