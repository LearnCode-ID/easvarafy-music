"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "./auth/AuthProvider";
import { useMusic, usePlaybackProgress } from "./MusicProvider";
import { PlaylistActionDialog } from "./PlaylistActionDialog";
import { SocialTrackPicker } from "./SocialTrackPicker";
import { PartyQr, PartyScanner } from "./PartyQr";
import {
  ArrowLeft,
  Camera,
  ChevronRight,
  Copy,
  Link2,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Radio,
  Share2,
  Shuffle,
  SkipForward,
  Users,
  LogOut,
} from "./icons";
import {
  musicRpc,
  musicInvite,
  shareMusicUrl,
  UUID,
  INVITE,
} from "@/lib/socialMusic/client";
import { parsePartyInvite, formatPartyCode } from "@/lib/socialMusic/invites";
import { publicProfileUrl } from "@/lib/social/profilePage";
import { partyPosition, type PartyRoom } from "@/lib/socialMusic/party";
export function ListeningParty() {
  const auth = useAuth();
  const query = useSearchParams();
  return (
    <PartyContent
      key={`${auth.userId}:${query.toString()}`}
      id={query.get("id") || ""}
      code={query.get("code") || ""}
      shortCode={query.get("invite") || ""}
    />
  );
}
function PartyContent({
  id,
  code,
  shortCode,
}: {
  id: string;
  code: string;
  shortCode: string;
}) {
  const auth = useAuth();
  const router = useRouter();
  const { queueState, currentTrack, createPlaylist, showToast } = useMusic();
  const [room, setRoom] = useState<PartyRoom | null>(null);
  const [rooms, setRooms] = useState<
    { id: string; title: string; host_id: string }[]
  >([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [following, setFollowing] = useState(false);
  const [invite, setInvite] = useState("");
  const [humanCode, setHumanCode] = useState("");
  const [notice, setNotice] = useState("");
  const [title, setTitle] = useState("Dengar Bersama");
  const [sheet, setSheet] = useState<
    "create" | "join" | "menu" | "invite" | "members" | "leave" | "add" | null
  >(null);
  const [input, setInput] = useState("");
  const [scan, setScan] = useState(false);
  const [candidate, setCandidate] = useState<{
    kind: "link" | "short";
    code: string;
  } | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const alive = useRef(true);
  const request = useRef(0);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const valid =
    (!id || UUID.test(id)) &&
    (!code || INVITE.test(code)) &&
    (!shortCode || /^[a-f0-9]{16}$/i.test(shortCode));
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
    } finally {
      if (alive.current && seq === request.current) setLoading(false);
    }
  }, [id, auth.userId]);
  useEffect(() => {
    if (!auth.ready || !auth.userId || !valid || code || shortCode) return;
    const t = setTimeout(() => void load(), 0);
    const refresh = () => {
      if (!document.hidden) void load();
    };
    const interval = setInterval(refresh, id ? 3000 : 20000);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(t);
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [auth.ready, auth.userId, valid, id, code, shortCode, load]);
  const action = async (kind: string, data: Record<string, unknown> = {}) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await musicRpc<{ id?: string; code?: string }>(
        kind,
        { id, ...data },
        auth.userId
      );
      if (!alive.current) return;
      if ((kind === "party_create" || kind === "party_join") && result.id) {
        router.replace(`/party?id=${result.id}`);
        return;
      }
      if (result.code) setInvite(musicInvite("/party", { code: result.code }));
      if (kind === "party_kick") {
        setInvite("");
        setHumanCode("");
        setTarget(null);
      }
      await load();
    } catch (e) {
      if (alive.current)
        setError(e instanceof Error ? e.message : "Perubahan belum tersimpan.");
    } finally {
      if (alive.current) setBusy(false);
    }
  };
  const control = (index: number, playing: boolean, position: number) =>
    action("party_control", {
      revision: room?.revision,
      index,
      playing,
      position,
    });
  const openInvite = async (force = false) => {
    setSheet("invite");
    setNotice("");
    if ((invite && !force) || busy) return;
    setBusy(true);
    try {
      const d = await musicRpc<{ code: string }>(
        "party_invite",
        { id },
        auth.userId
      );
      if (!alive.current) return;
      setInvite(musicInvite("/party", { code: d.code }));
      setHumanCode("");
      try {
        const short = await musicRpc<{ code?: string; error?: string }>(
          "issue",
          { id },
          auth.userId,
          "party_invitation"
        );
        if (alive.current) {
          if (short.code) setHumanCode(short.code);
          else setNotice(short.error || "Gunakan QR atau tautan.");
        }
      } catch {
        if (alive.current)
          setNotice(
            "Kode ringkas belum tersedia. QR dan tautan tetap dapat dipakai."
          );
      }
    } catch (e) {
      if (alive.current)
        setError(e instanceof Error ? e.message : "Undangan belum termuat.");
    } finally {
      if (alive.current) setBusy(false);
    }
  };
  const detect = (value: string) => {
    let found = null;
    try {
      found = parsePartyInvite(value, publicProfileUrl(""));
    } catch {
      /* configuration error reported below */
    }
    if (!found) return false;
    setCandidate(found);
    setInput(value);
    setScan(false);
    setNotice("Undangan terbaca. Konfirmasi untuk bergabung.");
    return true;
  };
  const join = async (value: { kind: "short" | "link"; code: string }) => {
    if (busy) return;
    if (value.kind === "link") {
      await action("party_join", { code: value.code });
      return;
    }
    setBusy(true);
    setError("");
    try {
      const d = await musicRpc<{ id?: string; error?: string }>(
        "join",
        { code: value.code },
        auth.userId,
        "party_invitation"
      );
      if (d.error) throw new Error(d.error);
      if (d.id && alive.current) router.replace(`/party?id=${d.id}`);
    } catch (e) {
      if (alive.current)
        setError(e instanceof Error ? e.message : "Belum dapat bergabung.");
    } finally {
      if (alive.current) setBusy(false);
    }
  };
  if (!valid) return <p role="alert">Tautan ruang tidak valid.</p>;
  if (!auth.ready) return <p role="status">Memuat sesi…</p>;
  if (!auth.userId)
    return (
      <section className="party-page">
        <h1>
          Dengar Bersama <b className="feature-new">NEW</b>
        </h1>
        <p>Masuk untuk membuat ruang atau menerima undangan.</p>
        <button
          className="party-primary"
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
  const others = room?.members.filter((m) => m.id !== room.host_id) || [];
  const invitation =
    candidate ||
    (code
      ? { kind: "link" as const, code }
      : shortCode
      ? { kind: "short" as const, code: shortCode }
      : null);
  const inviteUrl = humanCode
    ? musicInvite("/party", { invite: humanCode })
    : invite;
  const share = async () => {
    try {
      await shareMusicUrl(inviteUrl);
      if (!navigator.share) setNotice("Tautan disalin.");
    } catch (e) {
      if (e instanceof Error && e.name !== "AbortError")
        setNotice("Belum dapat berbagi. Salin tautan di bawah.");
    }
  };
  return (
    <section className="party-page" data-testid="listening-party">
      <header className="party-top">
        <Link href={id ? "/party" : "/profile"} aria-label="Kembali">
          <ArrowLeft />
        </Link>
        <h1>
          {id ? (
            ""
          ) : (
            <>
              Dengar Bersama <b className="feature-new">NEW</b>
            </>
          )}
        </h1>
      </header>
      {error && (
        <div role="alert" className="party-alert">
          {error}
          <button onClick={() => void load()}>Coba lagi</button>
        </div>
      )}
      {code || shortCode ? (
        <div className="party-accept">
          <PartyCover name={auth.profile?.name || "Kamu"} joined={false} />
          <h2>Undangan Dengar Bersama</h2>
          <p>
            Namamu terlihat oleh anggota. Bergabung tidak langsung memutar
            musik.
          </p>
          <button
            className="party-primary"
            disabled={busy}
            onClick={() => invitation && void join(invitation)}
          >
            Terima undangan ruang
          </button>
        </div>
      ) : !id ? (
        <>
          <div className="party-hub-actions">
            <button
              className="party-primary"
              onClick={() => setSheet("create")}
            >
              <Plus /> Buat Dengar Bersama
            </button>
            <button
              className="party-secondary"
              onClick={() => {
                setSheet("join");
                setNotice("");
              }}
            >
              <Camera /> Gabung dengan kode / QR
            </button>
          </div>
          <div className="party-room-list">
            {loading ? (
              <p role="status">Memuat ruang…</p>
            ) : rooms.length ? (
              rooms.map((r) => (
                <Link href={`/party?id=${r.id}`} key={r.id}>
                  <span className="party-room-icon">
                    <Radio />
                  </span>
                  <span>
                    <strong>{r.title}</strong>
                    <small>
                      {r.host_id === auth.userId
                        ? "Ruang yang kamu buat"
                        : "Ruang yang kamu ikuti"}
                    </small>
                  </span>
                  <ChevronRight />
                </Link>
              ))
            ) : (
              <div className="party-empty">
                <Radio size={30} />
                <p>Musik lebih seru bersama.</p>
                <small>Buat ruang privat atau pindai undangan teman.</small>
              </div>
            )}
          </div>
        </>
      ) : !room ? (
        <div className="party-empty">
          <p>{loading ? "Memuat ruang…" : "Ruang belum dapat ditampilkan."}</p>
          <button className="party-secondary" onClick={() => void load()}>
            Muat ulang ruang
          </button>
        </div>
      ) : (
        <>
          <div className="party-detail-hero">
            <PartyCover
              name={
                room.members.find((m) => m.id === room.host_id)?.name || "Host"
              }
              joined={others.length > 0}
            />
            <h2>{room.title}</h2>
            <p>
              {room.members
                .map((m) => (m.id === auth.userId ? "Kamu" : m.name))
                .slice(0, 3)
                .join(", ")}
              {room.members.length > 3 ? ` +${room.members.length - 3}` : ""}
            </p>
          </div>
          <div className="party-play-controls">
            <button
              className="party-primary"
              disabled={busy || ended || !room.queue.length}
              onClick={() => {
                if (host) {
                  setFollowing(true);
                  void control(
                    room.track_index,
                    !room.playing,
                    partyPosition(room)
                  );
                } else setFollowing((v) => !v);
              }}
            >
              {following && room.playing ? <Pause /> : <Play />}
              {host
                ? room.playing
                  ? "Jeda"
                  : "Putar"
                : following
                ? "Berhenti mengikuti"
                : "Ikuti pemutaran"}
            </button>
            <button
              className="party-secondary"
              disabled={busy || !host || ended || room.queue.length < 2}
              onClick={() => {
                const options = room.queue
                  .map((_, i) => i)
                  .filter((i) => i !== room.track_index);
                const i = options[Math.floor(Math.random() * options.length)];
                void control(i, true, 0);
              }}
            >
              <Shuffle /> Acak
            </button>
            <button
              className="party-icon-button"
              aria-label="Opsi ruang"
              onClick={() => setSheet("menu")}
            >
              <MoreHorizontal />
            </button>
          </div>
          {ended ? (
            <p role="status" className="party-state">
              Ruang sudah berakhir. Sinkronisasi dihentikan.
            </p>
          ) : (
            <>
              {!others.length && (
                <p className="party-state">Menunggu teman bergabung</p>
              )}
              {host && (
                <button
                  className="party-secondary party-invite-cta"
                  disabled={busy}
                  onClick={() => void openInvite()}
                >
                  <Plus /> Undang teman
                </button>
              )}
              {host && <PartyHostClock room={room} onControl={control} />}
              {following && <PartySync room={room} />}
              <div className="party-session-actions">
                {host && (
                  <button
                    disabled={busy || room.track_index >= room.queue.length - 1}
                    onClick={() => void control(room.track_index + 1, true, 0)}
                  >
                    <SkipForward size={18} /> Berikutnya
                  </button>
                )}
                <button onClick={() => setFollowing((v) => !v)}>
                  {following
                    ? "Berhenti mengikuti pemutaran"
                    : "Ikuti pemutaran ruang"}
                </button>
              </div>
            </>
          )}
          {!!room.queue.length && (
            <section className="party-queue">
              <div className="home-section-heading">
                <h3>
                  Antrean bersama <small>{room.queue.length}</small>
                </h3>
                {!ended && (
                  <button onClick={() => setSheet("add")}>
                    <Plus size={20} /> Tambah
                  </button>
                )}
              </div>
              <div className="social-track-list">
                {room.queue.map((t, i) => (
                  <button
                    key={`${t.videoId}:${i}`}
                    disabled={!host || ended || busy}
                    onClick={() => void control(i, true, 0)}
                    aria-current={room.track_index === i ? "true" : undefined}
                  >
                    <span className="party-track-index">{i + 1}</span>
                    <span>
                      {t.title}
                      <small>{t.artist}</small>
                    </span>
                    {room.track_index === i && <Radio size={16} />}
                  </button>
                ))}
              </div>
            </section>
          )}
          {!room.queue.length && !ended && (
            <button className="party-secondary" onClick={() => setSheet("add")}>
              <Plus /> Tambahkan lagu pertama
            </button>
          )}
          <details className="party-disclosure">
            <summary>Tentang ruang dan sinkronisasi</summary>
            <p>
              {room.members.length}/25 anggota · berlaku 24 jam. Sinkronisasi
              perkiraan setiap 3 detik saat halaman terbuka; buffering dapat
              menyebabkan selisih audio. Kontrol player biasa bersifat lokal.
              Mengikuti ruang mengganti antrean lokal. Unduhan tidak dihapus.
            </p>
          </details>
        </>
      )}
      {sheet && (
        <PlaylistActionDialog
          title={
            sheet === "create"
              ? "Buat Dengar Bersama"
              : sheet === "join"
              ? "Gabung Dengar Bersama"
              : sheet === "invite"
              ? "Undang teman"
              : sheet === "members"
              ? "Anggota ruang"
              : sheet === "leave"
              ? host
                ? "Akhiri ruang?"
                : "Keluar dari ruang?"
              : sheet === "add"
              ? "Tambah lagu"
              : "Opsi ruang"
          }
          appearance="playlist-sheet"
          closeLabel="Tutup panel Dengar Bersama"
          onClose={() => {
            setSheet(null);
            setScan(false);
          }}
        >
          {sheet === "create" && (
            <>
              <label>
                Nama ruang
                <input
                  className="profile-input w-full"
                  maxLength={80}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <p className="text-sm opacity-60">
                Ruang privat hingga 25 anggota. Antrean saat ini dapat
                digunakan; musik tidak otomatis diputar.
              </p>
              <button
                className="party-primary"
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
                {busy ? "Membuat…" : "Buat ruang dari antrean saya"}
              </button>
            </>
          )}
          {sheet === "join" && (
            <>
              <label>
                Kode atau tautan undangan
                <input
                  autoComplete="off"
                  className="profile-input w-full"
                  value={input}
                  placeholder="ABCD 1234 E5F6 7890"
                  onChange={(e) => {
                    setInput(e.target.value);
                    setCandidate(null);
                    setNotice("");
                  }}
                />
              </label>
              <button
                className="party-primary"
                onClick={() => {
                  if (!detect(input))
                    setNotice("Kode atau tautan Easvarafy tidak valid.");
                }}
              >
                Periksa undangan
              </button>
              <button
                className="party-secondary"
                onClick={() => setScan((v) => !v)}
              >
                <Camera /> {scan ? "Tutup pemindai" : "Pindai QR"}
              </button>
              {scan && <PartyScanner onDetected={detect} />}{" "}
              {candidate && (
                <div className="party-alert">
                  <p>
                    Undangan terbaca. Namamu akan terlihat oleh anggota. Musik
                    belum diputar.
                  </p>
                  <button
                    className="party-primary"
                    disabled={busy}
                    onClick={() => void join(candidate)}
                  >
                    Konfirmasi bergabung
                  </button>
                </div>
              )}
            </>
          )}
          {sheet === "invite" && (
            <div className="party-invite-sheet">
              <p>{room?.members.length || 1} dari 25 anggota</p>
              {busy && !invite && <p role="status">Membuat undangan…</p>}
              {humanCode && (
                <strong className="party-human-code">
                  {formatPartyCode(humanCode)}
                </strong>
              )}
              {inviteUrl && (
                <>
                  <PartyQr key={inviteUrl} url={inviteUrl} />
                  <p className="text-xs opacity-60">
                    Undangan privat. Kode ringkas berlaku maksimal 2 jam.
                    Memperbarui tautan membatalkan kode lama.
                  </p>
                  <button
                    className="party-primary"
                    onClick={() => void share()}
                  >
                    <Share2 size={19} /> Bagikan tautan
                  </button>
                  <button
                    className="party-secondary"
                    onClick={() =>
                      void navigator.clipboard
                        .writeText(humanCode || inviteUrl)
                        .then(() =>
                          setNotice(
                            humanCode ? "Kode disalin." : "Tautan disalin."
                          )
                        )
                        .catch(() =>
                          setNotice("Salin manual dari kolom tautan di bawah.")
                        )
                    }
                  >
                    <Copy size={19} />{" "}
                    {humanCode ? "Salin kode" : "Salin tautan"}
                  </button>
                  <input
                    readOnly
                    className="profile-input w-full"
                    aria-label="Tautan Listening Party"
                    value={inviteUrl}
                    onFocus={(e) => e.target.select()}
                  />
                </>
              )}
            </div>
          )}
          {sheet === "menu" && (
            <div className="party-menu">
              {host && !ended && (
                <button onClick={() => void openInvite()}>
                  <Plus />
                  Undang teman
                </button>
              )}
              <button
                disabled={!room?.queue.length || busy}
                onClick={async () => {
                  if (!room || busy) return;
                  setBusy(true);
                  try {
                    const saved = await createPlaylist(
                      room.title,
                      "Dari Dengar Bersama",
                      room.queue
                    );
                    if (saved) {
                      showToast("Playlist tersimpan.");
                      setSheet(null);
                    }
                  } catch (e) {
                    showToast(
                      e instanceof Error
                        ? e.message
                        : "Playlist belum tersimpan."
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Link2 />
                Simpan sebagai playlist
              </button>
              {host && !ended && (
                <button onClick={() => void openInvite()}>
                  <Share2 />
                  Bagikan undangan QR
                </button>
              )}
              <button onClick={() => setSheet("members")}>
                <Users />
                Anggota
              </button>
              {host && !ended && (
                <button
                  disabled={busy}
                  onClick={() => {
                    void openInvite(true);
                  }}
                >
                  <Radio />
                  Perbarui undangan
                </button>
              )}
              <button
                className="party-danger"
                onClick={() => setSheet("leave")}
              >
                <LogOut />
                {host ? "Akhiri ruang" : "Keluar dari ruang"}
              </button>
            </div>
          )}
          {sheet === "members" && (
            <>
              <p className="text-sm opacity-60">
                {room?.members.length || 0} dari 25 anggota
              </p>
              {room?.members.map((m) => (
                <div className="social-member" key={m.id}>
                  <span>
                    {m.name}
                    {m.id === room.host_id ? " · host" : ""}
                  </span>
                  {host && m.id !== auth.userId && !ended && (
                    <button
                      className="profile-button"
                      disabled={busy}
                      onClick={() => setTarget(m.id)}
                    >
                      Keluarkan
                    </button>
                  )}
                </div>
              ))}
              {target && (
                <div role="alert">
                  <p>
                    Keluarkan anggota ini? Semua undangan aktif juga dicabut.
                  </p>
                  <button
                    className="party-secondary"
                    disabled={busy}
                    onClick={() =>
                      void action("party_kick", { member: target })
                    }
                  >
                    Konfirmasi keluarkan
                  </button>
                  <button
                    className="party-secondary"
                    onClick={() => setTarget(null)}
                  >
                    Batal
                  </button>
                </div>
              )}
            </>
          )}
          {sheet === "add" && (
            <SocialTrackPicker
              busy={busy}
              onAdd={(track) =>
                void action("party_append", { tracks: [track] })
              }
            />
          )}
          {sheet === "leave" && (
            <>
              <p>
                {host
                  ? "Akhiri ruang untuk seluruh anggota?"
                  : "Keluar dan hentikan sinkronisasi ruang?"}
              </p>
              <button
                className="party-primary party-danger"
                disabled={busy}
                onClick={async () => {
                  if (busy) return;
                  setBusy(true);
                  try {
                    await musicRpc("party_leave", { id }, auth.userId);
                    if (alive.current) {
                      setFollowing(false);
                      router.replace("/party");
                    }
                  } catch (e) {
                    if (alive.current)
                      setError(
                        e instanceof Error ? e.message : "Belum dapat keluar."
                      );
                  } finally {
                    if (alive.current) setBusy(false);
                  }
                }}
              >
                Konfirmasi keluar
              </button>
            </>
          )}
          {notice && (
            <p role="status" className="party-notice">
              {notice}
            </p>
          )}
          {error && <p role="alert">{error}</p>}
        </PlaylistActionDialog>
      )}
    </section>
  );
}
function PartyCover({ name, joined }: { name: string; joined: boolean }) {
  return (
    <div
      className="party-cover"
      aria-label={joined ? "Teman sudah bergabung" : "Menunggu teman bergabung"}
    >
      <span className="party-cover-avatar">
        {name.slice(0, 1).toUpperCase()}
      </span>
      <span className="party-cover-line">•</span>
      <span className={`party-cover-guest ${joined ? "joined" : ""}`}>
        {joined ? <Users size={30} /> : null}
      </span>
    </div>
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
    []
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
    position: number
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
        next < room.queue.length ? 0 : duration
      );
    };
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [room]);
  return null;
}
