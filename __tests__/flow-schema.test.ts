import { describe, expect, it } from "vitest";
import { flowSchema } from "@/lib/flows/schema";
import { validateFlow, type Flow } from "@/lib/flows/types";

const p = { x: 0, y: 0 };
const withButton = (button: object) =>
  ({
    version: 1,
    steps: [
      { id: "t", type: "trigger", position: p, next: "m" },
      { id: "m", type: "message", position: p, text: "Hi", buttons: [button] },
    ],
  }) as unknown;

describe("campaign button", () => {
  it("is accepted by the schema and valid with a target", () => {
    const parsed = flowSchema.safeParse(withButton({ id: "b", kind: "campaign", label: "Go", campaignId: "auto_2" }));
    expect(parsed.success).toBe(true);
    expect(validateFlow(parsed.data as Flow)).toEqual([]);
  });

  it("is refused by validation until a campaign is chosen", () => {
    const parsed = flowSchema.safeParse(withButton({ id: "b", kind: "campaign", label: "Go" }));
    expect(parsed.success).toBe(true);
    expect(validateFlow(parsed.data as Flow)).toContain("A campaign button needs a campaign to start.");
  });
});
