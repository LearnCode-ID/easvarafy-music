"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Share2, Loader2, RefreshCw, Shuffle, Copy } from "@/components/icons";
import { PlaylistActionDialog } from "./PlaylistActionDialog";
import { BlendShareDialog } from "./BlendShareDialog";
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
  const [busy, setBusy] = useState<"create" | "join" | null>(null);
  const [details, setDetails] = useState(false);
  const [clipboardStatus, setClipboardStatus] = useState("");
  const [codeError, setCodeError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const locked = useRef(false);
  // First load shows the skeleton; the 30s/focus refreshes below update the
  // rows in place without flashing the sync indicator again.
  const loadedRef = useRef(false);
  const ids = useId();
  const createHint = `${ids}-create-hint`;
  const joinHint = `${ids}-join-hint`;
  const inputId = `${ids}-code`;
  const errorId = `${ids}-code-error`;
  const [error, setError] = useState("");
  const [createError, setCreateError] = useState("");
  const [code, setCode] = useState("");
  const [consent, setConsent] = useState(false);
  const load = useCallback(async () => {
    if (!userId) return;
    if (!loadedRef.current) setLoading(true);
    try {
      setRows(await fetchBlends());
      setError("");
      loadedRef.current = true;
    } catch (e) {
      setRows([]);
      setError(e instanceof Error ? e.message : "Gagal memuat Blend.");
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
          className="profile-button blend-touch-target"
          onClick={() => router.push("/login?redirectTo=%2Fblend")}
        >
          Masuk
        </button>
      </section>
    );
  const create = async () => {
    if (!consent || locked.current) return;
    locked.current = true;
    setBusy("create");
    setCreateError("");
    try {
      const id = await createBlendInvite();
      setShareId(id);
      void load();
    } catch (e) {
      setCreateError(
        e instanceof Error
          ? e.message
          : "Undangan belum tersimpan. Periksa koneksi, lalu coba lagi."
      );
    } finally {
      locked.current = false;
      setBusy(null);
    }
  };
  const pasteCode = async () => {
    setClipboardStatus("");
    try {
      if (!navigator.clipboard?.readText)
        throw new Error("clipboard unavailable");
      const text = await navigator.clipboard.readText();
      setCode(text.slice(0, 2048));
      setCodeError("");
      setClipboardStatus(
        text.trim()
          ? "Teks dari clipboard ditempel. Periksa kode sebelum melanjutkan."
          : "Clipboard kosong. Salin kode undangan terlebih dahulu."
      );
    } catch {
      setClipboardStatus(
        "Clipboard tidak dapat diakses. Tekan lama kolom kode lalu pilih Tempel, atau ketik kode secara manual."
      );
    }
    inputRef.current?.focus();
  };
  const openCode = () => {
    if (!consent || !code.trim() || locked.current) return;
    let value: string | null = null;
    try {
      value = parseBlendInviteInput(code, publicProfileUrl(""));
    } catch {
      /* invalid configured origin */
    }
    if (!value) {
      setCodeError(
        "Kode tidak valid. Masukkan kode 32 karakter atau tautan Blend Easvarafy. Undangan berlaku 7 hari."
      );
      inputRef.current?.focus();
      return;
    }
    locked.current = true;
    setBusy("join");
    setCodeError("");
    router.push(`/blend?code=${encodeURIComponent(value.toLowerCase())}`);
  };
  return (
    <section className="blend-hub space-y-6" aria-label="Blend Library">
      {shareId && (
        <BlendShareDialog
          key={shareId}
          blendId={shareId}
          onClose={() => setShareId(null)}
        />
      )}
      <div className="blend-hub-hero m3-card p-5 sm:p-7 space-y-4">
        <div className="blend-hub-cover">
          <BlendCover />
        </div>
        <div className="flex items-center gap-2">
          <Shuffle className="text-[var(--m3-primary)]" />
          <h2 className="font-display font-bold text-xl">
            Blend bersama teman
          </h2>
        </div>
        <p className="text-sm">
          Dua selera, satu playlist pribadi. Undangan berlaku 7 hari dan hanya
          bisa digunakan satu teman.
        </p>
        <div className="blend-consent">
          <label className="blend-consent-row">
            <span className="blend-checkbox-target">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
            </span>
            <span>
              Saya setuju berbagi nama dan cuplikan selera hanya dengan peserta
              Blend.
            </span>
          </label>
          <button
            type="button"
            className="blend-details-button"
            aria-haspopup="dialog"
            onClick={() => setDetails(true)}
          >
            Selengkapnya
            <span className="sr-only"> tentang persetujuan Blend</span>
          </button>
        </div>
        <div className="blend-invite-flows">
          <section
            className="blend-invite-flow"
            aria-labelledby={`${ids}-invite-title`}
          >
            <h3 id={`${ids}-invite-title`}>Undang teman</h3>
            <button
              className="blend-action blend-action-primary"
              type="button"
              aria-disabled={!!busy || !consent}
              aria-busy={busy === "create"}
              aria-describedby={createHint}
              onClick={() => void create()}
            >
              {busy === "create" ? (
                <Loader2
                  size={18}
                  aria-hidden="true"
                  className="animate-spin motion-reduce:animate-none"
                />
              ) : (
                <Shuffle size={18} aria-hidden="true" />
              )}
              {busy === "create" ? "Membuat undangan…" : "Buat Undangan Blend"}
            </button>
            <p id={createHint} className="blend-helper" aria-live="polite">
              {busy === "join"
                ? "Tunggu proses penerimaan undangan selesai."
                : busy === "create"
                ? "Menyimpan undangan. Mohon tunggu."
                : !consent
                ? "Centang persetujuan untuk melanjutkan."
                : "Undangan berlaku 7 hari untuk satu teman."}
            </p>
            {createError && (
              <p className="blend-form-error" role="alert">
                {createError}
              </p>
            )}
          </section>
          <form
            className="blend-invite-flow blend-join-flow"
            aria-labelledby={`${ids}-join-title`}
            onSubmit={(e) => {
              e.preventDefault();
              openCode();
            }}
          >
            <h3 id={`${ids}-join-title`}>Punya kode undangan?</h3>
            <label htmlFor={inputId} className="blend-input-label">
              Kode atau tautan undangan
            </label>
            <div className="blend-code-field">
              <input
                ref={inputRef}
                id={inputId}
                aria-label="Kode atau URL undangan Blend"
                aria-invalid={!!codeError}
                aria-describedby={`${joinHint}${
                  codeError ? ` ${errorId}` : ""
                }`}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  setCodeError("");
                  setClipboardStatus("");
                }}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                className="profile-input"
                placeholder="Tempel kode undangan"
                maxLength={2048}
              />
              <button
                type="button"
                className="blend-paste"
                title="Tempel kode dari clipboard"
                aria-label="Tempel kode dari clipboard"
                onClick={() => void pasteCode()}
              >
                <Copy size={16} aria-hidden="true" />
                <span>Tempel</span>
              </button>
            </div>
            {clipboardStatus && (
              <p className="blend-helper" role="status">
                {clipboardStatus}
              </p>
            )}
            {codeError && (
              <p id={errorId} className="blend-form-error" role="alert">
                {codeError}
              </p>
            )}
            <button
              className="blend-action blend-action-secondary"
              type="submit"
              aria-disabled={!!busy || !consent || !code.trim()}
              aria-busy={busy === "join"}
              aria-describedby={joinHint}
            >
              {busy === "join" && (
                <Loader2
                  size={18}
                  aria-hidden="true"
                  className="animate-spin motion-reduce:animate-none"
                />
              )}
              {busy === "join" ? "Menerima undangan…" : "Terima undangan"}
            </button>
            <p id={joinHint} className="blend-helper" aria-live="polite">
              {busy === "create"
                ? "Tunggu pembuatan undangan selesai."
                : busy === "join"
                ? "Membuka dan memeriksa undangan…"
                : !consent || !code.trim()
                ? "Centang persetujuan dan isi kode undangan untuk melanjutkan."
                : "Periksa kode, lalu terima undangan teman."}
            </p>
          </form>
        </div>
        <p className="blend-invite-disclosure">
          Membuka tautan/kode undangan saat login menerima undangan otomatis dan
          menyetujui berbagi cuplikan selera di atas.
        </p>
      </div>
      {details && (
        <PlaylistActionDialog
          id="blend-consent-dialog"
          title="Persetujuan Blend"
          appearance="playlist-sheet"
          closeLabel="Tutup detail persetujuan Blend"
          onClose={() => setDetails(false)}
        >
          <div className="blend-consent-details">
            <p>Dengan membuat atau menerima undangan, kamu mengizinkan:</p>
            <ul>
              <li>
                Nama dan cuplikan selera dari Lagu Disukai, playlist (termasuk
                privat), lagu terakhir, serta riwayat lokal yang digunakan saat
                penyegaran dibagikan hanya dengan peserta setelah undangan
                diterima.
              </li>
              <li>
                Keluar dari Blend menghentikan akses baru, tetapi tidak menarik
                salinan yang sudah diterima.
              </li>
            </ul>
            <p>
              Undangan berlaku 7 hari dan hanya dapat digunakan satu teman.
              Membuka tautan/kode saat login menerima undangan otomatis.
            </p>
            <button
              type="button"
              className="blend-action blend-action-secondary"
              onClick={() => setDetails(false)}
            >
              Mengerti
            </button>
          </div>
        </PlaylistActionDialog>
      )}
      <div className="flex justify-between items-center">
        <h3 className="font-bold">Blend kamu</h3>
        <button
          className="profile-button blend-touch-target"
          disabled={loading}
          onClick={() => void load()}
        >
          <RefreshCw size={14} />
          Muat ulang
        </button>
      </div>
      {error && (
        <p className="m3-card p-4 text-sm" role="alert">
          {error}
        </p>
      )}
      {loading ? (
        rows.length ? (
          <LibrarySyncIndicator />
        ) : (
          <LibrarySkeleton
            layout="blend"
            toolbar={false}
            label="Memuat Blend"
          />
        )
      ) : !rows.length && !error ? (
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
                <button
                  className="profile-button blend-touch-target"
                  onClick={() => setShareId(b.id)}
                >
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
