import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { TEMPLATE_LIMIT, cleanTemplateName } from "@/lib/campaign-templates";
import { countTemplates, presentTemplate, templateSettingsFromCampaign } from "@/lib/campaign-templates-server";
import { canManageWorkspace, getCurrentWorkspaceContext } from "@/lib/workspace-access";

export const dynamic = "force-dynamic";

/** The workspace's templates, newest first. Any member can read them. */
export async function GET() {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const rows = await prisma.campaignTemplate.findMany({
    where: { workspaceId: context.workspaceId },
    orderBy: { createdAt: "desc" },
    take: TEMPLATE_LIMIT,
    select: { id: true, name: true, settings: true, createdAt: true },
  });
  return NextResponse.json({
    success: true,
    data: { templates: rows.map(presentTemplate), canEdit: canManageWorkspace(context.role) },
  });
}

const createSchema = z.object({
  automationId: z.string().min(1),
  name: z.string().max(200),
  keepLinks: z.boolean().optional().default(false),
});

/** Save a campaign as a template. Built from the stored campaign, not from the browser. */
export async function POST(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  if (!canManageWorkspace(context.role)) {
    return NextResponse.json(
      { success: false, error: "Only owners and admins can save templates" },
      { status: 403 }
    );
  }
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  const name = cleanTemplateName(parsed.success ? parsed.data.name : "");
  if (!parsed.success || !name) {
    return NextResponse.json({ success: false, error: "Give the template a name" }, { status: 400 });
  }
  if ((await countTemplates(context.workspaceId)) >= TEMPLATE_LIMIT) {
    return NextResponse.json(
      { success: false, error: `You can keep up to ${TEMPLATE_LIMIT} templates. Delete one first.` },
      { status: 400 }
    );
  }
  const built = await templateSettingsFromCampaign({
    automationId: parsed.data.automationId,
    workspaceId: context.workspaceId,
    keepLinks: parsed.data.keepLinks,
  });
  if (!built) {
    return NextResponse.json({ success: false, error: "Campaign not found" }, { status: 404 });
  }
  const row = await prisma.campaignTemplate.create({
    data: { workspaceId: context.workspaceId, name, settings: built.settings },
    select: { id: true, name: true, settings: true, createdAt: true },
  });
  return NextResponse.json({ success: true, data: presentTemplate(row) }, { status: 201 });
}
