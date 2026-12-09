"use client";
import { useEffect, useState, type ComponentType } from "react";
import Link from "next/link";
import {
  BarChart3,
  ChevronRight,
  Clock,
  Info,
  Link2,
  Radio,
  Settings,
  SlidersHorizontal,
  UserRound,
} from "./icons";
import { useAuth } from "./auth/AuthProvider";
import { useMusic } from "./MusicProvider";
import { ProfileAvatar } from "./ProfileAvatar";
import { StreakFlame } from "./StreakFlame";
import { EqualizerSheet } from "./AudioToolsModals";
import { PlaylistActionDialog } from "./PlaylistActionDialog";
import { getProfilePage, type ProfilePageData } from "@/lib/social/profilePage";
import { version } from "@/package.json";
function HubRow({
  icon: Icon,
  title,
  detail,
  href,
  onClick,
  badge,
}: {
  icon: ComponentType<{ size?: number }>;
  title: string;
  detail?: string;
  href?: string;
  onClick?: () => void;
  badge?: boolean;
}) {
  const content = (
    <>
      <Icon size={22} />
      <span>
        {title}
        {badge && <b className="feature-new">NEW</b>}
        {detail && <small>{detail}</small>}
      </span>
      <ChevronRight size={19} />
    </>
  );
  return href ? (
    <Link className="hub-row" href={href}>
      {content}
    </Link>
  ) : (
    <button className="hub-row" onClick={onClick}>
      {content}
    </button>
  );
}
export function ProfileHub() {
  const auth = useAuth();
  const { setActiveTab } = useMusic();
  const [data, setData] = useState<ProfilePageData | null>(null);
  const [error, setError] = useState("");
  const [eq, setEq] = useState(false);
  const [about, setAbout] = useState(false);
  useEffect(() => {
    let live = true;
    if (!auth.userId) return;
    const load = () =>
      void getProfilePage(auth.userId!)
        .then((d) => {
          if (live) {
            setData(d);
            setError("");
          }
        })
        .catch(() => {
          if (live) {
            setData(null);
            setError("Streak belum dapat dimuat.");
          }
        });
    load();
    window.addEventListener("focus", load);
    window.addEventListener("easvarafy:activity", load);
    return () => {
      live = false;
      window.removeEventListener("focus", load);
      window.removeEventListener("easvarafy:activity", load);
    };
  }, [auth.userId]);
  return (
    <section className="profile-hub" data-testid="profile-hub">
      <h1>Profil</h1>
      <div className="hub-streak">
        <StreakFlame active={!!data?.streak?.active_today} />
        <div>
          {data?.streak ? (
            <>
              <strong>
                {data.streak.current} <span>hari berturut-turut</span>
              </strong>
              <small>
                {data.streak.active_today
                  ? "Percikan hari ini menyala"
                  : "Lanjutkan percikanmu hari ini"}
              </small>
            </>
          ) : (
            <>
              <strong>
                {auth.userId ? "Streak kamu" : "Musikmu, ceritamu"}
              </strong>
              <small role="status">
                {error ||
                  (!auth.ready
                    ? "Memuat sesi…"
                    : auth.userId
                    ? data
                      ? "Belum ada streak yang ditampilkan"
                      : "Memuat streak…"
                    : "Masuk untuk menyimpan aktivitas")}
              </small>
            </>
          )}
        </div>
      </div>
      <div className="hub-group">
        <HubRow icon={Clock} title="Riwayat" href="/library?tab=history" />
        <HubRow
          icon={BarChart3}
          title="Statistik dan Wrapped"
          href="/library?tab=stats"
        />
        <HubRow
          icon={Link2}
          title="Titik Temu"
          detail="Blend · dua selera, satu playlist"
          href="/blend"
        />
        <HubRow icon={Radio} title="Dengar Bersama" href="/party" badge />
      </div>
      <div className="hub-group">
        <HubRow
          icon={SlidersHorizontal}
          title="Ekualiser"
          onClick={() => setEq(true)}
        />
        <HubRow
          icon={BarChart3}
          title="Arsip Wrapped"
          href="/wrapped?archive=1"
        />
      </div>
      <div>
        <p className="hub-label">Akun Easvarafy</p>
        <div className="hub-group">
          {auth.userId ? (
            <Link href={`/profile?id=${auth.userId}`} className="hub-account">
              <ProfileAvatar
                reference={auth.profile?.avatar_url || null}
                name={auth.profile?.name || "Profil"}
                className="hub-avatar"
              />
              <span>
                <strong>{auth.profile?.name || "Pendengar"}</strong>
                <small>Kelola profil dan privasi</small>
              </span>
              <ChevronRight size={20} />
            </Link>
          ) : (
            <HubRow
              icon={UserRound}
              title="Masuk ke Easvarafy"
              detail="Playlist dan profil di semua perangkat"
              onClick={() => auth.openLoginPrompt()}
            />
          )}
        </div>
      </div>
      <div className="hub-group">
        <HubRow
          icon={Settings}
          title="Pengaturan"
          onClick={() => setActiveTab("settings")}
        />
        <HubRow
          icon={Info}
          title="Tentang Easvarafy"
          onClick={() => setAbout(true)}
        />
      </div>
      <EqualizerSheet open={eq} onClose={() => setEq(false)} />
      {about && (
        <PlaylistActionDialog
          title="Tentang Easvarafy"
          appearance="playlist-sheet"
          onClose={() => setAbout(false)}
        >
          <h2 className="text-2xl font-bold">Easvarafy</h2>
          <p>Musik pilihan, untuk setiap sisi harimu.</p>
          <p className="text-sm opacity-60">Versi {version}</p>
          <a
            className="profile-button"
            href="https://easvarafy.learncode.web.id"
            target="_blank"
            rel="noopener noreferrer"
          >
            Website resmi
          </a>
        </PlaylistActionDialog>
      )}
    </section>
  );
}
