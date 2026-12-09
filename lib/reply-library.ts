/**
 * Workspace library of public comment replies ("C'est envoyé, regarde tes
 * messages 💌"...). A campaign set to "library" draws one at random each time,
 * so nobody has to write replies in every campaign and they don't all look
 * identical. Stored on Workspace.replyLibrary; empty means the built-in
 * suggestions. Client-safe.
 */

export type PublicReplySource = "own" | "library";

export const REPLY_LIBRARY_MAX = 30;
export const REPLY_MAX_LENGTH = 300;

export const BUILT_IN_REPLY_LIBRARY: string[] = [
  "C'est envoyé, regarde tes messages 💌",
  "Je viens de te l'envoyer en message privé 📩",
  "Check tes DM, c'est parti ! ✨",
  "Fait ! Va voir tes messages 😊",
  "Tu l'as en message privé 💜",
  "Envoyé ! Regarde tes demandes de messages si tu ne vois rien 👀",
  "C'est dans tes DM, bonne lecture 🙌",
];

export function resolvePublicReplySource(value: unknown): PublicReplySource {
  return value === "library" ? "library" : "own";
}

/** Stored phrases, cleaned; the built-in ones when nothing usable is stored. */
export function resolveReplyLibrary(stored: unknown): string[] {
  if (Array.isArray(stored)) {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of stored) {
      if (typeof item !== "string") continue;
      const text = item.trim().slice(0, REPLY_MAX_LENGTH);
      if (!text || seen.has(text)) continue;
      seen.add(text);
      out.push(text);
      if (out.length >= REPLY_LIBRARY_MAX) break;
    }
    if (out.length > 0) return out;
  }
  return [...BUILT_IN_REPLY_LIBRARY];
}

/**
 * One reply at random, never the one posted last (when there is a choice), so
 * two comments in a row don't get the same answer.
 */
export function pickReply(pool: string[], last?: string | null, random: () => number = Math.random): string | null {
  if (pool.length === 0) return null;
  const choices = pool.length > 1 && last ? pool.filter((m) => m !== last) : pool;
  const from = choices.length > 0 ? choices : pool;
  return from[Math.floor(random() * from.length)];
}
