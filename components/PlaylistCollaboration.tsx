"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useAuth } from "./auth/AuthProvider";
import { useMusic } from "./MusicProvider";
import { PlaylistActionDialog } from "./PlaylistActionDialog";
import { SocialTrackPicker } from "./SocialTrackPicker";
import {
  musicRpc,
  musicInvite,
  shareMusicUrl,
  UUID,
  INVITE,
} from "@/lib/socialMusic/client";
import type { Track, UserPlaylist } from "@/lib/metrolist/types";
import { playlistFromRow } from "@/lib/social/community";
type Collab = {
  playlist: Record<string, unknown>;
  members: { id: string; name: string }[];
};
export function PlaylistCollaboration({
  playlist,
  onClose,
}: {
  playlist: UserPlaylist;
  onClose: () => void;
}) {
  const { userId } = useAuth();
  const [members, setMembers] = useState<Collab["members"]>([]);
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmMember, setConfirmMember] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    if (userId)
      void musicRpc<Collab>(
        "collab_get",
        { owner: userId, id: playlist.id },
        userId,
      )
        .then((d) => {
          if (active) setMembers(d.members);
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    return () => {
      active = false;
    };
  }, [userId, playlist.id]);
  const action = async (kind: string, data: Record<string, unknown> = {}) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await musicRpc<{ code?: string }>(
        kind,
        { owner: userId, id: playlist.id, ...data },
        userId,
      );
      if (result.code)
        setLink(
          musicInvite("/collaborate", {
            owner: userId!,
            id: playlist.id,
            code: result.code,
          }),
        );
      if (kind === "collab_revoke") setLink("");
      if (kind === "collab_remove") {
        setMembers((old) => old.filter((m) => m.id !== data.member));
        setLink("");
        setConfirmMember(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Belum tersimpan.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <PlaylistActionDialog
      title="Playlist kolaboratif"
      appearance="playlist-sheet"
      onClose={onClose}
    >
      <p className="text-sm opacity-70">
        Teman yang menerima undangan dapat melihat playlist privat ini dan
        menambah lagu. Hanya kamu yang dapat mengubah detail, mengurutkan, dan
        menghapus. Profil/playlist tidak dijadikan publik.
      </p>
      <button
        className="profile-button"
        disabled={busy}
        onClick={() => void action("collab_invite")}
      >
        Buat / perbarui tautan undangan
      </button>
      <p className="text-xs opacity-60">
        Tautan berlaku 7 hari, maksimal 20 kolaborator. Tautan lama tidak
        berlaku setelah diperbarui.
      </p>
      {link && (
        <div className="space-y-2">
          <input
            className="profile-input w-full"
            aria-label="Tautan kolaborasi"
            value={link}
            readOnly
          />
          <button
            className="profile-button"
            onClick={() =>
              void shareMusicUrl(link).catch((e) => {
                if (e.name !== "AbortError")
                  setError("Tautan belum dapat dibagikan.");
              })
            }
          >
            Bagikan undangan
          </button>
        </div>
      )}
      <button
        className="profile-button"
        disabled={busy}
        onClick={() => void action("collab_revoke")}
      >
        Cabut semua tautan undangan
      </button>
      <p className="text-xs opacity-60">
        Mencabut tautan tidak mengeluarkan anggota yang sudah bergabung.
      </p>
      <h3 className="font-bold">Kolaborator ({members.length})</h3>
      {members.map((m) => (
        <div className="social-member" key={m.id}>
          <span>{m.name}</span>
          <button
            className="profile-button"
            disabled={busy}
            onClick={() => setConfirmMember(m.id)}
          >
            Keluarkan
          </button>
        </div>
      ))}
      {confirmMember && (
        <div role="alert">
          <p>Keluarkan anggota ini? Tautan undangan aktif juga akan dicabut.</p>
          <button
            className="profile-button"
            disabled={busy}
            onClick={() =>
              void action("collab_remove", { member: confirmMember })
            }
          >
            Konfirmasi keluarkan
          </button>
          <button
            className="profile-button"
            onClick={() => setConfirmMember(null)}
          >
            Batal
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </PlaylistActionDialog>
  );
}
export function CollaborativePlaylists() {
  const { userId } = useAuth();
  const [items, setItems] = useState<
    { owner_id: string; id: string; name: string }[]
  >([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    if (userId)
      void musicRpc<typeof items>("collab_list", {}, userId)
        .then((d) => {
          if (active) setItems(d);
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    return () => {
      active = false;
    };
  }, [userId]);
  if (!userId) return null;
  return (
    <section className="social-card space-y-3">
      <h2 className="font-bold">Playlist bersama</h2>
      {items.map((item) => (
        <Link
          className="social-link"
          key={item.owner_id + item.id}
          href={`/collaborate?owner=${item.owner_id}&id=${encodeURIComponent(item.id)}`}
        >
          {item.name} →
        </Link>
      ))}
      {!items.length && !error && (
        <p className="text-sm opacity-60">
          Terima undangan teman, atau buka titik tiga playlist milikmu →
          Kolaborasi.
        </p>
      )}
      {error && (
        <p role="status" className="text-xs">
          {error}
        </p>
      )}
    </section>
  );
}
export function CollaborationView() {
  const auth = useAuth();
  const query = useSearchParams();
  return (
    <CollaborationContent
      key={`${auth.userId}:${query.toString()}`}
      owner={query.get("owner") || ""}
      id={query.get("id") || ""}
      code={query.get("code") || ""}
    />
  );
}
function CollaborationContent({
  owner,
  id,
  code,
}: {
  owner: string;
  id: string;
  code: string;
}) {
  const auth = useAuth();
  const router = useRouter();
  const { playTrack, reloadLibrary } = useMusic();
  const [data, setData] = useState<Collab | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [join, setJoin] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const valid =
    UUID.test(owner) &&
    /^[a-z0-9][a-z0-9_-]{0,127}$/i.test(id) &&
    (!code || INVITE.test(code));
  const load = useCallback(async () => {
    try {
      const d = await musicRpc<Collab>(
        "collab_get",
        { owner, id },
        auth.userId,
      );
      if (alive.current) {
        setData(d);
        setError("");
      }
    } catch (e) {
      if (alive.current) {
        setData(null);
        setError(e instanceof Error ? e.message : "Tidak dapat dimuat.");
      }
    }
  }, [owner, id, auth.userId]);
  useEffect(() => {
    if (!auth.ready || !auth.userId || !valid) return;
    const timer = setTimeout(() => void load(), 0);
    const refresh = () => {
      if (!document.hidden) void load();
    };
    const interval = setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, [auth.ready, auth.userId, valid, load]);
  const add = async (track: Track) => {
    if (!data || busy) return;
    setBusy(true);
    setError("");
    try {
      await musicRpc(
        "collab_add",
        { owner, id, version: data.playlist.version, tracks: [track] },
        auth.userId,
      );
      if (alive.current) {
        await load();
        if (auth.userId === owner) await reloadLibrary();
      }
    } catch (e) {
      if (alive.current)
        setError(e instanceof Error ? e.message : "Lagu belum ditambahkan.");
    } finally {
      if (alive.current) setBusy(false);
    }
  };
  if (!valid) return <p role="alert">Tautan kolaborasi tidak valid.</p>;
  if (!auth.ready) return <p role="status">Memuat sesi…</p>;
  if (!auth.userId)
    return (
      <section className="social-card">
        <h1>Undangan playlist bersama</h1>
        <button
          className="profile-button"
          onClick={() => auth.openLoginPrompt()}
        >
          Masuk untuk bergabung
        </button>
      </section>
    );
  const playlist = data ? playlistFromRow(data.playlist) : null;
  return (
    <section className="space-y-5">
      <Link href="/library">← Library</Link>
      <h1 className="text-3xl font-bold">
        {playlist?.name || "Playlist kolaboratif"}
      </h1>
      {error && <p role="alert">{error}</p>}
      {!data && code && (
        <div className="social-card space-y-3">
          <p>
            Dengan bergabung, namamu terlihat oleh anggota playlist dan kamu
            mendapat akses menambah lagu.
          </p>
          <button
            className="profile-button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await musicRpc("collab_join", { owner, id, code }, auth.userId);
                if (alive.current) {
                  setJoin(true);
                  await load();
                  router.replace(
                    `/collaborate?owner=${owner}&id=${encodeURIComponent(id)}`,
                  );
                }
              } catch (e) {
                if (alive.current)
                  setError(e instanceof Error ? e.message : "Belum bergabung.");
              } finally {
                if (alive.current) setBusy(false);
              }
            }}
          >
            {busy ? "Menghubungkan…" : "Terima undangan"}
          </button>
        </div>
      )}
      {!data && !code && (
        <button className="profile-button" onClick={() => void load()}>
          Muat ulang akses
        </button>
      )}
      {playlist && (
        <>
          <p className="text-sm opacity-60">
            {data!.members.length} kolaborator · penambahan disimpan ke playlist
            pemilik. {join && "Berhasil bergabung."}
          </p>
          <button
            className="profile-button"
            disabled={!playlist.tracks.length}
            onClick={() => playTrack(playlist.tracks[0], playlist.tracks)}
          >
            Putar playlist
          </button>
          <div className="social-track-list">
            {playlist.tracks.map((t, i) => (
              <button
                key={t.videoId + i}
                onClick={() => playTrack(t, playlist.tracks)}
              >
                <span>
                  {t.title}
                  <small>{t.artist}</small>
                </span>
              </button>
            ))}
          </div>
          <h2 className="font-bold">Tambah lagu bersama</h2>
          <SocialTrackPicker busy={busy} onAdd={(track) => void add(track)} />
          {auth.userId !== owner && (
            <button
              className="profile-button"
              onClick={async () => {
                try {
                  await musicRpc(
                    "collab_remove",
                    { owner, id, member: auth.userId },
                    auth.userId,
                  );
                  router.push("/library");
                } catch (e) {
                  setError(
                    e instanceof Error ? e.message : "Belum dapat keluar.",
                  );
                }
              }}
            >
              Keluar dari kolaborasi
            </button>
          )}
        </>
      )}
    </section>
  );
}
