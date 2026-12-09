"use client";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "./auth/AuthProvider";
import { useMusic } from "./MusicProvider";
import { musicRpc } from "@/lib/socialMusic/client";
import {
  buildWrapped,
  wrappedMonth,
  type WrappedData,
} from "@/lib/wrapped/model";
import type { TasteSignal } from "@/lib/recommendation/engine";
type Archive = { month: string; events: TasteSignal[]; created_at: string };
function parseArchive(archive: Archive) {
  if (
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(archive.month) ||
    !Array.isArray(archive.events)
  )
    throw new Error("Arsip tidak valid.");
  return buildWrapped(
    archive.events,
    wrappedMonth(new Date(`${archive.month}-15T12:00:00Z`)),
  );
}
/** Server copies only authenticated, completed-month signals. Never upload a
 * fabricated client summary; errors never become a local 'saved' claim. */
export function WrappedArchiveRecorder() {
  const { userId, ready } = useAuth();
  const { personalization } = useMusic();
  useEffect(() => {
    if (
      !ready ||
      !userId ||
      !personalization.ready ||
      personalization.error ||
      !personalization.state.enabled
    )
      return;
    const month = wrappedMonth(new Date(), true);
    if (!buildWrapped(personalization.state.events, month).plays) return;
    let cancelled = false;
    const key = `easvarafy:wrapped:archived:${userId}:${month.key}`;
    const timer = setTimeout(() => {
      try {
        if (localStorage.getItem(key) === "confirmed") return;
      } catch {
        /* continue cloud check */
      }
      void musicRpc<{ saved: boolean }>(
        "archive_save",
        { month: month.key, automatic: true },
        userId,
      )
        .then((result) => {
          if (!cancelled && result.saved) {
            try {
              localStorage.setItem(key, "confirmed");
            } catch {
              /* no local persistence claim */
            }
          }
        })
        .catch(() => {
          /* retry explicitly in Archives; never mark as saved */
        });
    }, 2500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    ready,
    userId,
    personalization.ready,
    personalization.error,
    personalization.state.enabled,
    personalization.state.events,
  ]);
  return null;
}
export function WrappedArchives({
  render,
}: {
  render: (data: WrappedData) => ReactNode;
}) {
  const auth = useAuth();
  const query = useSearchParams();
  const month = query.get("month");
  const [list, setList] = useState<{ month: string; created_at: string }[]>([]);
  const [data, setData] = useState<WrappedData | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [remove, setRemove] = useState<string | null>(null);
  const [compare, setCompare] = useState<WrappedData[]>([]);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const items = await musicRpc<typeof list>(
        "archive_list",
        {},
        auth.userId,
      );
      setList(items);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Arsip belum termuat.");
    } finally {
      setLoading(false);
    }
  }, [auth.userId]);
  useEffect(() => {
    let active = true;
    if (!auth.ready || !auth.userId) return;
    const action = async () => {
      try {
        if (month) {
          if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
            throw new Error("Bulan tidak valid.");
          const row = await musicRpc<Archive>(
            "archive_get",
            { month },
            auth.userId,
          );
          if (active) setData(parseArchive(row));
        } else {
          const items = await musicRpc<typeof list>(
            "archive_list",
            {},
            auth.userId,
          );
          if (active) setList(items);
        }
      } catch (e) {
        if (active)
          setError(e instanceof Error ? e.message : "Arsip belum dimuat.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void action();
    return () => {
      active = false;
    };
  }, [auth.ready, auth.userId, month]);
  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await musicRpc(
        "archive_save",
        { month: wrappedMonth(new Date(), true).key },
        auth.userId,
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Arsip belum tersimpan.");
    } finally {
      setBusy(false);
    }
  };
  if (!auth.ready) return <p role="status">Memuat sesi…</p>;
  if (!auth.userId)
    return (
      <div className="social-card">
        <h1>Arsip Wrapped pribadi</h1>
        <button
          className="profile-button"
          onClick={() => auth.openLoginPrompt()}
        >
          Masuk
        </button>
      </div>
    );
  if (data && month) return render(data);
  return (
    <section className="wrapped-experience social-archive-page">
      <Link href="/wrapped">← Wrapped</Link>
      <h1 className="text-3xl font-bold">Arsip bulananmu</h1>
      <p className="text-sm opacity-70">
        Snapshot privat disimpan di Supabase setelah bulan selesai. Ringkasan
        yang sudah diarsipkan tidak berubah saat riwayat personalisasi bergeser.
        Maksimal 60 bulan; hapus hanya dengan konfirmasi.
      </p>
      <button
        className="profile-button"
        disabled={busy}
        onClick={() => void save()}
      >
        {busy ? "Menyimpan…" : "Simpan bulan lalu"}
      </button>
      {loading && <p role="status">Memuat arsip…</p>}
      {error && <p role="alert">{error}</p>}
      <div className="social-archive-list">
        {list.map((item) => (
          <div key={item.month}>
            <Link href={`/wrapped?archive=1&month=${item.month}`}>
              {wrappedMonth(new Date(`${item.month}-15T12:00:00Z`)).label} →
            </Link>
            <button
              className="profile-button"
              onClick={() => setRemove(item.month)}
            >
              Hapus arsip {item.month}
            </button>
          </div>
        ))}
      </div>
      {!loading && !list.length && !error && (
        <p>
          Belum ada arsip tersimpan. Bulan lama yang tidak lagi memiliki
          aktivitas tercatat tidak dapat direkonstruksi.
        </p>
      )}
      {list.length >= 2 && (
        <button
          className="profile-button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const rows = await Promise.all(
                list
                  .slice(0, 2)
                  .map((item) =>
                    musicRpc<Archive>(
                      "archive_get",
                      { month: item.month },
                      auth.userId,
                    ),
                  ),
              );
              setCompare(rows.map(parseArchive));
            } catch (e) {
              setError(
                e instanceof Error ? e.message : "Perbandingan belum tersedia.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          Bandingkan dua arsip terbaru
        </button>
      )}
      {compare.length === 2 && (
        <div className="social-card">
          <h2 className="font-bold">Perjalanan musikmu</h2>
          {compare.map((d) => (
            <p key={d.month.key}>
              {d.month.label}: {d.minutes} menit tercatat · artis teratas{" "}
              {d.artists[0]?.name || "—"}
            </p>
          ))}
          <p>
            Selisih: {compare[0].minutes - compare[1].minutes > 0 ? "+" : ""}
            {compare[0].minutes - compare[1].minutes} menit tercatat. Cakupan
            aktivitas yang tersimpan tiap bulan bisa berbeda.
          </p>
          <p>
            Artis baru di lima teratas:{" "}
            {compare[0].artists
              .filter((a) => !compare[1].artists.some((b) => b.name === a.name))
              .map((a) => a.name)
              .join(", ") || "Tidak ada"}
          </p>
          <p>
            Lagu baru di lima teratas:{" "}
            {compare[0].songs
              .filter(
                (a) =>
                  !compare[1].songs.some(
                    (b) => b.track.videoId === a.track.videoId,
                  ),
              )
              .map((a) => a.track.title)
              .join(", ") || "Tidak ada"}
          </p>
        </div>
      )}
      {remove && (
        <div className="social-card" role="alert">
          <p>
            Hapus arsip {remove} permanen? Riwayat asli tidak dihapus, tetapi
            snapshot mungkin tidak dapat dibuat ulang.
          </p>
          <button
            className="profile-button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await musicRpc(
                  "archive_delete",
                  { month: remove },
                  auth.userId,
                );
                setRemove(null);
                setCompare([]);
                await load();
              } catch (e) {
                setError(
                  e instanceof Error ? e.message : "Arsip belum terhapus.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            Konfirmasi hapus arsip
          </button>
          <button className="profile-button" onClick={() => setRemove(null)}>
            Batal
          </button>
        </div>
      )}
    </section>
  );
}
