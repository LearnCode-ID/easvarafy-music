"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Copy, Share2, Loader2, RefreshCw, Shuffle } from '@/components/icons';
import { BlendShareDialog } from "./BlendShareDialog";
import { PlaylistActionDialog } from "./PlaylistActionDialog";
import { parseBlendInviteInput } from "@/lib/social/blendShare";
import { publicProfileUrl } from "@/lib/social/profilePage";
import { BlendCover } from "./BlendCover";
import { useAuth } from "./auth/AuthProvider";
import { LibrarySkeleton, LibrarySyncIndicator } from "./LibrarySkeleton";
import { useMusic } from "./MusicProvider";
import {
  BLEND_EVENT,
  createBlendInvite,
  fetchBlends,
  type BlendPlaylist,
} from "@/lib/social/blendClient";

export function BlendLibrarySection() {
  const { userId } = useAuth();
  return <BlendLibraryContent key={userId || "guest"} />;
}
function BlendLibraryContent() {
  const { userId } = useAuth();
  const router = useRouter();
  const { openDetail } = useMusic();
  const [shareId, setShareId] = useState<string | null>(null);
  const [rows, setRows] = useState<BlendPlaylist[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [listError, setListError] = useState("");
  const [formError, setFormError] = useState("");
  const [code, setCode] = useState("");
  const [consent, setConsent] = useState(false);
  const [consentSheet, setConsentSheet] = useState(false);
  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      setRows(await fetchBlends());
      setListError("");
    } catch (e) {
      setRows([]);
      setListError(e instanceof Error ? e.message : "Gagal memuat Blend.");
    } finally {
      setLoading(false);
    }
  }, [userId]);
  useEffect(() => {
    queueMicrotask(() => void load());
    const refresh = () => void load();
    const timer = setInterval(refresh, 30000);
    window.addEventListener(BLEND_EVENT, refresh);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener(BLEND_EVENT, refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [load]);
  if (!userId)
    return (
      <section className="m3-card p-6 space-y-3">
        <h2 className="font-bold text-xl">Blend bersama teman</h2>
        <p className="text-sm">
          Masuk untuk membuat atau menerima undangan Blend.
        </p>
        <button
          className="profile-button"
          onClick={() => router.push("/login?redirectTo=%2Fblend")}
        >
          Masuk
        </button>
      </section>
    );
  const create = async () => {
    if (busy || !consent) return;
    setBusy(true);
    setFormError("");
    try {
      const id = await createBlendInvite();
      setShareId(id);
      void load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Undangan belum tersimpan.");
    } finally {
      setBusy(false);
    }
  };
  const pasteCode = async () => {
    try {
      if (!navigator.clipboard?.readText)
        throw new Error("clipboard-unsupported");
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        setFormError("Clipboard masih kosong. Salin dulu kode undangan temanmu.");
        return;
      }
      setCode(text.slice(0, 2048));
      setFormError("");
    } catch {
      setFormError(
        "Browser tidak mengizinkan membaca clipboard. Tekan lama pada kolom lalu pilih Tempel."
      );
    }
  };
  const openCode = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (accepting) return;
    if (!consent) {
      setFormError("Centang persetujuan dulu untuk menerima undangan.");
      return;
    }
    let value: string | null = null;
    try { value = parseBlendInviteInput(code, publicProfileUrl("")); } catch { /* invalid configured origin */ }
    if (!value) {
      setFormError(
        "Kode atau tautan tidak valid. Undangan berlaku 7 hari sejak dibuat."
      );
      return;
    }
    setFormError("");
    setAccepting(true);
    router.push(`/blend?code=${encodeURIComponent(value.toLowerCase())}`);
  };
  const createDisabled = busy || !consent;
  const acceptDisabled = accepting || !consent || !code.trim();
  const acceptHelper = accepting
    ? "Menerima undangan…"
    : !consent && !code.trim()
    ? "Centang persetujuan dan isi kode undangan dulu."
    : !consent
    ? "Centang persetujuan untuk melanjutkan."
    : "Isi kode undangan dulu.";
  return (
    <section className="blend-hub space-y-6" aria-label="Blend Library">
      {shareId && <BlendShareDialog key={shareId} blendId={shareId} onClose={() => setShareId(null)} />}
      <div className="blend-hub-hero m3-card p-5 sm:p-7 space-y-4">
        <div className="blend-hub-cover"><BlendCover /></div>
        <div className="flex items-center gap-2">
          <Shuffle className="text-[var(--m3-primary)]" aria-hidden="true" />
          <h2 className="font-display font-bold text-xl">
            Blend bersama teman
          </h2>
        </div>
        <p className="text-sm leading-relaxed">
          Dua selera, satu playlist pribadi. Undangan berlaku 7 hari dan hanya
          bisa digunakan satu teman.
        </p>

        {/* Persetujuan ringkas; detail lengkap dibuka lewat bottom sheet. */}
        <div className="blend-consent">
          <label htmlFor="blend-consent" className="blend-consent-row">
            <span className="blend-consent-check">
              <input
                id="blend-consent"
                type="checkbox"
                checked={consent}
                onChange={(e) => {
                  setConsent(e.target.checked);
                  setFormError("");
                }}
                aria-label="Saya setuju berbagi cuplikan selera"
                aria-describedby="blend-consent-points"
              />
            </span>
            <span className="blend-consent-body">
              <span className="blend-consent-lead">
                Saya setuju berbagi cuplikan selera ke peserta Blend:
              </span>
              <span className="blend-consent-points" id="blend-consent-points">
                <span className="blend-consent-point">
                  Nama dan cuplikan selera (Lagu Disukai, playlist, lagu
                  terakhir, history lokal) hanya dibagikan ke peserta setelah
                  undangan diterima.
                </span>
                <span className="blend-consent-point">
                  Keluar dari Blend menghentikan akses baru; salinan yang sudah
                  diterima tetap tersimpan.
                </span>
              </span>
            </span>
          </label>
          <div className="blend-consent-footer">
            <button
              type="button"
              className="blend-consent-more"
              onClick={() => setConsentSheet(true)}
            >
              Selengkapnya
            </button>
          </div>
        </div>

        {consentSheet && (
          <PlaylistActionDialog
            title="Detail persetujuan Blend"
            closeLabel="Tutup detail persetujuan"
            anchor="bottom"
            onClose={() => setConsentSheet(false)}
          >
            <p className="text-[14px] leading-[1.6]">
              Saya mengizinkan nama dan cuplikan selera dari Lagu Disukai,
              playlist (termasuk privat), lagu terakhir, serta history lokal
              yang digunakan saat refresh dibagikan hanya dengan peserta setelah
              undangan diterima. Keluar dari Blend menghentikan akses baru, bukan
              menarik salinan yang sudah diterima.
            </p>
            <p className="text-[13px] leading-[1.55] text-slate-600 dark:text-slate-400">
              Undangan berlaku 7 hari dan hanya bisa digunakan satu teman.
            </p>
            <button
              type="button"
              className="profile-button w-full justify-center"
              onClick={() => setConsentSheet(false)}
            >
              Mengerti
            </button>
          </PlaylistActionDialog>
        )}

        {formError && (
          <p role="alert" className="blend-form-error">
            {formError}
          </p>
        )}

        <hr className="blend-hub-divider" />

        {/* Alur 1 — Undang teman */}
        <div className="space-y-3">
          <div className="space-y-1">
            <h3 className="blend-hub-flow-title">Undang teman</h3>
            <p className="text-[13px] leading-[1.5] text-slate-600 dark:text-slate-400">
              Buat satu kode undangan untuk ditempel ke temanmu.
            </p>
          </div>
          <button
            type="button"
            className="blend-button-primary"
            disabled={createDisabled}
            aria-disabled={createDisabled}
            aria-busy={busy}
            aria-describedby={createDisabled ? "blend-create-helper" : undefined}
            onClick={() => void create()}
          >
            {busy ? (
              <Loader2
                size={16}
                className="animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            ) : (
              <Shuffle size={16} aria-hidden="true" />
            )}
            Buat Undangan Blend
          </button>
          {createDisabled && (
            <p id="blend-create-helper" className="text-[13px] leading-[1.5] text-slate-600 dark:text-slate-400">
              {busy ? "Membuat undangan…" : "Centang persetujuan untuk melanjutkan."}
            </p>
          )}
        </div>

        <hr className="blend-hub-divider" />

        {/* Alur 2 — Punya kode undangan */}
        <div className="space-y-3">
          <div className="space-y-1">
            <h3 className="blend-hub-flow-title">Punya kode undangan?</h3>
            <p className="text-[13px] leading-[1.5] text-slate-600 dark:text-slate-400">
              Tempel kode 32 karakter atau tautan undangan temanmu.
            </p>
          </div>
          <form className="space-y-3" onSubmit={openCode} noValidate>
            <div className="blend-code-field">
              <input
                id="blend-invite-code"
                aria-label="Kode undangan Blend"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (formError) setFormError("");
                }}
                className="profile-input blend-code-input"
                placeholder="Tempel kode undangan"
                maxLength={2048}
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
              />
              <button
                type="button"
                className="blend-code-paste"
                onClick={() => void pasteCode()}
                aria-label="Tempel kode dari clipboard"
                title="Tempel"
              >
                <Copy size={16} aria-hidden="true" />
                Tempel
              </button>
            </div>
            <button
              type="submit"
              className="blend-button-secondary"
              disabled={acceptDisabled}
              aria-disabled={acceptDisabled}
              aria-busy={accepting}
              aria-describedby={acceptDisabled ? "blend-accept-helper" : undefined}
            >
              {accepting && (
                <Loader2
                  size={16}
                  className="animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
              )}
              Terima undangan
            </button>
            {acceptDisabled && (
              <p id="blend-accept-helper" className="text-[13px] leading-[1.5] text-slate-600 dark:text-slate-400">
                {acceptHelper}
              </p>
            )}
          </form>
        </div>

        <p className="text-[12.5px] leading-[1.55] text-slate-600 dark:text-slate-400">
          Membuka tautan/kode undangan saat login menerima undangan otomatis dan
          menyetujui berbagi cuplikan selera di atas.
        </p>
      </div>
      <div className="flex justify-between items-center">
        <h3 className="font-bold">Blend kamu</h3>
        <button
          className="profile-button"
          disabled={loading}
          onClick={() => void load()}
        >
          <RefreshCw size={14} />
          Muat ulang
        </button>
      </div>
      {listError && (
        <p className="m3-card p-4 text-sm" role="alert">
          {listError}
        </p>
      )}
      {loading ? (
        rows.length ? <LibrarySyncIndicator /> : <LibrarySkeleton layout="blend" toolbar={false} label="Memuat Blend" />
      ) : !rows.length && !listError ? (
        <div className="m3-card p-6 text-sm text-[var(--m3-on-surface-variant)]">
          Belum ada Blend. Buat undangan atau terima undangan teman untuk
          memulai.
        </div>
      ) : null}
      <div className="grid sm:grid-cols-2 gap-3">
        {rows.map((b) => (
          <article key={b.id} className="blend-list-card m3-card p-4 space-y-3">
            <button
              className="text-left w-full space-y-1"
              onClick={() => openDetail({ kind: "blend", id: b.id })}
            >
              <BlendCover compact />
              <h4 className="font-bold">
                {b.status === "pending"
                  ? b.creator_id === userId
                    ? "Undangan Blend kamu"
                    : "Undangan dari teman"
                  : b.status === "declined"
                  ? "Blend diakhiri"
                  : "Blend dua selera"}
              </h4>
              <p className="text-xs text-[var(--m3-on-surface-variant)]">
                {b.status === "active"
                  ? `${b.tracks.length} lagu · ${
                      b.last_refreshed_at
                        ? `${b.match_percent}% cocok`
                        : "Menyiapkan racikan"
                    }`
                  : b.status === "pending"
                  ? "Menunggu penerimaan"
                  : "Akses selera sudah dihentikan"}
              </p>
            </button>
            {b.status === "pending" && b.creator_id === userId && (
              <div className="space-y-2">
                <code className="block text-xs break-all select-all">
                  {b.invite_code}
                </code>
                <button className="profile-button" onClick={() => setShareId(b.id)}>
                  <Share2 size={14} />
                  Bagikan tautan
                </button>
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
