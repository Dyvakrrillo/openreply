/** Default wording of the second public reply, shared by the worker and the editors. */
export const DEFAULT_REFUSED_DM_REPLY =
  "Oups, Instagram m'empêche de t'écrire en premier 🙈 Envoie-moi {keyword} en message privé et je t'envoie tout !";

export function renderRefusedDmReply(
  message: string | null | undefined,
  keyword: string,
): string {
  return (message?.trim() || DEFAULT_REFUSED_DM_REPLY).replace(/\{keyword\}/gi, () => keyword);
}
