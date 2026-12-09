import { describe, expect, it } from "vitest";
import {
  BUILT_IN_REPLY_LIBRARY,
  REPLY_LIBRARY_MAX,
  pickReply,
  resolvePublicReplySource,
  resolveReplyLibrary,
} from "@/lib/reply-library";

describe("resolveReplyLibrary", () => {
  it("falls back to the built-in suggestions when nothing usable is stored", () => {
    expect(resolveReplyLibrary(null)).toEqual(BUILT_IN_REPLY_LIBRARY);
    expect(resolveReplyLibrary([])).toEqual(BUILT_IN_REPLY_LIBRARY);
    expect(resolveReplyLibrary(["  ", 3, null])).toEqual(BUILT_IN_REPLY_LIBRARY);
  });

  it("trims, drops blanks and duplicates, and caps the size", () => {
    expect(resolveReplyLibrary([" Envoyé ! ", "", "Envoyé !", "Check tes DM"])).toEqual(["Envoyé !", "Check tes DM"]);
    const many = Array.from({ length: REPLY_LIBRARY_MAX + 10 }, (_, i) => `réponse ${i}`);
    expect(resolveReplyLibrary(many)).toHaveLength(REPLY_LIBRARY_MAX);
  });

  it("returns a copy of the built-ins, not the shared array", () => {
    expect(resolveReplyLibrary(null)).not.toBe(BUILT_IN_REPLY_LIBRARY);
  });
});

describe("pickReply", () => {
  it("returns null for an empty pool", () => {
    expect(pickReply([])).toBeNull();
  });

  it("never repeats the last reply when there is a choice", () => {
    const pool = ["a", "b", "c"];
    for (let i = 0; i < 50; i++) expect(pickReply(pool, "b")).not.toBe("b");
    expect(pickReply(pool, "b", () => 0)).toBe("a");
    expect(pickReply(pool, "b", () => 0.99)).toBe("c");
  });

  it("repeats when the pool has a single reply", () => {
    expect(pickReply(["only"], "only")).toBe("only");
  });

  it("ignores a last reply that is no longer in the pool", () => {
    expect(pickReply(["a", "b"], "gone", () => 0)).toBe("a");
  });
});

describe("resolvePublicReplySource", () => {
  it("only accepts library, everything else is own", () => {
    expect(resolvePublicReplySource("library")).toBe("library");
    expect(resolvePublicReplySource("own")).toBe("own");
    expect(resolvePublicReplySource(undefined)).toBe("own");
    expect(resolvePublicReplySource("x")).toBe("own");
  });
});
