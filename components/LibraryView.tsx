"use client";

import Image from "next/image";
import React, { useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "./auth/AuthProvider";
import { CollaborativePlaylists } from "./PlaylistCollaboration";
import { PartyEntry } from "./PartyEntry";
import {
  ArrowDown,
  ArrowUp,
  ArrowLeft,
  ArrowDownToLine,
  BarChart3,
  ChevronDown,
  ChevronRight,
  Clock,
  Database,
  Heart,
  LayoutGrid,
  Link2,
  List,
  Loader2,
  MoreHorizontal,
  Play,
  Plus,
  Search,
  Shuffle,
  Smartphone,
  TrendingUp,
  Upload,
  WifiOff,
  X,
} from "@/components/icons";
import { LibrarySkeleton, LibrarySyncIndicator } from "./LibrarySkeleton";
import { BlendLibrarySection } from "./BlendLibrarySection";
import { ArtworkImage } from "./ArtworkImage";
import { PlaylistArtwork } from "./PlaylistArtwork";
import { PlaylistActionDialog } from "./PlaylistActionDialog";
import { useMusic } from "./MusicProvider";
import { StatsView } from "./StatsView";
import { TrackContextMenu } from "./TrackContextMenu";
import { OfflineDownloadsSection } from "./OfflineDownloadsSection";
import { formatDuration } from "@/lib/metrolist/lyrics";
import {
  buildAutoTopMixes,
  filterTracksByQuery,
  sortLibraryTracks,
  type LibraryTrackSortMode,
} from "@/lib/metrolist/statsEngine";
import type { Track, UserPlaylist } from "@/lib/metrolist/types";
import { cn } from "@/lib/utils";
import { apiUrl } from "@/lib/api/base";
import { useBackHandler } from "@/lib/native/backButton";

type LibraryTab =
  | "all"
  | "playlists"
  | "liked"
  | "albums"
  | "artists"
  | "podcasts"
  | "favorites"
  | "top"
  | "history"
  | "stats"
  | "saved"
  | "downloads"
  | "blend"
  | "cache"
  | "device"
  | "uploaded"
  | "together";
type SortMode = LibraryTrackSortMode | "added";
const CATEGORIES = [
  { id: "all", label: "Semua" },
  { id: "playlists", label: "Playlist" },
  { id: "liked", label: "Lagu" },
  { id: "albums", label: "Album" },
  { id: "artists", label: "Artis" },
  { id: "podcasts", label: "Podcast" },
] as const;
const TITLES: Partial<Record<LibraryTab, string>> = {
  favorites: "Disukai",
  top: "Top 50 kamu",
  downloads: "Diunduh",
  cache: "Tersimpan di cache",
  device: "Di ponsel",
  uploaded: "Diunggah",
  history: "Riwayat",
  stats: "Statistik",
  saved: "Koleksi tersimpan",
  blend: "Blend",
  together: "Dengar bersama",
};
const COLLECTIONS = [
  { id: "favorites", label: "Disukai", icon: Heart },
  { id: "downloads", label: "Diunduh", icon: ArrowDownToLine },
  { id: "cache", label: "Tersimpan di cache", icon: WifiOff },
  { id: "device", label: "Di ponsel", icon: Database },
  { id: "top", label: "Top 50 kamu", icon: TrendingUp },
  { id: "uploaded", label: "Diunggah", icon: Upload },
] as const;
const EXTRA_COLLECTIONS = [
  { id: "blend", label: "Blend bersama teman", icon: Shuffle },
  { id: "history", label: "Riwayat pemutaran", icon: Clock },
  { id: "stats", label: "Statistik mendengarkan", icon: BarChart3 },
  { id: "saved", label: "Koleksi tersimpan", icon: LayoutGrid },
  { id: "together", label: "Dengar bersama & kolaborasi", icon: Link2 },
] as const;

function extractPlaylistId(input: string) {
  const trimmed = input.trim();
  try {
    if (trimmed.startsWith("http"))
      return new URL(trimmed).searchParams.get("list") || "";
  } catch {
    return "";
  }
  return trimmed;
}

export function LibraryView() {
  const auth = useAuth();
  const params = useSearchParams();
  const {
    likedTracks,
    libraryLoading,
    history,
    playlists,
    savedCollection,
    createPlaylist,
    updatePlaylistTags,
    deletePlaylist,
    openDetail,
    playTrack,
    currentTrack,
    settings,
    showToast,
  } = useMusic();
  const [tab, setTab] = useState<LibraryTab>(() => {
    if (typeof navigator !== "undefined" && !navigator.onLine)
      return "downloads";
    const requested = params.get("tab");
    if (requested === "liked") return "favorites";
    return [
      "history",
      "stats",
      "blend",
      "downloads",
      "saved",
      "playlists",
    ].includes(requested || "")
      ? (requested as LibraryTab)
      : "all";
  });
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [sortMode, setSortMode] = useState<SortMode>("added");
  const [reversed, setReversed] = useState(false);
  const [localFilter, setLocalFilter] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const [songSource, setSongSource] = useState<
    "liked" | "library" | "uploaded" | "downloads"
  >("liked");
  const [sheet, setSheet] = useState<"create" | "collection" | null>(null);
  const [managePlaylist, setManagePlaylist] = useState<UserPlaylist | null>(
    null
  );
  const [tagDraft, setTagDraft] = useState("");
  const [selectedTag, setSelectedTag] = useState("");
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [importInput, setImportInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isCategory = CATEGORIES.some((item) => item.id === tab);
  const hero = tab === "favorites" || tab === "top";
  const navigate = (next: LibraryTab) => {
    setTab(next);
    setLocalFilter("");
    setSearchOpen(false);
    setSelectedTag("");
    setSortMode("added");
    setReversed(false);
    requestAnimationFrame(() =>
      window.scrollTo({ top: 0, behavior: "instant" })
    );
  };
  useBackHandler(!isCategory && !sheet && !managePlaylist, () =>
    navigate("all")
  );
  const autoMixes = useMemo(
    () => buildAutoTopMixes(history, likedTracks),
    [history, likedTracks]
  );
  const topTracks = useMemo(
    () => autoMixes.find((mix) => mix.id === "my-top-mix")?.tracks || [],
    [autoMixes]
  );
  const allTags = useMemo(
    () => Array.from(new Set(playlists.flatMap((p) => p.tags || []))),
    [playlists]
  );
  const playlistResults = useMemo(() => {
    const q = localFilter.trim().toLocaleLowerCase();
    const result = playlists.filter(
      (p) =>
        (!selectedTag || p.tags?.includes(selectedTag)) &&
        (!q ||
          [p.name, p.description, ...(p.tags || [])].some((v) =>
            v?.toLocaleLowerCase().includes(q)
          ))
    );
    result.sort(
      sortMode === "title"
        ? (a, b) => a.name.localeCompare(b.name)
        : (a, b) => b.createdAt - a.createdAt
    );
    return reversed ? result.reverse() : result;
  }, [playlists, localFilter, selectedTag, sortMode, reversed]);
  const sourceTracks = useMemo(() => {
    if (tab === "top") return topTracks;
    if (tab === "history")
      return [...history]
        .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt)
        .map((event) => event.track);
    if (tab === "liked" && songSource === "library")
      return Array.from(
        new Map(
          playlists
            .flatMap((p) => p.tracks)
            .map((track) => [track.videoId, track])
        ).values()
      );
    return likedTracks;
  }, [tab, topTracks, history, songSource, playlists, likedTracks]);
  const tracks = useMemo(() => {
    const result = sortLibraryTracks(
      filterTracksByQuery(sourceTracks, localFilter),
      sortMode === "added" ? "recent" : sortMode,
      history
    );
    return reversed ? [...result].reverse() : result;
  }, [sourceTracks, localFilter, sortMode, reversed, history]);
  const savedItems = useMemo(() => {
    const q = localFilter.trim().toLocaleLowerCase();
    const result = savedCollection.filter(
      (item) =>
        (tab === "albums"
          ? item.kind === "album"
          : tab === "artists"
          ? item.kind === "artist"
          : true) &&
        (!q || `${item.title} ${item.subtitle}`.toLocaleLowerCase().includes(q))
    );
    result.sort(
      sortMode === "title"
        ? (a, b) => a.title.localeCompare(b.title)
        : (a, b) => b.savedAt - a.savedAt
    );
    return reversed ? result.reverse() : result;
  }, [savedCollection, tab, localFilter, sortMode, reversed]);
  const needsCloud =
    tab === "all" || tab === "playlists" || tab === "liked" || hero;
  const showLoadingSkeleton =
    libraryLoading &&
    needsCloud &&
    (tab === "all" || tab === "playlists"
      ? playlists.length === 0
      : sourceTracks.length === 0);
  const trackView =
    hero ||
    tab === "history" ||
    (tab === "liked" && (songSource === "liked" || songSource === "library"));
  const playlistView = tab === "all" || tab === "playlists";
  const savedView = tab === "albums" || tab === "artists" || tab === "saved";
  const toolbar = playlistView || trackView || savedView || tab === "podcasts";
  const count = playlistView
    ? playlistResults.length
    : savedView
    ? savedItems.length
    : tab === "podcasts"
    ? 0
    : tracks.length;
  const unit = playlistView
    ? "playlist"
    : tab === "albums"
    ? "album"
    : tab === "artists"
    ? "artis"
    : tab === "saved"
    ? "koleksi"
    : tab === "podcasts"
    ? "podcast"
    : "lagu";
  const heroTracks = tab === "top" ? topTracks : likedTracks;
  const heroArtwork = heroTracks.find((track) => track.thumbnail)?.thumbnail;
  const totalDuration = heroTracks.reduce(
    (sum, t) => sum + (t.duration || 0),
    0
  );

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (saving || !newPlaylistName.trim()) return;
    setSaving(true);
    try {
      const saved = await createPlaylist(newPlaylistName.trim());
      if (saved) {
        setNewPlaylistName("");
        setSheet(null);
        navigate("playlists");
      }
    } finally {
      setSaving(false);
    }
  }
  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    const pid = extractPlaylistId(importInput);
    if (!pid || importing) return;
    setImporting(true);
    try {
      const res = await fetch(
        apiUrl(
          `/api/music/detail?kind=playlist&id=${encodeURIComponent(pid)}&gl=${
            settings.region
          }`
        )
      );
      if (!res.ok) throw new Error("Import failed");
      const data = (await res.json()) as { title?: string; tracks?: Track[] };
      if (!data.tracks?.length) {
        showToast("Tidak ada lagu yang ditemukan di playlist ini.");
        return;
      }
      const saved = await createPlaylist(
        data.title || `Impor (${pid.slice(0, 8)})`,
        "Imported from YouTube Music",
        data.tracks
      );
      if (saved) {
        setImportInput("");
        setSheet(null);
        navigate("playlists");
      }
    } catch {
      showToast(
        "Playlist belum bisa diimpor. Periksa URL atau ID lalu coba lagi."
      );
    } finally {
      setImporting(false);
    }
  }
  function playAll(shuffle = false) {
    if (!tracks.length) return;
    playTrack(
      tracks[shuffle ? Math.floor(Math.random() * tracks.length) : 0],
      tracks
    );
  }
  function openSearch() {
    setSearchOpen((value) => !value);
    setLocalFilter("");
    requestAnimationFrame(() => searchRef.current?.focus());
  }
  const emptyTitle =
    localFilter || selectedTag
      ? "Tidak ada hasil"
      : playlistView
      ? "Belum ada playlist"
      : tab === "artists"
      ? "Belum ada artis"
      : tab === "albums"
      ? "Belum ada album"
      : tab === "podcasts"
      ? "Belum ada podcast"
      : savedView
      ? "Belum ada koleksi"
      : "Belum ada lagu";

  return (
    <div
      className={cn("library-reference", hero && "library-reference-detail")}
      data-testid="library-view"
    >
      {hero ? (
        <section className="library-collection-hero" aria-label={TITLES[tab]}>
          {heroArtwork && (
            <ArtworkImage
              src={heroArtwork}
              alt=""
              className="library-hero-art"
              rounded=""
            />
          )}
          <div className="library-detail-toolbar">
            <button
              type="button"
              className="library-icon"
              aria-label="Kembali ke pustaka"
              title="Kembali ke pustaka"
              onClick={() => navigate("all")}
            >
              <ArrowLeft size={24} />
            </button>
            <button
              type="button"
              className="library-icon"
              aria-label="Cari dalam koleksi"
              title="Cari dalam koleksi"
              onClick={openSearch}
            >
              <Search size={24} />
            </button>
          </div>
          <div className="library-hero-title">
            <h1>{TITLES[tab]}</h1>
            <p>
              {libraryLoading && !heroTracks.length
                ? "Memuat koleksi…"
                : `${heroTracks.length} lagu${
                    totalDuration ? ` · ${formatDuration(totalDuration)}` : ""
                  }`}
            </p>
          </div>
        </section>
      ) : (
        <header className="library-reference-header">
          {!isCategory && (
            <button
              type="button"
              className="library-icon"
              aria-label="Kembali ke pustaka"
              onClick={() => navigate("all")}
            >
              <ArrowLeft size={24} />
            </button>
          )}
          <h1>{isCategory ? "Pustaka" : TITLES[tab]}</h1>
        </header>
      )}
      {isCategory && (
        <div
          className="library-category-tabs"
          role="tablist"
          aria-label="Kategori pustaka"
          onKeyDown={(event) => {
            const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
            if (!keys.includes(event.key)) return;
            event.preventDefault();
            const index = CATEGORIES.findIndex((item) => item.id === tab);
            const next =
              event.key === "Home"
                ? 0
                : event.key === "End"
                ? CATEGORIES.length - 1
                : (index +
                    (event.key === "ArrowRight" ? 1 : -1) +
                    CATEGORIES.length) %
                  CATEGORIES.length;
            const nextTab = CATEGORIES[next].id;
            navigate(nextTab);
            event.currentTarget
              .querySelector<HTMLButtonElement>(
                `[data-testid="library-tab-${nextTab}"]`
              )
              ?.focus();
          }}
        >
          {CATEGORIES.map((item) => (
            <button
              type="button"
              role="tab"
              key={item.id}
              id={`library-category-${item.id}`}
              aria-controls="library-category-content"
              aria-selected={tab === item.id}
              tabIndex={tab === item.id ? 0 : -1}
              data-testid={`library-tab-${item.id}`}
              onClick={(event) => {
                navigate(item.id);
                event.currentTarget.scrollIntoView({
                  block: "nearest",
                  inline: "center",
                  behavior: window.matchMedia(
                    "(prefers-reduced-motion: reduce)"
                  ).matches
                    ? "instant"
                    : "smooth",
                });
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
      {tab === "liked" && (
        <div
          className="library-source-chips"
          role="group"
          aria-label="Sumber lagu"
        >
          {(
            [
              { id: "liked", label: "Disukai" },
              { id: "library", label: "Pustaka" },
              { id: "uploaded", label: "Diunggah" },
              { id: "downloads", label: "Diunduh" },
            ] as const
          ).map((source) => (
            <button
              type="button"
              key={source.id}
              aria-pressed={songSource === source.id}
              onClick={() => {
                setSongSource(source.id);
                setLocalFilter("");
              }}
            >
              {source.label}
            </button>
          ))}
        </div>
      )}
      <div
        id="library-category-content"
        role={isCategory ? "tabpanel" : undefined}
        aria-labelledby={isCategory ? `library-category-${tab}` : undefined}
        className="library-reference-content"
      >
        {libraryLoading && !showLoadingSkeleton && tab !== "blend" && (
          <LibrarySyncIndicator />
        )}
        {hero && (
          <div className="library-play-actions">
            <button
              type="button"
              className="library-play"
              disabled={!tracks.length || showLoadingSkeleton}
              onClick={() => playAll()}
            >
              <Play size={20} fill="currentColor" />
              Putar
            </button>
            <button
              type="button"
              className="library-icon library-round"
              aria-label="Acak lagu"
              title="Acak lagu"
              disabled={!tracks.length || showLoadingSkeleton}
              onClick={() => playAll(true)}
            >
              <Shuffle size={22} />
            </button>
            <button
              type="button"
              className="library-icon library-round"
              aria-label="Menu koleksi"
              title="Menu koleksi"
              onClick={() => setSheet("collection")}
            >
              <MoreHorizontal size={24} />
            </button>
          </div>
        )}
        {toolbar && !showLoadingSkeleton && (
          <>
            {tab === "top" && (
              <p className="library-period">
                Sepanjang waktu
                <span className="sr-only">
                  Berdasarkan riwayat dan lagu disukai yang tercatat.
                </span>
              </p>
            )}
            <div className="library-reference-toolbar">
              <div className="library-sort-pill">
                <label className="sr-only" htmlFor="library-sort">
                  Urutkan pustaka
                </label>
                <select
                  id="library-sort"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                >
                  <option value="added">
                    {tab === "top"
                      ? "Peringkat teratas"
                      : tab === "history"
                      ? "Terakhir diputar"
                      : "Tanggal ditambahkan"}
                  </option>
                  <option value="title">Judul A–Z</option>
                  {trackView && (
                    <>
                      <option value="artist">Artis</option>
                      <option value="mostPlayed">Paling sering diputar</option>
                      <option value="duration">Durasi</option>
                    </>
                  )}
                </select>
                <ChevronDown
                  size={13}
                  aria-hidden="true"
                  className="library-sort-chevron"
                />
                <button
                  type="button"
                  className="library-icon"
                  aria-label={reversed ? "Gunakan urutan asli" : "Balik urutan"}
                  title={reversed ? "Gunakan urutan asli" : "Balik urutan"}
                  aria-pressed={reversed}
                  onClick={() => setReversed((value) => !value)}
                >
                  {reversed ? <ArrowUp size={18} /> : <ArrowDown size={18} />}
                </button>
              </div>
              <span className="library-result-count">
                {count} {unit}
              </span>
              <button
                type="button"
                className="library-icon"
                aria-label="Cari di pustaka"
                title="Cari di pustaka"
                aria-expanded={searchOpen}
                aria-controls="library-local-search"
                onClick={openSearch}
              >
                <Search size={23} />
              </button>
              {(playlistView || savedView) && (
                <button
                  type="button"
                  className="library-icon"
                  aria-label={
                    viewMode === "grid" ? "Tampilan daftar" : "Tampilan grid"
                  }
                  title={
                    viewMode === "grid" ? "Tampilan daftar" : "Tampilan grid"
                  }
                  onClick={() =>
                    setViewMode((value) => (value === "grid" ? "list" : "grid"))
                  }
                >
                  {viewMode === "grid" ? (
                    <List size={23} />
                  ) : (
                    <LayoutGrid size={23} />
                  )}
                </button>
              )}
            </div>
          </>
        )}
        {searchOpen && (
          <div className="library-search-field" id="library-local-search">
            <Search size={19} />
            <input
              ref={searchRef}
              autoFocus
              value={localFilter}
              onChange={(e) => setLocalFilter(e.target.value)}
              aria-label="Cari di pustaka"
              placeholder="Cari judul, artis, atau playlist…"
            />
            <button
              type="button"
              className="library-icon"
              aria-label="Tutup pencarian"
              onClick={() => {
                setSearchOpen(false);
                setLocalFilter("");
              }}
            >
              <X size={18} />
            </button>
          </div>
        )}
        {showLoadingSkeleton ? (
          <LibrarySkeleton layout={trackView ? "list" : viewMode} />
        ) : (
          <>
            {playlistView && (
              <>
                {allTags.length > 0 && (
                  <div
                    className="library-source-chips"
                    role="group"
                    aria-label="Filter tag playlist"
                  >
                    <button
                      type="button"
                      aria-pressed={!selectedTag}
                      onClick={() => setSelectedTag("")}
                    >
                      Semua tag
                    </button>
                    {allTags.map((tag) => (
                      <button
                        type="button"
                        key={tag}
                        aria-pressed={selectedTag === tag}
                        data-testid={`playlist-tag-filter-${tag.toLowerCase()}`}
                        onClick={() =>
                          setSelectedTag(selectedTag === tag ? "" : tag)
                        }
                      >
                        #{tag}
                      </button>
                    ))}
                  </div>
                )}
                {playlistResults.length === 0 ? (
                  <LibraryEmpty
                    title={emptyTitle}
                    description={
                      localFilter || selectedTag
                        ? "Coba kata kunci atau tag lain."
                        : tab === "all"
                        ? "Playlist yang kamu buat akan tampil di sini."
                        : "Buat playlist pertamamu untuk mulai mengoleksi lagu."
                    }
                  />
                ) : (
                  <div
                    className={cn(
                      "library-item-layout",
                      viewMode === "grid"
                        ? "library-items-grid"
                        : "library-items-list"
                    )}
                  >
                    {playlistResults.map((playlist) => (
                      <div className="library-playlist-tile" key={playlist.id}>
                        <button
                          type="button"
                          className="library-item-open"
                          onClick={() =>
                            openDetail({
                              kind: "user-playlist",
                              id: playlist.id,
                            })
                          }
                        >
                          <span className="library-item-art">
                            <PlaylistArtwork playlist={playlist} />
                          </span>
                          <span className="library-item-copy">
                            <strong title={playlist.name}>
                              {playlist.name}
                            </strong>
                            <small>{playlist.tracks.length} lagu</small>
                          </span>
                        </button>
                        <button
                          type="button"
                          className="library-icon library-item-menu"
                          aria-label={`Menu playlist ${playlist.name}`}
                          title={`Menu ${playlist.name}`}
                          onClick={() => {
                            setManagePlaylist(playlist);
                            setTagDraft("");
                            setConfirmDelete(false);
                          }}
                        >
                          <MoreHorizontal size={20} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
            {trackView &&
              (tracks.length === 0 ? (
                <LibraryEmpty
                  title={emptyTitle}
                  description={
                    localFilter
                      ? "Coba kata kunci lain."
                      : tab === "top"
                      ? "Lagu yang kamu putar dan sukai akan membentuk Top 50 kamu."
                      : "Lagu dalam koleksi ini akan tampil di sini."
                  }
                />
              ) : (
                <div className="library-track-list">
                  {!hero && <span className="sr-only">{count} lagu</span>}
                  {tracks.map((track) => (
                    <div
                      className={cn(
                        "library-track-row",
                        currentTrack?.videoId === track.videoId && "is-active"
                      )}
                      key={track.videoId}
                    >
                      <button
                        type="button"
                        className="library-track-open"
                        onClick={() => playTrack(track, tracks)}
                      >
                        {tab === "top" ? (
                          <span className="library-track-rank">
                            {topTracks.findIndex(
                              (item) => item.videoId === track.videoId
                            ) + 1}
                          </span>
                        ) : (
                          <ArtworkImage
                            src={track.thumbnail}
                            alt=""
                            className="library-track-art"
                            rounded="rounded-lg"
                            sizeHint="sm"
                          />
                        )}
                        <span className="library-item-copy">
                          <strong title={track.title}>{track.title}</strong>
                          <small>
                            {likedTracks.some(
                              (t) => t.videoId === track.videoId
                            ) && (
                              <Heart
                                size={13}
                                fill="currentColor"
                                aria-label="Disukai"
                              />
                            )}
                            {track.artist}
                            {track.duration !== null &&
                              ` · ${formatDuration(track.duration)}`}
                          </small>
                        </span>
                      </button>
                      <TrackContextMenu track={track} />
                    </div>
                  ))}
                </div>
              ))}
            {savedView &&
              (savedItems.length === 0 ? (
                <LibraryEmpty
                  title={emptyTitle}
                  description={
                    localFilter
                      ? "Coba kata kunci lain."
                      : "Simpan dari halaman album atau artis agar tampil di sini."
                  }
                />
              ) : (
                <div
                  className={cn(
                    "library-item-layout",
                    viewMode === "grid"
                      ? "library-items-grid"
                      : "library-items-list"
                  )}
                >
                  {savedItems.map((item) => (
                    <button
                      type="button"
                      key={`${item.kind}-${item.id}`}
                      className="library-item-open"
                      onClick={() =>
                        openDetail({
                          kind: item.kind,
                          id: item.id,
                          title: item.title,
                          thumbnail: item.thumbnail,
                        })
                      }
                    >
                      <ArtworkImage
                        src={item.thumbnail}
                        alt=""
                        className="library-item-art"
                        rounded={
                          item.kind === "artist" ? "rounded-full" : "rounded-xl"
                        }
                      />
                      <span className="library-item-copy">
                        <strong>{item.title}</strong>
                        <small>{item.subtitle}</small>
                      </span>
                    </button>
                  ))}
                </div>
              ))}
            {tab === "podcasts" && (
              <LibraryEmpty
                title={emptyTitle}
                description="Koleksi podcast belum didukung di Easvarafy."
              />
            )}
          </>
        )}
        {(tab === "downloads" ||
          (tab === "liked" && songSource === "downloads")) && (
          <OfflineDownloadsSection />
        )}
        {(tab === "uploaded" ||
          (tab === "liked" && songSource === "uploaded")) && (
          <LibraryEmpty
            title="Belum ada lagu diunggah"
            description="Unggah file audio belum tersedia di Easvarafy. Kamu tetap bisa membuat dan mengimpor playlist."
          />
        )}
        {tab === "device" && (
          <LibraryEmpty
            title="Musik di perangkat"
            description="Pemindaian file audio ponsel belum tersedia. Lagu yang diunduh melalui Easvarafy dikelola di bagian Diunduh."
          >
            <button
              type="button"
              className="library-text-action"
              onClick={() => navigate("downloads")}
            >
              <Smartphone size={18} />
              Buka unduhan
            </button>
          </LibraryEmpty>
        )}
        {tab === "cache" && (
          <LibraryEmpty
            title="Cache bukan koleksi offline"
            description="Cache sementara tidak menjamin lagu tersedia tanpa internet. Periksa bagian Diunduh untuk audio yang benar-benar tersimpan di perangkat ini."
          >
            <button
              type="button"
              className="library-text-action"
              onClick={() => navigate("downloads")}
            >
              Lihat unduhan
            </button>
          </LibraryEmpty>
        )}
        {tab === "stats" && <StatsView />}
        {tab === "blend" && <BlendLibrarySection />}
        {tab === "together" && (
          <>
            <PartyEntry />
            <CollaborativePlaylists key={auth.userId || "guest"} />
          </>
        )}
        {tab === "all" && (
          <>
            <section
              className="library-collection-links"
              aria-labelledby="library-collections-title"
            >
              <h2 id="library-collections-title">Koleksi</h2>
              {COLLECTIONS.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => navigate(item.id)}
                  data-testid={
                    item.id === "favorites"
                      ? "library-open-favorites"
                      : undefined
                  }
                >
                  <item.icon size={24} />
                  <span>{item.label}</span>
                  <ChevronRight size={18} />
                </button>
              ))}
            </section>
            <section
              className="library-collection-links library-more-links"
              aria-label="Lainnya di pustaka"
            >
              {EXTRA_COLLECTIONS.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  data-testid={`library-tab-${item.id}`}
                  onClick={() => navigate(item.id)}
                >
                  <item.icon size={22} />
                  <span>{item.label}</span>
                  <ChevronRight size={18} />
                </button>
              ))}
            </section>
          </>
        )}
        {tab === "playlists" && (
          <button
            type="button"
            className="library-text-action"
            onClick={() => navigate("blend")}
            data-testid="library-tab-blend"
          >
            <Shuffle size={19} />
            Blend bersama teman
            <ChevronRight size={16} />
          </button>
        )}
      </div>
      {(tab === "all" || tab === "playlists") && (
        <button
          type="button"
          className="library-create-fab"
          aria-label="Buat atau impor playlist"
          title="Buat atau impor playlist"
          onClick={() => setSheet("create")}
        >
          <Plus size={26} />
        </button>
      )}
      {sheet === "create" && (
        <PlaylistActionDialog
          title="Tambahkan ke pustaka"
          onClose={() => {
            if (!saving && !importing) setSheet(null);
          }}
          appearance="playlist-sheet"
          closeLabel="Tutup tambah playlist"
        >
          <div className="library-dialog-body" aria-busy={saving || importing}>
            <form onSubmit={handleCreate}>
              <label htmlFor="library-playlist-name">Buat playlist</label>
              <input
                id="library-playlist-name"
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                placeholder="Nama playlist"
                required
                disabled={saving}
              />
              <button
                type="submit"
                disabled={!newPlaylistName.trim() || saving || importing}
              >
                {saving ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Menyimpan…
                  </>
                ) : (
                  <>
                    <Plus size={18} />
                    Buat playlist
                  </>
                )}
              </button>
            </form>
            <form onSubmit={handleImport}>
              <label htmlFor="library-import-url">Impor playlist</label>
              <p>Gunakan URL atau ID playlist YouTube Music.</p>
              <input
                id="library-import-url"
                value={importInput}
                onChange={(e) => setImportInput(e.target.value)}
                placeholder="URL atau ID playlist"
                required
                disabled={importing}
              />
              <button
                type="submit"
                disabled={!importInput.trim() || importing || saving}
              >
                {importing ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Mengimpor…
                  </>
                ) : (
                  <>
                    <Link2 size={18} />
                    Impor playlist
                  </>
                )}
              </button>
            </form>
          </div>
        </PlaylistActionDialog>
      )}
      {sheet === "collection" && (
        <PlaylistActionDialog
          title={TITLES[tab] || "Koleksi"}
          appearance="playlist-sheet"
          onClose={() => setSheet(null)}
          closeLabel="Tutup menu koleksi"
        >
          <div className="library-dialog-body">
            <p>
              Koleksi otomatis mengikuti aktivitas yang tercatat.{" "}
              {tab === "top"
                ? "Peringkat menggunakan riwayat pemutaran dan lagu yang disukai; bukan statistik lintas perangkat yang belum tersinkron."
                : "Gunakan menu lagu untuk mengatur favorit dan unduhan."}
            </p>
            <button
              type="button"
              className="library-text-action"
              onClick={() => {
                setSheet(null);
                navigate("stats");
              }}
            >
              <BarChart3 size={20} />
              Lihat statistik mendengarkan
            </button>
            {tab === "top" &&
              autoMixes
                .filter((mix) => mix.id !== "my-top-mix")
                .map((mix) => (
                  <button
                    key={mix.id}
                    type="button"
                    className="library-text-action"
                    onClick={() => {
                      if (mix.tracks.length)
                        playTrack(mix.tracks[0], mix.tracks);
                      setSheet(null);
                    }}
                  >
                    <Play size={18} />
                    {mix.id === "most-replayed"
                      ? "Putar yang sering diulang"
                      : "Putar untuk dikenang lagi"}
                  </button>
                ))}
          </div>
        </PlaylistActionDialog>
      )}
      {managePlaylist && (
        <PlaylistActionDialog
          title={managePlaylist.name}
          appearance="playlist-sheet"
          onClose={() => {
            if (!deleting) setManagePlaylist(null);
          }}
          closeLabel="Tutup menu playlist"
        >
          <div className="library-dialog-body">
            <button
              type="button"
              className="library-text-action"
              onClick={() => {
                setManagePlaylist(null);
                openDetail({ kind: "user-playlist", id: managePlaylist.id });
              }}
            >
              Buka playlist
              <ChevronRight size={18} />
            </button>
            {managePlaylist.tracks.length > 0 && (
              <button
                type="button"
                className="library-text-action"
                onClick={() => {
                  playTrack(managePlaylist.tracks[0], managePlaylist.tracks);
                  setManagePlaylist(null);
                }}
              >
                <Play size={18} />
                Putar playlist
              </button>
            )}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!tagDraft.trim()) return;
                await updatePlaylistTags(
                  managePlaylist.id,
                  Array.from(
                    new Set([...(managePlaylist.tags || []), tagDraft.trim()])
                  )
                );
                setTagDraft("");
                setManagePlaylist(null);
              }}
            >
              <label htmlFor="library-tag">Tambah tag</label>
              <input
                id="library-tag"
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                placeholder="Contoh: Santai"
              />
              <button type="submit" disabled={!tagDraft.trim()}>
                Simpan tag
              </button>
            </form>
            {confirmDelete ? (
              <div role="alert">
                <p>
                  Hapus playlist “{managePlaylist.name}”? Tindakan ini tidak
                  dapat dibatalkan.
                </p>
                <button
                  type="button"
                  className="library-text-action"
                  disabled={deleting}
                  onClick={async () => {
                    setDeleting(true);
                    try {
                      const removed = await deletePlaylist(managePlaylist.id);
                      if (removed) setManagePlaylist(null);
                      else
                        showToast(
                          "Playlist belum dihapus. Coba lagi setelah koneksi pulih."
                        );
                    } finally {
                      setDeleting(false);
                    }
                  }}
                >
                  {deleting ? "Menghapus…" : "Ya, hapus playlist"}
                </button>
                <button
                  type="button"
                  className="library-text-action"
                  onClick={(event) => {
                    event.currentTarget
                      .closest<HTMLElement>('[role="dialog"]')
                      ?.focus();
                    setConfirmDelete(false);
                  }}
                >
                  Batal
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="library-text-action"
                onClick={(event) => {
                  event.currentTarget
                    .closest<HTMLElement>('[role="dialog"]')
                    ?.focus();
                  setConfirmDelete(true);
                }}
              >
                Hapus playlist
              </button>
            )}
          </div>
        </PlaylistActionDialog>
      )}
    </div>
  );
}

function LibraryEmpty({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="library-brand-empty" role="status">
      <Image
        src="/favicon.svg"
        width={88}
        height={88}
        alt="Logo Easvarafy"
        unoptimized
      />
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      {children}
    </div>
  );
}
