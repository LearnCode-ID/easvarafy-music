/** Decode capabilities only: never follow scanned URLs or accept foreign origins. */
export function parsePartyInvite(
  input: string,
  origin: string
): { kind: "link" | "short"; code: string } | null {
  const raw = input.trim();
  const compact = raw.replace(/[\s-]/g, "");
  if (/^[a-f0-9]{64}$/i.test(raw))
    return { kind: "link", code: raw.toLowerCase() };
  if (/^[a-f0-9]{16}$/i.test(compact))
    return { kind: "short", code: compact.toUpperCase() };
  try {
    const url = new URL(raw);
    if (
      url.protocol !== "https:" ||
      url.origin !== new URL(origin).origin ||
      url.username ||
      url.password ||
      url.port ||
      !/^\/party\/?$/.test(url.pathname)
    )
      return null;
    const code = url.searchParams.get("code") || "";
    if (/^[a-f0-9]{64}$/i.test(code))
      return { kind: "link", code: code.toLowerCase() };
    const short = url.searchParams.get("invite") || "";
    return /^[a-f0-9]{16}$/i.test(short)
      ? { kind: "short", code: short.toUpperCase() }
      : null;
  } catch {
    return null;
  }
}
export function formatPartyCode(code: string) {
  return (
    code
      .toUpperCase()
      .match(/.{1,4}/g)
      ?.join(" ") || code
  );
}
