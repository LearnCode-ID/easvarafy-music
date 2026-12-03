'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Disc3,
  ListMusic,
  Loader2,
  MessageSquareQuote,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from '@/components/icons';
import { AodPlayerOverlay } from './AodPlayerOverlay';
import { ArtworkImage } from './ArtworkImage';
import { EqualizerSheet, SleepTimerSheet } from './AudioToolsModals';
import { LyricsShareModal } from './LyricsShareModal';
import { PlayerActionsMenu } from './PlayerActionsMenu';
import { usePlaybackProgress, useMusic, type UpNextMode } from './MusicProvider';
import { PlayerBackground } from './PlayerBackground';
import { PlayerSlider } from './PlayerSlider';
import { SyncedLyricsView } from './SyncedLyricsView';
import { formatDuration } from '@/lib/metrolist/lyrics';
import { cn } from '@/lib/utils';
import { useBackHandler } from '@/lib/native/backButton';

export function NowPlayingSheet() {
  const {
    isNowPlayingOpen,
    setIsNowPlayingOpen,
    nowPlayingTab,
    setNowPlayingTab,
    currentTrack,
    isPlaying,
    isBuffering,
    duration,
    volume,
    isMuted,
    queueState,
    togglePlayPause,
    nextTrack,
    prevTrack,
    seekTo,
    setVolume,
    toggleMute,
    refreshUpNext,
    upNextMode,
    setUpNextMode,
    upNextRefreshing,
    addTrackToQueue,
    likedTracks,
    history,
    playlists,
    lyrics,
    lyricsLoading,
    jumpToQueueIndex,
    removeQueueIndex,
    moveQueueItem,
    settings,
    updateSettings,
    playbackSource,
  } = useMusic();
  const currentTime = usePlaybackProgress(isNowPlayingOpen);

  // Android back: lyrics/queue -> player view -> close the full player.
  useBackHandler(isNowPlayingOpen, () => {
    if (nowPlayingTab !== 'player') setNowPlayingTab('player');
    else setIsNowPlayingOpen(false);
  });

  const [actionsOpen, setActionsOpen] = useState(false);
  const [aodOpen, setAodOpen] = useState(false);
  const [shareLyricsOpen, setShareLyricsOpen] = useState(false);
  const [eqOpen, setEqOpen] = useState(false);
  const [sleepSheetOpen, setSleepSheetOpen] = useState(false);
  const [queueFilter, setQueueFilter] = useState('');

  const quickAddCandidates = useMemo(() => {
    const inQueue = new Set(queueState.queue.map((t) => t.videoId));
    const pool = [
      ...likedTracks,
      ...playlists.flatMap((pl) => pl.tracks),
      ...history.map((h) => h.track),
    ];
    const seen = new Set<string>();
    const out = [];
    for (const t of pool) {
      if (!t?.videoId || inQueue.has(t.videoId) || seen.has(t.videoId)) continue;
      seen.add(t.videoId);
      out.push(t);
      if (out.length >= 8) break;
    }
    return out;
  }, [queueState.queue, likedTracks, playlists, history]);
  const [pressedControl, setPressedControl] = useState<'prev' | 'play' | 'next' | null>(
    null
  );

  if (!currentTrack) return null;

  const remainingSec = Math.max(0, duration - currentTime);
  const seekStep = settings.seekDurationSeconds || 10;
  const artRadiusPx = settings.thumbnailCornerRadius ?? 24;
  const useExpressiveControls = settings.playerControlsStyle !== 'CLASSIC';

  return (
    <AnimatePresence>
      {isNowPlayingOpen && (
        <motion.div
          key="now-playing-sheet"
          initial={{ y: '100%', opacity: 0.7 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0.7 }}
          transition={{ type: 'spring', stiffness: 260, damping: 32, mass: 0.9 }}
          role="dialog"
          aria-modal="true"
          aria-label="Now Playing"
          className="glass-player fixed inset-0 z-50 bg-[var(--m3-bg)] flex flex-col overflow-hidden"
        >
          {/* Multi-Mode Player Background (Blurred Artwork, Solid, Gradient, Animated Gradient, Liquid) */}
          <PlayerBackground
            style={settings.playerBackgroundStyle}
            thumbnail={currentTrack.thumbnail}
            isPlaying={isPlaying}
            theme={settings.theme}
          />

          <header className="player-sheet-header relative z-10 flex shrink-0 items-center justify-between gap-3 px-5 sm:px-8">
            <button type="button" onClick={() => setIsNowPlayingOpen(false)} aria-label="Close Now Playing" className="player-header-button">
              <ChevronDown className="h-6 w-6" />
            </button>
            <div className="h-1 w-12 rounded-full bg-current opacity-20" aria-hidden="true" />
            <button type="button" onClick={() => setActionsOpen(true)} aria-label="Opsi lagu" aria-haspopup="dialog" aria-expanded={actionsOpen} data-testid="player-more-button" className="player-header-button">
              <MoreHorizontal className="h-6 w-6" />
            </button>
          </header>

          {/* Main Sheet Content */}
          <div data-testid="now-playing-content" className="relative z-10 flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-6 sm:px-10 py-4 sm:py-6 flex flex-col items-center">
            {nowPlayingTab === 'player' && (
              <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-16 items-center my-auto min-w-0">
                {/* Left Column: Tactile Artwork with Customizable Corner Radius & Swipe-to-Skip Gesture */}
                <div className="flex flex-col items-center w-full min-w-0">
                  <motion.div
                    drag={settings.swipeToChangeTrack ? 'x' : false}
                    dragConstraints={{ left: 0, right: 0 }}
                    dragElastic={0.28}
                    onDragEnd={(_, info) => {
                      if (!settings.swipeToChangeTrack) return;
                      if (info.offset.x < -70 || info.velocity.x < -420) {
                        nextTrack(true);
                      } else if (info.offset.x > 70 || info.velocity.x > 420) {
                        prevTrack();
                      }
                    }}
                    animate={{ scale: isPlaying ? 1 : 0.93 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                    style={{ borderRadius: `${artRadiusPx}px` }}
                    data-testid="now-playing-artwork"
                    data-corner-radius={artRadiusPx}
                    className={cn(
                      'glass-player-art player-reference-art w-full aspect-square overflow-hidden shadow-2xl shadow-black/25',
                      settings.swipeToChangeTrack && 'cursor-grab active:cursor-grabbing touch-pan-y'
                    )}
                  >
                    <ArtworkImage
                      src={currentTrack.thumbnail}
                      alt={currentTrack.title}
                      className="w-full h-full pointer-events-none"
                      rounded=""
                      sizeHint="lg"
                    />
                  </motion.div>
                </div>

                {/* Right Column: Track Meta, Animated Progress Slider & Spatial Controls */}
                <div className="flex flex-col gap-5 sm:gap-6 w-full max-w-md mx-auto min-w-0">
                  <div className="flex items-start justify-between gap-2.5 min-w-0">
                    <div className="min-w-0 flex-1">
                      <h2 className="text-xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white truncate">
                        {currentTrack.title}
                      </h2>
                      <p className="text-base text-slate-600 dark:text-slate-300 mt-1 truncate">
                        {currentTrack.artist}
                        {currentTrack.album?.name && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="text-slate-500 dark:text-slate-400">
                              {currentTrack.album.name}
                            </span>
                          </>
                        )}
                      </p>
                      {playbackSource === 'offline' && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          <span
                            data-testid="offline-playback-chip"
                            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-current" aria-hidden="true" />
                            Memutar dari file offline
                          </span>
                        </div>
                      )}
                    </div>

                  </div>

                  {/* Multi-Style Interactive Scrub Bar (Squiggly, Wavy, Slim, Default) */}
                  <div className="player-progress space-y-1">
                    <PlayerSlider
                      style={settings.sliderStyle}
                      currentTime={currentTime}
                      duration={duration}
                      isPlaying={isPlaying}
                      onSeek={seekTo}
                    />
                    <div className="flex items-center justify-between text-xs font-mono-nums text-slate-500 dark:text-slate-400">
                      <span>{formatDuration(currentTime)}</span>
                      <span>-{formatDuration(remainingSec)}</span>
                    </div>
                  </div>

                  {/* Primary Transport Controls: Expressive Elastic Morphing vs Classic */}
                  {useExpressiveControls ? (
                    <div
                      data-testid="v9-expressive-controls"
                      className="player-transport space-y-2.5"
                    >
                      <div className="flex items-center gap-2 h-[64px]">
                        <motion.button
                          type="button"
                          onPointerDown={() => setPressedControl('prev')}
                          onPointerUp={() => setPressedControl(null)}
                          onPointerLeave={() => setPressedControl(null)}
                          onClick={prevTrack}
                          aria-label="Previous track"
                          animate={{
                            flexGrow:
                              pressedControl === 'prev'
                                ? 1.24
                                : pressedControl
                                  ? 0.8
                                  : 1,
                          }}
                          transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                          className="h-full basis-0 min-w-[60px] flex items-center justify-center rounded-full text-slate-800 dark:text-white hover:brightness-110 active:brightness-95 transition-colors"
                        >
                          <SkipBack className="w-6 h-6 fill-current" />
                        </motion.button>

                        <motion.button
                          type="button"
                          onPointerDown={() => setPressedControl('play')}
                          onPointerUp={() => setPressedControl(null)}
                          onPointerLeave={() => setPressedControl(null)}
                          onClick={togglePlayPause}
                          aria-label={isPlaying ? 'Pause' : 'Play'}
                          animate={{
                            flexGrow:
                              pressedControl === 'play'
                                ? 1.75
                                : pressedControl
                                  ? 1.25
                                  : 1.5,
                            borderRadius: isPlaying ? '32px' : '28px',
                          }}
                          transition={{ type: 'spring', stiffness: 380, damping: 26 }}
                          className="h-full basis-0 min-w-[96px] flex items-center justify-center bg-[var(--m3-primary)] text-[var(--m3-on-primary)] shadow-xl hover:brightness-110"
                        >
                          {isBuffering ? (
                            <Loader2 className="w-7 h-7 animate-spin" />
                          ) : isPlaying ? (
                            <Pause className="w-7 h-7 fill-current" />
                          ) : (
                            <Play className="w-7 h-7 fill-current ml-0.5" />
                          )}
                        </motion.button>

                        <motion.button
                          type="button"
                          onPointerDown={() => setPressedControl('next')}
                          onPointerUp={() => setPressedControl(null)}
                          onPointerLeave={() => setPressedControl(null)}
                          onClick={() => nextTrack(true)}
                          aria-label="Next track"
                          animate={{
                            flexGrow:
                              pressedControl === 'next'
                                ? 1.24
                                : pressedControl
                                  ? 0.8
                                  : 1,
                          }}
                          transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                          className="h-full basis-0 min-w-[60px] flex items-center justify-center rounded-full text-slate-800 dark:text-white hover:brightness-110 active:brightness-95 transition-colors"
                        >
                          <SkipForward className="w-6 h-6 fill-current" />
                        </motion.button>
                      </div>

                    </div>
                  ) : (
                    <div
                      data-testid="classic-controls"
                      className="player-transport flex items-center justify-between"
                    >
                      <button
                        type="button"
                        onClick={prevTrack}
                        aria-label="Previous track"
                        className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full text-slate-800 dark:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                      >
                        <SkipBack className="w-6 h-6 fill-current" />
                      </button>

                      <button
                        type="button"
                        onClick={togglePlayPause}
                        aria-label={isPlaying ? 'Pause' : 'Play'}
                        className="w-16 h-16 flex items-center justify-center rounded-full bg-[var(--m3-primary)] text-[var(--m3-on-primary)] shadow-xl hover:scale-105 active:scale-95 transition-transform"
                      >
                        {isBuffering ? (
                          <Loader2 className="w-7 h-7 animate-spin" />
                        ) : isPlaying ? (
                          <Pause className="w-7 h-7 fill-current" />
                        ) : (
                          <Play className="w-7 h-7 fill-current ml-0.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => nextTrack(true)}
                        aria-label="Next track"
                        className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full text-slate-800 dark:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                      >
                        <SkipForward className="w-6 h-6 fill-current" />
                      </button>

                    </div>
                  )}

                  {/* Volume Control */}
                  <div className="player-volume flex items-center gap-3">
                    <button
                      type="button"
                      onClick={toggleMute}
                      aria-label={isMuted ? 'Unmute' : 'Mute'}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    >
                      {isMuted || volume === 0 ? (
                        <VolumeX className="w-4 h-4" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={isMuted ? 0 : volume}
                      onChange={(e) => setVolume(Number(e.target.value))}
                      aria-label="Volume"
                      className="flex-1 h-1.5 rounded-full appearance-none cursor-pointer bg-black/10 dark:bg-white/15 accent-[var(--m3-primary)]"
                    />
                  </div>

                </div>
              </div>
            )}

            {nowPlayingTab === 'lyrics' && (
              <div className="w-full max-w-2xl h-full flex flex-col py-2 min-h-0">
                <div className="mb-2 flex items-center justify-between gap-3 shrink-0">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white truncate">
                      {currentTrack.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 truncate">
                      {currentTrack.artist}
                      {lyrics?.source && lyrics.source !== 'none' && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>Synced via {lyrics.source.toUpperCase()}</span>
                        </>
                      )}
                    </p>
                  </div>

                </div>

                {lyricsLoading ? (
                  <div
                    aria-busy="true"
                    aria-label="Loading lyrics"
                    className="flex-1 flex flex-col items-center justify-center gap-4 px-6"
                  >
                    {['w-3/4', 'w-2/3', 'w-4/5', 'w-1/2', 'w-3/5', 'w-2/3'].map(
                      (widthClass, idx) => (
                        <div
                          key={`lyric-skel-${idx}`}
                          className={cn('h-5 rounded-lg skeleton-block', widthClass)}
                        />
                      )
                    )}
                  </div>
                ) : lyrics?.synced && lyrics.lines.length > 0 ? (
                  <SyncedLyricsView
                    lines={lyrics.lines}
                    currentTime={currentTime}
                    isPlaying={isPlaying}
                    playbackRate={settings.playbackRate}
                    animationStyle={settings.lyricsAnimationStyle}
                    textPosition={settings.lyricsTextPosition}
                    fontSize={settings.lyricsFontSize}
                    lineSpacing={settings.lyricsLineSpacing}
                    progressiveBlur={settings.lyricsProgressiveBlur}
                    neutralColor={settings.lyricsNeutralColor}
                    clickToSeek={settings.lyricsClickToSeek}
                    autoScroll={settings.lyricsAutoScroll}
                    globalOffsetMs={settings.lyricsGlobalOffsetMs}
                    onSeek={seekTo}
                    onOffsetChange={(nextMs) =>
                      updateSettings({ lyricsGlobalOffsetMs: nextMs })
                    }
                    showOffsetBar={true}
                  />
                ) : lyrics?.plainText ? (
                  <div className="flex-1 overflow-y-auto py-4 px-4 rounded-3xl metro-surface">
                    <pre
                      className={cn(
                        'whitespace-pre-wrap font-sans text-slate-700 dark:text-slate-200',
                        settings.lyricsTextPosition === 'LEFT'
                          ? 'text-left'
                          : settings.lyricsTextPosition === 'RIGHT'
                            ? 'text-right'
                            : 'text-center'
                      )}
                      style={{
                        fontSize: `${Math.max(15, Math.round(settings.lyricsFontSize * 0.72))}px`,
                        lineHeight: settings.lyricsLineSpacing,
                      }}
                    >
                      {lyrics.plainText}
                    </pre>
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 text-slate-500 dark:text-slate-400">
                    <MessageSquareQuote className="w-8 h-8 opacity-50" />
                    <p className="text-sm">
                      No lyrics available for this track yet.
                    </p>
                  </div>
                )}
              </div>
            )}

            {nowPlayingTab === 'queue' && (
              <div className="w-full max-w-2xl h-full flex flex-col py-2 min-h-0">
                <div className="flex items-center justify-between gap-2 mb-2.5 shrink-0">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                      Up Next
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {queueState.queue.length} lagu di antrean
                      <span aria-hidden="true"> · </span>
                      <span>
                        {settings.autoContinueRadio
                          ? 'Auto Up Next aktif'
                          : 'Antrean manual'}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={upNextRefreshing}
                    onClick={() => void refreshUpNext()}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl metro-surface text-xs font-medium text-slate-800 dark:text-white hover:text-[var(--m3-primary)] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                  >
                    <RefreshCw
                      className={cn(
                        'w-3.5 h-3.5 text-[var(--m3-primary)]',
                        upNextRefreshing && 'animate-spin'
                      )}
                    />
                    <span>{upNextRefreshing ? 'Memuat...' : 'Refresh Up Next'}</span>
                  </button>
                </div>

                {/* Up Next Source Mode Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2 shrink-0">
                  {(
                    [
                      { id: 'mixed', label: 'Campuran' },
                      { id: 'discover', label: 'Trending & Discovery' },
                      { id: 'related', label: 'Lagu Terkait' },
                      { id: 'library', label: 'Dari Library' },
                    ] as Array<{ id: UpNextMode; label: string }>
                  ).map((modeOpt) => {
                    const active = upNextMode === modeOpt.id;
                    return (
                      <button
                        key={modeOpt.id}
                        type="button"
                        onClick={() => setUpNextMode(modeOpt.id)}
                        className={cn(
                          'px-3 h-7 rounded-full text-[11.5px] font-semibold shrink-0 transition-colors',
                          active
                            ? 'bg-[var(--m3-primary)] text-[var(--m3-on-primary)]'
                            : 'metro-surface text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        )}
                      >
                        {modeOpt.label}
                      </button>
                    );
                  })}
                </div>

                {/* Queue Live Search Input */}
                <div className="relative mb-3 shrink-0">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={queueFilter}
                    onChange={(e) => setQueueFilter(e.target.value)}
                    placeholder="Filter tracks in queue..."
                    aria-label="Filter queue"
                    data-testid="queue-search-input"
                    className="w-full h-10 pl-10 pr-9 rounded-2xl metro-surface text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--m3-ring)]"
                  />
                  {queueFilter && (
                    <button
                      type="button"
                      onClick={() => setQueueFilter('')}
                      aria-label="Clear queue filter"
                      className="w-8 h-8 rounded-full flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                  {queueState.queue
                    .map((item, idx) => ({ item, idx }))
                    .filter(({ item }) => {
                      const q = queueFilter.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        item.title.toLowerCase().includes(q) ||
                        item.artist.toLowerCase().includes(q)
                      );
                    })
                    .map(({ item, idx }) => {
                      const isCurrent = idx === queueState.currentIndex;
                      return (
                        <div
                          key={`${item.videoId}-${idx}`}
                          className={cn(
                            'flex items-center gap-3 p-2.5 rounded-2xl transition-colors',
                            isCurrent
                              ? 'bg-[var(--m3-primary-soft)] border border-[var(--m3-ring)]'
                              : 'metro-surface'
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => jumpToQueueIndex(idx)}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left"
                          >
                            <ArtworkImage
                              src={item.thumbnail}
                              alt={item.title}
                              className="w-11 h-11"
                              rounded="rounded-xl"
                              sizeHint="sm"
                            />
                            <div className="min-w-0 flex-1">
                              <p
                                className={cn(
                                  'text-sm font-semibold truncate',
                                  isCurrent
                                    ? 'text-[var(--m3-primary)]'
                                    : 'text-slate-900 dark:text-white'
                                )}
                              >
                                {item.title}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {item.artist}
                                {item.duration !== null && (
                                  <>
                                    <span aria-hidden="true"> · </span>
                                    <span className="font-mono-nums">
                                      {formatDuration(item.duration)}
                                    </span>
                                  </>
                                )}
                              </p>
                            </div>
                          </button>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveQueueItem(idx, idx - 1)}
                              aria-label={`Move ${item.title} up`}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === queueState.queue.length - 1}
                              onClick={() => moveQueueItem(idx, idx + 1)}
                              aria-label={`Move ${item.title} down`}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeQueueIndex(idx)}
                              aria-label={`Remove ${item.title} from queue`}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-slate-500 hover:text-[var(--m3-primary)]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}

                  {quickAddCandidates.length > 0 && !queueFilter.trim() && (
                    <div className="pt-3 mt-2 border-t border-black/5 dark:border-white/10 space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
                        Tambah Lagu Lain ke Up Next
                      </p>
                      <div className="space-y-1.5">
                        {quickAddCandidates.map((cand) => (
                          <div
                            key={`quick-add-${cand.videoId}`}
                            className="flex items-center gap-3 p-2 rounded-2xl metro-surface"
                          >
                            <ArtworkImage
                              src={cand.thumbnail}
                              alt={cand.title}
                              className="w-10 h-10 shrink-0"
                              rounded="rounded-xl"
                              sizeHint="sm"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold truncate text-slate-900 dark:text-white">
                                {cand.title}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {cand.artist}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => addTrackToQueue(cand)}
                              aria-label={`Tambahkan ${cand.title} ke Up Next`}
                              className="h-8 px-3 rounded-full bg-[var(--m3-primary)]/15 text-[var(--m3-primary)] text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-[var(--m3-primary)]/25 shrink-0"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Antrean
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div role="tablist" className="player-sheet-tabs relative z-10 flex shrink-0 items-center justify-center gap-12" aria-label="Now Playing sections">
            {([
              { id: 'lyrics', label: 'Lyrics', icon: MessageSquareQuote },
              { id: 'player', label: 'Playing', icon: Disc3 },
              { id: 'queue', label: 'Queue', icon: ListMusic },
            ] as const).map(tab => <button type="button" key={tab.id} onClick={() => setNowPlayingTab(tab.id)} role="tab" aria-selected={nowPlayingTab === tab.id} aria-label={tab.label} className={cn('player-header-button', nowPlayingTab === tab.id ? 'text-[var(--m3-primary)]' : 'opacity-60')}><tab.icon className="h-6 w-6" /></button>)}
          </div>
          {actionsOpen && <PlayerActionsMenu onClose={() => setActionsOpen(false)} onSleep={() => setSleepSheetOpen(true)} onEqualizer={() => setEqOpen(true)} onAmbient={() => setAodOpen(true)} onShareLyrics={() => setShareLyricsOpen(true)} onSeekBackward={() => seekTo(Math.max(0, currentTime - seekStep))} onSeekForward={() => seekTo(Math.min(duration || currentTime + seekStep, currentTime + seekStep))} />}
          <AodPlayerOverlay open={aodOpen} onClose={() => setAodOpen(false)} />
          <LyricsShareModal
            open={shareLyricsOpen}
            onClose={() => setShareLyricsOpen(false)}
          />
          <EqualizerSheet open={eqOpen} onClose={() => setEqOpen(false)} />
          <SleepTimerSheet
            open={sleepSheetOpen}
            onClose={() => setSleepSheetOpen(false)}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
