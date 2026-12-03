"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "./auth/AuthProvider";
import { useMusic, usePlaybackProgress } from "./MusicProvider";
import { SocialTrackPicker } from "./SocialTrackPicker";
import {
  musicRpc,
  musicInvite,
  shareMusicUrl,
  UUID,
  INVITE,
} from "@/lib/socialMusic/client";
import { partyPosition, type PartyRoom } from "@/lib/socialMusic/party";

export function ListeningParty() {
  const auth = useAuth();
  const query = useSearchParams();
  return (
    <PartyContent
      key={`${auth.userId}:${query.toString()}`}
      id={query.get("id") || ""}
      code={query.get("code") || ""}
    />
  );
}
function PartyContent({ id, code }: { id: string; code: string }) {
  const auth = useAuth();
  const router = useRouter();
  const { queueState, currentTrack } = useMusic();
  const [room, setRoom] = useState<PartyRoom | null>(null);
  const [rooms, setRooms] = useState<
    { id: string; title: string; host_id: string }[]
  >([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [following, setFollowing] = useState(false);
  const [invite, setInvite] = useState("");
  const [title, setTitle] = useState("Dengar bareng");
  const [confirm, setConfirm] = useState(false);
  const alive = useRef(true);
  const request = useRef(0);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const load = useCallback(async () => {
    const seq = ++request.current;
    try {
      if (id) {
        const d = await musicRpc<PartyRoom>("party_get", { id }, auth.userId);
        if (alive.current && seq === request.current) {
          setRoom({ ...d, receivedAt: performance.now() });
          setError("");
        }
      } else {
        const d = await musicRpc<typeof rooms>("party_list", {}, auth.userId);
        if (alive.current && seq === request.current) setRooms(d);
      }
    } catch (e) {
      if (alive.current && seq === request.current) {
        setError(e instanceof Error ? e.message : "Ruang belum termuat.");
        setFollowing(false);
        setRoom(null);
      }
    }
  }, [id, auth.userId]);
  const valid = (!id || UUID.test(id)) && (!code || INVITE.test(code));
  useEffect(() => {
    if (!auth.ready || !auth.userId || !valid || code) return;
    const timer = setTimeout(() => void load(), 0);
    const refresh = () => {
      if (!document.hidden) void load();
    };
    const interval = setInterval(refresh, id ? 3000 : 20000);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [auth.ready, auth.userId, valid, code, id, load]);
  const action = async (kind: string, data: Record<string, unknown> = {}) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await musicRpc<{ id?: string; code?: string }>(
        kind,
        { id, ...data },
        auth.userId,
      );
      if (!alive.current) return;
      if ((kind === "party_create" || kind === "party_join") && result.id) {
        router.replace(`/party?id=${result.id}`);
        return;
      }
      if (result.code) setInvite(musicInvite("/party", { code: result.code }));
      if (kind === "party_kick") setInvite("");
      await load();
    } catch (e) {
      if (alive.current)
        setError(e instanceof Error ? e.message : "Perubahan belum tersimpan.");
    } finally {
      if (alive.current) setBusy(false);
    }
  };
  if (!valid) return <p role="alert">Tautan ruang tidak valid.</p>;
  if (!auth.ready) return <p role="status">Memuat sesi…</p>;
  if (!auth.userId)
    return (
      <section className="social-card space-y-3">
        <h1>
          Listening Party <span className="feature-new">NEW</span>
        </h1>
        <p>Masuk untuk membuat ruang atau menerima undangan teman.</p>
        <button
          className="profile-button"
          onClick={() => auth.openLoginPrompt()}
        >
          Masuk
        </button>
      </section>
    );
  const host = room?.host_id === auth.userId;
  const ended =
    !!room &&
    (room.ended || Date.parse(room.expires_at) <= Date.parse(room.server_now));
  return (
    <section className="space-y-5">
      <Link href="/">← Home</Link>
      <h1 className="text-3xl font-bold">
        {room?.title || "Listening Party"}{" "}
        <span className="feature-new">NEW</span>
      </h1>
      <p className="text-sm opacity-60">
        Ruang privat · hingga 25 anggota · 24 jam.
      </p>
      {error && <p role="alert">{error}</p>}
      {code ? (
        <div className="social-card space-y-3">
          <p>
            Bergabung akan memperlihatkan namamu kepada anggota ruang. Musik
            tidak diputar sebelum kamu memilih ikuti pemutaran.
          </p>
          <button
            className="profile-button"
            disabled={busy}
            onClick={() => void action("party_join", { code })}
          >
            Terima undangan ruang
          </button>
        </div>
      ) : !id ? (
        <>
          <div className="social-card space-y-3">
            <label>
              Nama ruang
              <input
                className="profile-input w-full"
                value={title}
                maxLength={80}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <button
              className="profile-button"
              disabled={busy}
              onClick={() =>
                void action("party_create", {
                  title,
                  queue: (queueState.queue.length
                    ? queueState.queue
                    : currentTrack
                      ? [currentTrack]
                      : []
                  ).slice(0, 100),
                })
              }
            >
              Buat ruang dari antrean saya
            </button>
          </div>
          <h2 className="font-bold">Ruang yang kamu ikuti</h2>
          {rooms.map((r) => (
            <Link className="social-link" href={`/party?id=${r.id}`} key={r.id}>
              {r.title} →
            </Link>
          ))}
        </>
      ) : !room ? (
        <button className="profile-button" onClick={() => void load()}>
          Coba muat ruang
        </button>
      ) : (
        <>
          <div className="social-card space-y-3">
            <p>
              {room.members.length} anggota · {room.queue.length} lagu ·{" "}
              {host ? "Kamu adalah host" : "Kontrol pemutaran oleh host"}
            </p>
            {ended ? (
              <p role="status">
                Ruang sudah berakhir. Sinkronisasi dihentikan.
              </p>
            ) : (
              <button
                className="profile-button"
                onClick={() => setFollowing((v) => !v)}
              >
                {following
                  ? "Berhenti mengikuti pemutaran"
                  : "Ikuti pemutaran ruang"}
              </button>
            )}
            <details className="text-xs opacity-60">
              <summary>Tentang sinkronisasi</summary>
              <p className="mt-2">
                Tetap di halaman ini untuk sinkronisasi perkiraan setiap 3
                detik. Keterlambatan audio antarperangkat tetap mungkin terjadi.
                Kontrol player biasa bersifat lokal; host memakai kontrol ruang.
                Mengikuti ruang mengganti antrean lokal dengan lagu host.
                Unduhan tidak dihapus.
              </p>
            </details>
          </div>
          {host && !ended && (
            <PartyHostClock
              room={room}
              onControl={(index, playing, position) =>
                action("party_control", {
                  revision: room.revision,
                  index,
                  playing,
                  position,
                })
              }
            />
          )}
          {following && !ended && <PartySync room={room} />}
          {host && !ended && (
            <div className="social-card space-y-3">
              <h2 className="font-bold">Kontrol host</h2>
              <div className="flex flex-wrap gap-2">
                <button
                  className="profile-button"
                  disabled={busy || !room.queue.length}
                  onClick={() =>
                    void action("party_control", {
                      revision: room.revision,
                      index: Math.max(0, room.track_index - 1),
                      playing: true,
                      position: 0,
                    })
                  }
                >
                  Sebelumnya
                </button>
                <button
                  className="profile-button"
                  disabled={busy || !room.queue.length}
                  onClick={() =>
                    void action("party_control", {
                      revision: room.revision,
                      index: room.track_index,
                      playing: !room.playing,
                      position: partyPosition(room),
                    })
                  }
                >
                  {room.playing ? "Jeda ruang" : "Putar ruang"}
                </button>
                <button
                  className="profile-button"
                  disabled={busy || room.track_index >= room.queue.length - 1}
                  onClick={() =>
                    void action("party_control", {
                      revision: room.revision,
                      index: room.track_index + 1,
                      playing: true,
                      position: 0,
                    })
                  }
                >
                  Berikutnya
                </button>
              </div>
              <button
                className="profile-button"
                disabled={busy}
                onClick={() => void action("party_invite")}
              >
                Buat / perbarui undangan
              </button>
              {invite && (
                <>
                  <input
                    className="profile-input w-full"
                    readOnly
                    aria-label="Tautan Listening Party"
                    value={invite}
                  />
                  <button
                    className="profile-button"
                    onClick={() =>
                      void shareMusicUrl(invite).catch((e) => {
                        if (e.name !== "AbortError")
                          setError("Undangan belum dibagikan.");
                      })
                    }
                  >
                    Bagikan undangan ruang
                  </button>
                </>
              )}
            </div>
          )}
          <div className="social-track-list">
            {room.queue.map((track, i) => (
              <div
                key={track.videoId + i}
                aria-current={i === room.track_index ? "true" : undefined}
              >
                <span>
                  {i + 1}. {track.title}
                  <small>
                    {track.artist}
                    {i === room.track_index ? " · dipilih host" : ""}
                  </small>
                </span>
              </div>
            ))}
          </div>
          {!ended && (
            <>
              <h2 className="font-bold">Tambah ke antrean bersama</h2>
              <SocialTrackPicker
                busy={busy}
                onAdd={(track) =>
                  void action("party_append", { tracks: [track] })
                }
              />
            </>
          )}
          <details className="social-card">
            <summary>Anggota ruang</summary>
            {room.members.map((member) => (
              <div className="social-member" key={member.id}>
                <span>
                  {member.name}
                  {member.id === room.host_id ? " · host" : ""}
                </span>
                {host && member.id !== auth.userId && !ended && (
                  <button
                    className="profile-button"
                    disabled={busy}
                    onClick={() =>
                      void action("party_kick", { member: member.id })
                    }
                  >
                    Keluarkan
                  </button>
                )}
              </div>
            ))}
          </details>
          <button className="profile-button" onClick={() => setConfirm(true)}>
            {host ? "Akhiri ruang" : "Keluar dari ruang"}
          </button>
          {confirm && (
            <div role="alert" className="social-card space-y-3">
              <p>
                {host
                  ? "Akhiri ruang untuk seluruh anggota?"
                  : "Keluar dan hentikan sinkronisasi ruang?"}
              </p>
              <button
                className="profile-button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await musicRpc("party_leave", { id }, auth.userId);
                    setFollowing(false);
                    router.replace("/party");
                  } catch (e) {
                    setError(
                      e instanceof Error ? e.message : "Belum dapat keluar.",
                    );
                    setBusy(false);
                  }
                }}
              >
                Konfirmasi keluar
              </button>
              <button
                className="profile-button"
                onClick={() => setConfirm(false)}
              >
                Batal
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
function PartySync({ room }: { room: PartyRoom }) {
  const { currentTrack, playTrack, play, pause, seekTo, isPlaying } =
    useMusic();
  const position = usePlaybackProgress();
  const state = useRef({
    currentTrack,
    playTrack,
    play,
    pause,
    seekTo,
    isPlaying,
    position,
  });
  useEffect(() => {
    state.current = {
      currentTrack,
      playTrack,
      play,
      pause,
      seekTo,
      isPlaying,
      position,
    };
  });
  const pendingSeek = useRef<number | null>(null);
  const lastTrack = useRef("");
  useEffect(
    () => () => {
      if (state.current.currentTrack?.videoId === lastTrack.current)
        state.current.pause();
    },
    [],
  );

  useEffect(() => {
    const target = room.queue[room.track_index];
    if (!target) return;
    const api = state.current;
    const desired = partyPosition(room);
    // A paused room must not briefly autoplay a newly loaded track. Follow the
    // pause immediately, then defer loading a different track until host Play.
    if (!room.playing) {
      api.pause();
      if (api.currentTrack?.videoId === target.videoId) {
        lastTrack.current = target.videoId;
        if (Math.abs(api.position - desired) > 3) api.seekTo(desired);
      }
      return;
    }
    if (
      lastTrack.current !== target.videoId ||
      api.currentTrack?.videoId !== target.videoId
    ) {
      lastTrack.current = target.videoId;
      api.playTrack(target, [target]);
      pendingSeek.current = desired;
    } else if (Math.abs(api.position - desired) > 3) {
      api.seekTo(Math.max(0, desired));
    }
    if (room.playing && !api.isPlaying) api.play();
    if (!room.playing) api.pause();
  }, [room]);
  useEffect(() => {
    if (
      pendingSeek.current === null ||
      currentTrack?.videoId !== lastTrack.current
    )
      return;
    const target = pendingSeek.current;
    const timer = setTimeout(() => {
      state.current.seekTo(target);
      pendingSeek.current = null;
      if (!room.playing) state.current.pause();
    }, 700);
    return () => clearTimeout(timer);
  }, [currentTrack?.videoId, room.playing]);
  return (
    <p className="text-xs text-[var(--m3-primary)]" role="status">
      Mengikuti host · {room.playing ? "diputar" : "dijeda"} · posisi referensi{" "}
      {Math.floor(partyPosition(room))} dtk
    </p>
  );
}

/** Auto-advance the shared clock even if the host mutes their own participation. */
function PartyHostClock({
  room,
  onControl,
}: {
  room: PartyRoom;
  onControl: (
    index: number,
    playing: boolean,
    position: number,
  ) => Promise<void>;
}) {
  const callback = useRef(onControl);
  useEffect(() => {
    callback.current = onControl;
  }, [onControl]);
  useEffect(() => {
    let pending = false;
    const tick = () => {
      const duration = room.queue[room.track_index]?.duration;
      if (
        !room.playing ||
        !duration ||
        partyPosition(room) < duration ||
        pending
      )
        return;
      pending = true;
      const next = room.track_index + 1;
      void callback.current(
        Math.min(next, room.queue.length - 1),
        next < room.queue.length,
        next < room.queue.length ? 0 : duration,
      );
    };
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [room]);
  return null;
}
