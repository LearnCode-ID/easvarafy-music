"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMusic } from "./MusicProvider";
import { HomeScrollRail } from "./HomeScrollRail";
import { ArtworkImage } from "./ArtworkImage";
import { PlaylistArtwork } from "./PlaylistArtwork";
import { TrackContextMenu } from "./TrackContextMenu";
import { Heart, Radio } from "./icons";
import { wrappedMonth } from "@/lib/wrapped/model";
import type { Track } from "@/lib/metrolist/types";
export function HomeOverview({
  tracks,
  loading = false,
  catalogError = false,
  onRetry,
}: {
  tracks: Track[];
  loading?: boolean;
  catalogError?: boolean;
  onRetry?: () => void;
}) {
  const router = useRouter();
  const {
    playlists,
    likedTracks,
    history,
    playTrack,
    libraryLoading,
    openDetail,
  } = useMusic();
  const recent = [...history]
    .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt)
    .slice(0, 10);
  const frequent = [...history]
    .sort((a, b) => b.playCount - a.playCount)
    .slice(0, 3);
  const tiles = playlists.slice(0, 7);
  const fillers = tracks
    .filter((t) => !tiles.some((p) => p.tracks[0]?.videoId === t.videoId))
    .slice(0, Math.max(0, 7 - tiles.length));
  return (
    <>
      <HomeScrollRail
        className="home-ref-chips"
        label="Pilihan beranda, geser untuk melihat lainnya"
      >
        <Link href="/" aria-current="page">
          Semua
        </Link>
        <Link href="/wrapped">Wrapped</Link>
        <a href="#home-music">Musik</a>
        <Link href="/party">
          Dengar Bersama <b className="feature-new">NEW</b>
        </Link>
      </HomeScrollRail>
      <p className="home-ref-tagline">
        Musik pilihan, untuk setiap sisi harimu.
      </p>
      {loading || (libraryLoading && !tiles.length && !likedTracks.length) ? (
        <HomeShortcutSkeleton />
      ) : (
        <>
          <div
            className="home-shortcuts"
            role="group"
            aria-label="Pintasan musik"
          >
            <button
              type="button"
              onClick={() => router.push("/library?tab=liked")}
              aria-label="Buka lagu yang disukai"
            >
              <span className="home-liked-art">
                <Heart size={25} aria-hidden="true" />
              </span>
              <span className="home-shortcut-copy">
                <strong title="Lagu yang Disukai">Lagu yang Disukai</strong>
                <small>{likedTracks.length} lagu</small>
              </span>
            </button>
            {tiles.map((p) => (
              <button
                type="button"
                key={p.id}
                onClick={() => openDetail({ kind: "user-playlist", id: p.id })}
              >
                <span className="home-shortcut-art">
                  <PlaylistArtwork playlist={p} />
                </span>
                <span className="home-shortcut-copy">
                  <strong title={p.name}>{p.name}</strong>
                  <small>{p.tracks.length} lagu</small>
                </span>
              </button>
            ))}
            {fillers.map((t) => (
              <button
                type="button"
                key={t.videoId}
                onClick={() => playTrack(t, tracks)}
              >
                <ArtworkImage
                  src={t.thumbnail}
                  alt=""
                  className="home-shortcut-art"
                />
                <span className="home-shortcut-copy">
                  <strong title={t.title}>{t.title}</strong>
                  <small title={t.artist}>{t.artist}</small>
                </span>
              </button>
            ))}
          </div>
          {!tiles.length && !fillers.length && !likedTracks.length && (
            <p className="home-overview-message" role="status">
              Belum ada pintasan musik. Playlist dan lagu yang kamu putar akan
              tampil di sini. <Link href="/search">Cari musik</Link>
            </p>
          )}
        </>
      )}
      {catalogError && (
        <div className="home-overview-message home-overview-error" role="alert">
          <p>
            Musik beranda belum dapat dimuat. Koleksi dan Wrapped tetap bisa
            dibuka.
          </p>
          {onRetry && (
            <button type="button" onClick={onRetry}>
              Coba lagi
            </button>
          )}
        </div>
      )}
      <section className="home-wrapped-shelf" aria-label="Wrapped bulananmu">
        <header>
          <span className="home-wrapped-mark">W</span>
          <div>
            <small>Cerita musik yang tersimpan</small>
            <h2>Wrapped {wrappedMonth(new Date(), true).label}</h2>
          </div>
        </header>
        {loading ? (
          <HomeWrappedSkeleton />
        ) : (
          <HomeScrollRail
            className="home-story-cards"
            label="Kartu Wrapped, geser untuk melihat lainnya"
            pages={["Story-mu", "Lagu teratasmu", "Arsip-mu"]}
          >
            <Link href="/wrapped">
              <div className="home-story-art story-violet">
                <small>EASVARAFY / WRAPPED</small>
                <strong>Story-mu</strong>
                <span className="home-story-cta">
                  Putar kembali ceritamu <span aria-hidden="true">↗</span>
                </span>
              </div>
              <p>Lihat sorotan Wrapped bulananmu.</p>
            </Link>
            <Link href="/wrapped?story=1">
              <div className="home-story-art story-peach">
                <small>SETIAP PUTARAN PUNYA CERITA</small>
                <strong>
                  Lagu
                  <br />
                  teratasmu
                </strong>
                <span>{wrappedMonth(new Date(), true).label}</span>
              </div>
              <p>Lagu dan artis dari aktivitas yang tercatat.</p>
            </Link>
            <Link href="/wrapped?archive=1">
              <div className="home-story-art story-mint">
                <small>SIMPAN SETIAP BAB</small>
                <strong>Arsip-mu</strong>
                <span>Dari bulan ke bulan ↗</span>
              </div>
              <p>Buka kembali perjalanan musikmu.</p>
            </Link>
          </HomeScrollRail>
        )}
      </section>
      {!!frequent.length && (
        <section className="home-recent-list">
          <h2>Sering kamu putar baru-baru ini</h2>
          {frequent.map(({ track }) => (
            <div key={track.videoId}>
              <button
                onClick={() =>
                  playTrack(
                    track,
                    frequent.map((e) => e.track)
                  )
                }
              >
                <ArtworkImage
                  src={track.thumbnail}
                  alt=""
                  className="home-recent-art"
                />
                <span>
                  <strong>{track.title}</strong>
                  <small>{track.artist}</small>
                </span>
              </button>
              <TrackContextMenu track={track} popup />
            </div>
          ))}
        </section>
      )}
      {!!recent.length && (
        <section>
          <div className="home-section-heading">
            <h2>Baru diputar</h2>
            <Link href="/library?tab=history">Tampilkan semua</Link>
          </div>
          <div className="home-recent-cards">
            {recent.map(({ track }) => (
              <button
                key={track.videoId}
                onClick={() =>
                  playTrack(
                    track,
                    recent.map((e) => e.track)
                  )
                }
              >
                <ArtworkImage
                  src={track.thumbnail}
                  alt=""
                  className="aspect-square w-full rounded-xl"
                />
                <strong>{track.title}</strong>
                <small>{track.artist}</small>
              </button>
            ))}
          </div>
        </section>
      )}
      <Link href="/party" className="home-party-link">
        <Radio size={22} />
        <span>
          Dengar Bersama <b className="feature-new">NEW</b>
          <small>Satu ruang, satu antrean, teman-temanmu.</small>
        </span>
      </Link>
    </>
  );
}

function HomeShortcutSkeleton() {
  return (
    <div role="status" aria-label="Memuat pintasan musik" aria-busy="true">
      <span className="sr-only">Memuat pintasan musik…</span>
      <div
        className="home-shortcuts home-shortcuts-skeleton"
        aria-hidden="true"
      >
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="skeleton-block" />
        ))}
      </div>
    </div>
  );
}
function HomeWrappedSkeleton() {
  return (
    <div role="status" aria-label="Memuat kartu Wrapped" aria-busy="true">
      <span className="sr-only">Menyiapkan kartu Wrapped…</span>
      <div className="home-story-skeleton" aria-hidden="true">
        {[0, 1].map((i) => (
          <div key={i}>
            <div className="skeleton-block home-story-art" />
            <div className="skeleton-block h-10 mt-3 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}
