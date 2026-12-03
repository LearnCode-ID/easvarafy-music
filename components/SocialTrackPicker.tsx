"use client";
import { useEffect, useState } from "react";
import { useMusic } from "./MusicProvider";
import { apiUrl } from "@/lib/api/base";
import { cleanTrack } from "@/lib/recommendation/engine";
import type { Track } from "@/lib/metrolist/types";
export function SocialTrackPicker({
  onAdd,
  busy,
}: {
  onAdd: (track: Track) => void;
  busy: boolean;
}) {
  const { likedTracks, history } = useMusic();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Track[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (query.trim().length < 2) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setError("");
      fetch(
        apiUrl(
          `/api/music/search?q=${encodeURIComponent(query.trim())}&type=songs`,
        ),
        { signal: abort.signal },
      )
        .then(async (r) => {
          if (!r.ok) throw new Error("Pencarian belum tersedia");
          const data = await r.json();
          const items = data.tracks || data.results || [];
          if (!Array.isArray(items)) throw new Error("Hasil tidak valid");
          if (!abort.signal.aborted)
            setResults(
              items
                .flatMap((t) => {
                  const clean = cleanTrack(t);
                  return clean ? [clean] : [];
                })
                .slice(0, 20),
            );
        })
        .catch((e) => {
          if (!abort.signal.aborted) setError(e.message);
        })
        .finally(() => {
          if (!abort.signal.aborted) setLoading(false);
        });
    }, 350);
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [query]);
  const local = [
    ...new Map(
      [...likedTracks, ...history.map((e) => e.track)]
        .flatMap((t) => {
          const clean = cleanTrack(t);
          return clean ? [clean] : [];
        })
        .map((t) => [t.videoId, t]),
    ).values(),
  ].slice(0, 20);
  const tracks = query.trim().length >= 2 ? results : local;
  return (
    <div className="space-y-3">
      <input
        className="profile-input w-full"
        aria-label="Cari lagu untuk ditambahkan"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setResults([]);
          setLoading(false);
          setError("");
        }}
        placeholder="Cari judul atau artis…"
      />
      {loading && <p role="status">Mencari…</p>}
      {error && <p role="alert">{error}</p>}
      <div className="social-track-list">
        {tracks.map((t) => (
          <button
            key={t.videoId}
            disabled={busy}
            onClick={() => onAdd(t)}
            aria-label={`Tambahkan ${t.title}`}
          >
            <span>
              {t.title}
              <small>{t.artist}</small>
            </span>
            <strong>＋</strong>
          </button>
        ))}
        {!tracks.length && !loading && (
          <p className="text-sm opacity-60">
            Cari lagu atau putar musik untuk mengisi pilihan di sini.
          </p>
        )}
      </div>
    </div>
  );
}
