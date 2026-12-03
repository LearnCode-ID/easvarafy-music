"use client";
import { useState } from "react";
import { PlaylistActionDialog } from "./PlaylistActionDialog";
import { useMusic } from "./MusicProvider";
import { cleanupPlan, applyCleanup } from "@/lib/socialMusic/cleanup";
import type { UserPlaylist } from "@/lib/metrolist/types";
export function PlaylistCleanup({
  playlist,
  onClose,
}: {
  playlist: UserPlaylist;
  onClose: () => void;
}) {
  const { editPlaylist } = useMusic();
  const [source] = useState(playlist.tracks);
  const [version] = useState(playlist.version);
  const [plan] = useState(() => cleanupPlan(playlist.tracks));
  const [selected, setSelected] = useState(
    () =>
      new Set(plan.filter((p) => p.reason === "duplicate").map((p) => p.index)),
  );
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const changed =
    version !== playlist.version ||
    JSON.stringify(source) !== JSON.stringify(playlist.tracks);
  const save = async () => {
    if (changed || !selected.size || busy) return;
    setBusy(true);
    setError("");
    try {
      const saved = await editPlaylist(playlist.id, {
        tracks: applyCleanup(source, plan, selected),
      });
      if (saved) onClose();
      else
        setError(
          "Belum tersimpan. Playlist tidak diubah di perangkat ini. Muat ulang bila terjadi konflik.",
        );
    } catch {
      setError("Gagal menyimpan. Coba lagi.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <PlaylistActionDialog
      title="Rapikan playlist"
      appearance="playlist-sheet"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <p className="text-sm opacity-70">
        Duplikat memakai ID lagu yang sama. Status tidak tersedia hanya
        berdasarkan metadata yang sudah diketahui, bukan tebakan judul atau
        kegagalan jaringan.
      </p>
      {changed ? (
        <p role="alert">
          Playlist berubah. Tutup lalu analisis ulang agar lagu yang salah tidak
          terhapus.
        </p>
      ) : !plan.length ? (
        <p>Tidak ada duplikat atau lagu yang ditandai tidak tersedia.</p>
      ) : confirm ? (
        <>
          <p>
            Hapus <strong>{selected.size} entri</strong>?{" "}
            {source.length - selected.size} lagu akan tetap ada. Salinan yang
            tidak dipilih tetap dipertahankan.
          </p>
          <button
            className="profile-button"
            disabled={busy}
            onClick={() => void save()}
          >
            {busy ? "Menyimpan…" : `Konfirmasi hapus ${selected.size} entri`}
          </button>
          <button
            className="profile-button"
            disabled={busy}
            onClick={() => setConfirm(false)}
          >
            Kembali ke pratinjau
          </button>
        </>
      ) : (
        <>
          <div className="social-track-list">
            {plan.map((item) => (
              <label key={item.index}>
                <input
                  type="checkbox"
                  checked={selected.has(item.index)}
                  onChange={() =>
                    setSelected((old) => {
                      const next = new Set(old);
                      if (next.has(item.index)) next.delete(item.index);
                      else next.add(item.index);
                      return next;
                    })
                  }
                />
                <span>
                  {item.track.title}
                  <small>
                    {item.reason === "duplicate"
                      ? "Salinan duplikat"
                      : "Ditandai tidak tersedia"}{" "}
                    · posisi {item.index + 1}
                  </small>
                </span>
              </label>
            ))}
          </div>
          <button
            className="profile-button"
            disabled={!selected.size || busy}
            onClick={() => setConfirm(true)}
          >
            Tinjau {selected.size} entri yang dipilih
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </PlaylistActionDialog>
  );
}
