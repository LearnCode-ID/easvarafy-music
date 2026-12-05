"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "./auth/AuthProvider";
import { useMusic } from "./MusicProvider";
import { ProfileAvatar } from "./ProfileAvatar";
import { ArtworkImage } from "./ArtworkImage";
import { PlaylistArtwork } from "./PlaylistArtwork";
import { TrackContextMenu } from "./TrackContextMenu";
import { Heart, Radio } from "./icons";
import { wrappedMonth } from "@/lib/wrapped/model";
import type { Track } from "@/lib/metrolist/types";
export function HomeOverview({ tracks }: { tracks: Track[] }) {
  const auth = useAuth();
  const router = useRouter();
  const {
    playlists,
    likedTracks,
    history,
    playTrack,
    setActiveTab,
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
      <div className="home-ref-chips" aria-label="Pilihan beranda">
        <button
          className="home-avatar"
          onClick={() => setActiveTab("profile")}
          aria-label="Buka Profil"
        >
          <ProfileAvatar
            reference={auth.profile?.avatar_url || null}
            name={auth.profile?.name || "Profil"}
            className="w-full h-full rounded-full"
          />
        </button>
        <span aria-current="page">Semua</span>
        <Link href="/wrapped">Wrapped</Link>
        <a href="#home-music">Musik</a>
        <Link href="/party">
          Dengar Bersama <b className="feature-new">NEW</b>
        </Link>
      </div>
      <p className="home-ref-tagline">
        Musik pilihan, untuk setiap sisi harimu.
      </p>
      <div className="home-shortcuts" aria-label="Pintasan musik">
        <button
          onClick={() => router.push("/library?tab=liked")}
          aria-label="Buka lagu yang disukai"
        >
          <span className="home-liked-art">
            <Heart size={25} />
          </span>
          <strong>
            Lagu yang Disukai<small>{likedTracks.length} lagu</small>
          </strong>
        </button>
        {tiles.map((p) => (
          <button
            key={p.id}
            onClick={() => openDetail({ kind: "user-playlist", id: p.id })}
          >
            <span className="home-shortcut-art">
              <PlaylistArtwork playlist={p} />
            </span>
            <strong>{p.name}</strong>
          </button>
        ))}
        {fillers.map((t) => (
          <button key={t.videoId} onClick={() => playTrack(t, tracks)}>
            <ArtworkImage
              src={t.thumbnail}
              alt=""
              className="home-shortcut-art"
            />
            <strong>{t.title}</strong>
          </button>
        ))}
      </div>
      <section className="home-wrapped-shelf" aria-label="Wrapped bulananmu">
        <header>
          <span className="home-wrapped-mark">W</span>
          <div>
            <small>Cerita musik yang tersimpan</small>
            <h2>Wrapped {wrappedMonth(new Date(), true).label}</h2>
          </div>
        </header>
        <div className="home-story-cards">
          <Link href="/wrapped">
            <div className="home-story-art story-violet">
              <small>EASVARAFY / WRAPPED</small>
              <strong>Story-mu</strong>
              <span>Putar kembali ceritamu ↗</span>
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
        </div>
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
