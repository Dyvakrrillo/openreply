import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import {
  BUILT_IN_REPLY_LIBRARY,
  REPLY_LIBRARY_MAX,
  REPLY_MAX_LENGTH,
  resolveReplyLibrary,
} from "@/lib/reply-library";
import { canManageWorkspace, getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const dynamic = "force-dynamic";

/** The workspace's public-reply library (the built-in suggestions until edited). */
export async function GET() {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const workspace = await prisma.workspace.findUnique({
    where: { id: context.workspaceId },
    select: { replyLibrary: true },
  });
  return NextResponse.json({
    success: true,
    data: {
      replies: resolveReplyLibrary(workspace?.replyLibrary),
      builtIn: BUILT_IN_REPLY_LIBRARY,
      canEdit: canManageWorkspace(context.role),
    },
  });
}

const schema = z.object({
  replies: z.array(z.string().max(REPLY_MAX_LENGTH)).max(REPLY_LIBRARY_MAX),
});

/** Replace the library. Blank and duplicate lines are dropped. */
export async function PUT(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  if (!canManageWorkspace(context.role)) {
    return NextResponse.json(
      { success: false, error: "Only owners and admins can change the reply library" },
      { status: 403 }
    );
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "Invalid replies" }, { status: 400 });
  }
  const cleaned = [...new Set(parsed.data.replies.map((r) => r.trim()).filter(Boolean))];
  if (cleaned.length === 0) {
    return NextResponse.json(
      { success: false, error: "Add at least one reply to the library" },
      { status: 400 }
    );
  }
  await prisma.workspace.update({
    where: { id: context.workspaceId },
    data: { replyLibrary: cleaned },
  });
  return NextResponse.json({ success: true, data: { replies: cleaned } });
}
