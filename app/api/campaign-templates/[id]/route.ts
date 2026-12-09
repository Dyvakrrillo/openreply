import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { cleanTemplateName } from "@/lib/campaign-templates";
import { canManageWorkspace, getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const dynamic = "force-dynamic";

type RouteProps = { params: Promise<{ id: string }> };

async function authorize() {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return { error: NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 }) };
  }
  if (!canManageWorkspace(context.role)) {
    return {
      error: NextResponse.json(
        { success: false, error: "Only owners and admins can change templates" },
        { status: 403 }
      ),
    };
  }
  return { context };
}

/** Rename a template. */
export async function PATCH(request: NextRequest, { params }: RouteProps) {
  const auth = await authorize();
  if (auth.error) return auth.error;
  const { id } = await params;
  const parsed = z.object({ name: z.string().max(200) }).safeParse(await request.json().catch(() => null));
  const name = cleanTemplateName(parsed.success ? parsed.data.name : "");
  if (!name) {
    return NextResponse.json({ success: false, error: "Give the template a name" }, { status: 400 });
  }
  const result = await prisma.campaignTemplate.updateMany({
    where: { id, workspaceId: auth.context.workspaceId },
    data: { name },
  });
  if (result.count === 0) {
    return NextResponse.json({ success: false, error: "Template not found" }, { status: 404 });
  }
  return NextResponse.json({ success: true, data: { id, name } });
}

/** Delete a template. Campaigns already made from it are not touched. */
export async function DELETE(_request: NextRequest, { params }: RouteProps) {
  const auth = await authorize();
  if (auth.error) return auth.error;
  const { id } = await params;
  const result = await prisma.campaignTemplate.deleteMany({
    where: { id, workspaceId: auth.context.workspaceId },
  });
  if (result.count === 0) {
    return NextResponse.json({ success: false, error: "Template not found" }, { status: 404 });
  }
  return NextResponse.json({ success: true });
}
