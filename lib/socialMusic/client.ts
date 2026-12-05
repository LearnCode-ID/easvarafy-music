import { supabase, isSupabaseConfigured } from "../supabase";
import { publicProfileUrl } from "../social/profilePage";
export async function musicRpc<T>(
  action: string,
  data: Record<string, unknown> = {},
  expectedUser?: string | null,
  endpoint: "social_music" | "party_invitation" = "social_music",
): Promise<T> {
  if (!isSupabaseConfigured) throw new Error("Supabase belum dikonfigurasi.");
  if (typeof navigator !== "undefined" && !navigator.onLine)
    throw new Error("Offline. Perubahan belum tersimpan.");
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (
    !session ||
    expectedUser === null ||
    (expectedUser && session.user.id !== expectedUser)
  )
    throw new Error("Sesi akun berubah. Muat ulang halaman.");
  const { data: result, error } = await supabase
    .rpc(endpoint, { p_action: action, p_data: data })
    .setHeader("Authorization", `Bearer ${session.access_token}`);
  if (error)
    throw new Error(
      error.code === "PGRST202" || error.message.includes("does not exist")
        ? "Fitur ini menunggu migrasi server. Belum ada perubahan yang disimpan."
        : error.message,
    );
  const {
    data: { session: current },
  } = await supabase.auth.getSession();
  if (current?.user.id !== session.user.id)
    throw new Error("Sesi akun berubah. Muat ulang halaman.");
  return result as T;
}
export function musicInvite(
  path: "/party" | "/collaborate",
  params: Record<string, string>,
) {
  const url = new URL(path, publicProfileUrl(""));
  for (const [key, value] of Object.entries(params))
    url.searchParams.set(key, value);
  return url.href;
}
export async function shareMusicUrl(url: string) {
  if (navigator.share) await navigator.share({ url });
  else await navigator.clipboard.writeText(url);
}
export const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const INVITE = /^[0-9a-f]{64}$/i;
