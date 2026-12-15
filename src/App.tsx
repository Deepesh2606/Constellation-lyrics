import React, { useEffect, useState, useRef, useCallback } from 'react';
import { ConstellationCanvas } from './components/ConstellationCanvas';
import { SpotifyPlayerBar } from './components/SpotifyPlayerBar';
import { SpicetifyExportModal } from './components/SpicetifyExportModal';
import { TrackSearchModal } from './components/TrackSearchModal';
import { SettingsModal } from './components/SettingsModal';
import { ShowcaseLandingPage } from './components/ShowcaseLandingPage';
import { parseLrc } from './utils/lrcParser';
import { fetchLyricsFromLRCLIB, fetchAudioPreview, PRESET_TRACKS } from './utils/lrclib';
import {
  ParsedLine,
  TrackInfo,
  ConstellationSettings,
  DEFAULT_SETTINGS,
} from './types';
import {
  ArrowLeft,
  Maximize2,
  Minimize2,
  Terminal,
  Play,
  Pause,
  Search,
  Sliders,
} from 'lucide-react';
import manifestRaw from '../CustomApps/constellation/manifest.json?raw';
import indexJsRaw from '../CustomApps/constellation/index.js?raw';

// Declarations for Spicetify
declare global {
  interface Window {
    Spicetify?: {
      Player?: {
        data?: any;
        getProgress: () => number;
        isPlaying: () => boolean;
        addEventListener: (event: string, callback: (...args: any[]) => void) => void;
        removeEventListener: (event: string, callback: (...args: any[]) => void) => void;
        play?: () => void;
        pause?: () => void;
        seek?: (ms: number) => void;
      };
      LocalStorage?: {
        get: (key: string) => string | null;
        set: (key: string, value: string) => void;
      };
    };
  }
}

export default function App() {
  const [isSpicetifyNative, setIsSpicetifyNative] = useState(false);
  const [viewMode, setViewMode] = useState<'landing' | 'simulator'>(() => {
    if (typeof window !== 'undefined') {
      if (window.Spicetify?.Player || window.location.hash === '#simulator') {
        return 'simulator';
      }
    }
    return 'landing';
  });
  const [currentTrack, setCurrentTrack] = useState<TrackInfo>(PRESET_TRACKS[0]);
  const [parsedLines, setParsedLines] = useState<ParsedLine[]>([]);
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isLoadingLyrics, setIsLoadingLyrics] = useState(false);
  const [errorLyrics, setErrorLyrics] = useState<string | null>(null);

  // Settings state (persisted to localStorage)
  const [settings, setSettings] = useState<ConstellationSettings>(() => {
    try {
      const saved = localStorage.getItem('constellation_user_settings');
      if (saved) {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
      }
    } catch (e) {
      // ignore
    }
    return DEFAULT_SETTINGS;
  });

  // Modals & UI controls
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const mainContainerRef = useRef<HTMLDivElement>(null);
  const animFrameRef = useRef<number | null>(null);
  const lastTimestampRef = useRef<number>(performance.now());
  const smoothedProgressRef = useRef<number>(0);
  const lastReportedProgressRef = useRef<number>(0);

  // Audio preview playback for Web Simulator
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioSrc, setAudioSrc] = useState<string | null>(PRESET_TRACKS[0].audioUrl || null);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [audioVolume, setAudioVolume] = useState(0.85);

  // Auto-load audio stream for current track in Simulator
  useEffect(() => {
    if (isSpicetifyNative) return;
    let cancelled = false;

    const updateAudio = async () => {
      if (currentTrack.audioUrl) {
        setAudioSrc(currentTrack.audioUrl);
        return;
      }
      const preview = await fetchAudioPreview(currentTrack.title, currentTrack.artist);
      if (!cancelled && preview) {
        setAudioSrc(preview);
      }
    };

    updateAudio();
    return () => {
      cancelled = true;
    };
  }, [currentTrack, isSpicetifyNative]);

  // Synchronize audio element playback & volume
  useEffect(() => {
    if (isSpicetifyNative || !audioRef.current) return;
    audioRef.current.volume = isAudioMuted ? 0 : audioVolume;

    if (isPlaying && viewMode === 'simulator') {
      audioRef.current.play().catch(() => {});
    } else {
      audioRef.current.pause();
    }
  }, [isPlaying, audioSrc, isAudioMuted, audioVolume, isSpicetifyNative, viewMode]);

  const handleUpdateSettings = (newSettings: ConstellationSettings) => {
    setSettings(newSettings);
    try {
      localStorage.setItem('constellation_user_settings', JSON.stringify(newSettings));
    } catch (e) {
      // ignore
    }
  };

  const handleResetSettings = () => {
    setSettings(DEFAULT_SETTINGS);
    try {
      localStorage.setItem('constellation_user_settings', JSON.stringify(DEFAULT_SETTINGS));
    } catch (e) {
      // ignore
    }
  };

  // Check if running inside Spicetify
  useEffect(() => {
    const hasSpicetify = !!(window.Spicetify && window.Spicetify.Player);
    setIsSpicetifyNative(hasSpicetify);

    if (hasSpicetify) {
      const readSpicetifyTrack = () => {
        const data = window.Spicetify?.Player?.data;
        if (!data) return;
        const item = data.item || data.track;
        if (!item) return;

        const title = item.name || item.metadata?.title || '';
        let artist = '';
        if (Array.isArray(item.artists)) {
          artist = item.artists.map((a: any) => a.name).join(', ');
        } else if (item.metadata?.artist_name) {
          artist = item.metadata.artist_name;
        }

        const album = item.album?.name || item.metadata?.album_title || '';
        const durationMs = item.duration?.milliseconds || item.metadata?.duration || 180000;
        const uri = item.uri || item.metadata?.uri || `${title}-${artist}`;

        setCurrentTrack({ title, artist, album, durationMs, uri });
      };

      readSpicetifyTrack();
      window.Spicetify?.Player?.addEventListener('songchange', readSpicetifyTrack);

      return () => {
        window.Spicetify?.Player?.removeEventListener('songchange', readSpicetifyTrack);
      };
    }
  }, []);

  // Fetch or parse lyrics whenever currentTrack changes
  useEffect(() => {
    let cancelled = false;

    const loadLyrics = async () => {
      setIsLoadingLyrics(true);
      setErrorLyrics(null);

      // 1. If track has preset LRC embedded, use immediately
      if (currentTrack.presetLrc) {
        const parsed = parseLrc(currentTrack.presetLrc);
        if (!cancelled) {
          setParsedLines(parsed);
          setIsLoadingLyrics(false);
        }
        return;
      }

      // 2. Query LRCLIB via API
      try {
        const durationSec = Math.round(currentTrack.durationMs / 1000);
        const lrc = await fetchLyricsFromLRCLIB(
          currentTrack.title,
          currentTrack.artist,
          currentTrack.album,
          durationSec,
          currentTrack.uri
        );

        if (cancelled) return;

        if (lrc) {
          const parsed = parseLrc(lrc);
          setParsedLines(parsed);
          if (parsed.length === 0) {
            setErrorLyrics('No lyrics found');
          }
        } else {
          setParsedLines([]);
          setErrorLyrics('No lyrics found');
        }
      } catch (err) {
        if (!cancelled) {
          setParsedLines([]);
          setErrorLyrics('No lyrics found');
        }
      } finally {
        if (!cancelled) {
          setIsLoadingLyrics(false);
        }
      }
    };

    loadLyrics();
    return () => {
      cancelled = true;
    };
  }, [currentTrack]);

  // High-precision smooth 60/120 FPS audio progress loop
  useEffect(() => {
    const loop = (now: number) => {
      animFrameRef.current = requestAnimationFrame(loop);

      const delta = now - lastTimestampRef.current;
      lastTimestampRef.current = now;

      if (isSpicetifyNative && window.Spicetify?.Player) {
        try {
          const raw = window.Spicetify.Player.getProgress() || 0;
          const playing = window.Spicetify.Player.isPlaying();
          setIsPlaying(playing);

          if (Math.abs(raw - lastReportedProgressRef.current) > 250) {
            // Scrub or seek occurred
            smoothedProgressRef.current = raw;
            lastReportedProgressRef.current = raw;
          } else if (playing) {
            // Smooth linear continuous advance with gentle clock drift correction
            smoothedProgressRef.current += delta;
            smoothedProgressRef.current += (raw - smoothedProgressRef.current) * 0.08;
          }
          setCurrentTimeMs(smoothedProgressRef.current);
        } catch (e) {
          // ignore
        }
        return;
      }

      // Simulation mode
      if (isPlaying) {
        if (audioRef.current && !audioRef.current.paused && audioRef.current.currentTime > 0) {
          const audioMs = audioRef.current.currentTime * 1000;
          setCurrentTimeMs(audioMs);
          smoothedProgressRef.current = audioMs;
        } else {
          setCurrentTimeMs((prev) => {
            const duration = currentTrack.durationMs || 180000;
            const next = prev + delta;
            if (next >= duration) {
              return 0; // loop back
            }
            return next;
          });
        }
      }
    };

    lastTimestampRef.current = performance.now();
    animFrameRef.current = requestAnimationFrame(loop);

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [isPlaying, isSpicetifyNative, currentTrack]);

  // Controls
  const handleTogglePlay = useCallback(() => {
    if (isSpicetifyNative && window.Spicetify?.Player) {
      if (isPlaying) window.Spicetify.Player.pause?.();
      else window.Spicetify.Player.play?.();
    } else {
      setIsPlaying((prev) => {
        const next = !prev;
        if (audioRef.current) {
          if (next) audioRef.current.play().catch(() => {});
          else audioRef.current.pause();
        }
        return next;
      });
    }
  }, [isSpicetifyNative, isPlaying]);

  const handleSeek = useCallback(
    (ms: number) => {
      if (isSpicetifyNative && window.Spicetify?.Player) {
        window.Spicetify.Player.seek?.(ms);
      } else if (audioRef.current) {
        const dur = audioRef.current.duration;
        if (Number.isFinite(dur) && dur > 0) {
          audioRef.current.currentTime = Math.min(dur, Math.max(0, ms / 1000));
        }
      }
      smoothedProgressRef.current = ms;
      lastReportedProgressRef.current = ms;
      setCurrentTimeMs(ms);
    },
    [isSpicetifyNative]
  );

  const handleNextTrack = useCallback(() => {
    const currentIndex = PRESET_TRACKS.findIndex((t) => t.title === currentTrack.title);
    const nextIndex = (currentIndex + 1) % PRESET_TRACKS.length;
    setCurrentTrack(PRESET_TRACKS[nextIndex]);
    setCurrentTimeMs(0);
    smoothedProgressRef.current = 0;
  }, [currentTrack]);

  const handlePrevTrack = useCallback(() => {
    const currentIndex = PRESET_TRACKS.findIndex((t) => t.title === currentTrack.title);
    const prevIndex = (currentIndex - 1 + PRESET_TRACKS.length) % PRESET_TRACKS.length;
    setCurrentTrack(PRESET_TRACKS[prevIndex]);
    setCurrentTimeMs(0);
    smoothedProgressRef.current = 0;
  }, [currentTrack]);

  const toggleFullscreen = () => {
    if (!mainContainerRef.current) return;
    if (!document.fullscreenElement) {
      mainContainerRef.current.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  if (viewMode === 'landing') {
    return <ShowcaseLandingPage onOpenSimulator={() => setViewMode('simulator')} />;
  }

  return (
    <div
      ref={mainContainerRef}
      className="w-screen h-screen flex flex-col text-white overflow-hidden select-none transition-colors duration-300 relative"
      style={{ backgroundColor: settings.bgColor }}
    >
      {/* Top Bar / App Header */}
      <header className="h-14 bg-[#070709]/95 backdrop-blur-md border-b border-white/[0.09] px-3 sm:px-5 flex items-center justify-between z-30 shrink-0 gap-2 sm:gap-4">
        {/* Left: Back to Showcase + Brand Wordmark */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          <button
            onClick={() => setViewMode('landing')}
            className="min-h-9 px-2.5 sm:px-3 border border-white/14 hover:border-white/35 bg-[#0c0d12] text-xs font-mono uppercase tracking-wider text-[#d4d3ce] hover:text-white rounded-sm inline-flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
            title="Return to Showcase Website"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#d4ff3a]" />
            <span className="hidden sm:inline">Showcase</span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <svg width="22" height="22" viewBox="0 0 64 64" fill="none" className="shrink-0" aria-hidden="true">
              <rect width="64" height="64" rx="14" fill="#070709" />
              <rect x="1.5" y="1.5" width="61" height="61" rx="12.5" stroke={settings.primaryColor} strokeOpacity="0.4" strokeWidth="2" />
              <path d="M14 46 L26 26 L40 36 L50 16" stroke={settings.primaryColor} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="14" cy="46" r="4" fill="#f5f3ee" />
              <circle cx="26" cy="26" r="4.5" fill={settings.primaryColor} />
              <circle cx="40" cy="36" r="4" fill="#f5f3ee" />
              <path d="M50 7 L52 14 L59 16 L52 18 L50 25 L48 18 L41 16 L48 14 Z" fill={settings.primaryColor} />
              <circle cx="50" cy="16" r="2.2" fill="#070709" />
            </svg>
            <h1 className="font-display font-extrabold text-xs sm:text-sm tracking-[0.14em] uppercase text-[#f5f3ee] truncate">
              Constellation
            </h1>
          </div>
        </div>

        {/* Center: Playback & Track Switcher (Desktop/Tablet) */}
        <div className="hidden md:flex items-center gap-2">
          <button
            onClick={handleTogglePlay}
            className="min-h-9 px-3 border border-white/14 hover:border-white/35 bg-[#0c0d12] text-white text-xs font-mono uppercase tracking-wider rounded-sm inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            title={isPlaying ? 'Pause Lyrics' : 'Play Lyrics'}
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-current" style={{ color: settings.primaryColor }} />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current ml-0.5" style={{ color: settings.primaryColor }} />
            )}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <select
            value={currentTrack.title}
            onChange={(e) => {
              const selected = PRESET_TRACKS.find((t) => t.title === e.target.value);
              if (selected) {
                setCurrentTrack(selected);
                setCurrentTimeMs(0);
                smoothedProgressRef.current = 0;
              }
            }}
            aria-label="Select preset track"
            className="h-9 bg-[#0c0d12] text-xs font-mono text-[#e5e4df] border border-white/14 hover:border-white/30 rounded-sm px-2.5 focus:outline-none focus:border-[#d4ff3a] cursor-pointer max-w-[230px]"
          >
            {PRESET_TRACKS.map((t) => (
              <option key={t.uri} value={t.title}>
                {t.title} — {t.artist}
              </option>
            ))}
          </select>

          <button
            onClick={() => setIsSearchOpen(true)}
            className="min-h-9 px-3 border border-white/14 hover:border-white/35 bg-[#0c0d12] text-[#d4d3ce] hover:text-white text-xs font-mono uppercase tracking-wider rounded-sm inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Search Any Song on LRCLIB"
          >
            <Search className="w-3.5 h-3.5" style={{ color: settings.primaryColor }} />
            <span className="hidden lg:inline">Search</span>
          </button>
        </div>

        {/* Right: Search (mobile), Settings, Install, Fullscreen */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            onClick={() => setIsSearchOpen(true)}
            className="md:hidden w-9 h-9 border border-white/14 bg-[#0c0d12] text-[#d4d3ce] hover:text-white rounded-sm flex items-center justify-center transition-colors cursor-pointer"
            title="Search LRCLIB"
          >
            <Search className="w-4 h-4" style={{ color: settings.primaryColor }} />
          </button>

          <button
            onClick={() => setIsSettingsOpen(true)}
            className="min-h-9 px-2.5 sm:px-3 border border-white/14 hover:border-white/35 bg-[#0c0d12] text-[#f5f3ee] text-xs font-mono uppercase tracking-wider rounded-sm inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Customize colors, font, glow, and star shapes"
          >
            <Sliders className="w-3.5 h-3.5" style={{ color: settings.primaryColor }} />
            <span className="hidden sm:inline">Studio</span>
          </button>

          <button
            onClick={() => setIsExportOpen(true)}
            className="min-h-9 px-3 sm:px-3.5 rounded-sm text-[#070709] text-xs font-bold font-mono uppercase tracking-wider inline-flex items-center gap-1.5 transition-opacity hover:opacity-90 cursor-pointer"
            style={{ backgroundColor: settings.primaryColor }}
            title="View Spicetify install instructions and export files"
          >
            <Terminal className="w-3.5 h-3.5 text-[#070709]" />
            <span>Install</span>
          </button>

          <button
            onClick={toggleFullscreen}
            className="hidden sm:flex w-9 h-9 border border-white/14 bg-[#0c0d12] text-[#9b9a96] hover:text-white rounded-sm items-center justify-center transition-colors cursor-pointer"
            title="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Celestial Constellation Canvas */}
      <main className="flex-1 min-h-0 relative w-full overflow-hidden">
        <ConstellationCanvas
          parsedLines={parsedLines}
          currentTimeMs={currentTimeMs}
          durationMs={currentTrack.durationMs}
          isPlaying={isPlaying}
          trackTitle={currentTrack.title}
          trackArtist={currentTrack.artist}
          coverUrl={currentTrack.coverUrl}
          trackAlbum={currentTrack.album}
          isLoadingLyrics={isLoadingLyrics}
          errorLyrics={errorLyrics}
          settings={settings}
          onWordClick={(time) => handleSeek(time)}
          onTogglePlay={handleTogglePlay}
          onNextTrack={handleNextTrack}
          onOpenSearch={() => setIsSearchOpen(true)}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onOpenExport={() => setIsExportOpen(true)}
        />
      </main>

      {/* Spotify Player Control Bar (Always firmly anchored at bottom) */}
      <div className="shrink-0 z-40 bg-[#121212] border-t border-neutral-800 shadow-2xl">
        <SpotifyPlayerBar
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          currentTimeMs={currentTimeMs}
          onTogglePlay={handleTogglePlay}
          onSeek={handleSeek}
          onPrevTrack={handlePrevTrack}
          onNextTrack={handleNextTrack}
          presetTracks={PRESET_TRACKS}
          onSelectTrack={(t) => {
            setCurrentTrack(t);
            setCurrentTimeMs(0);
            smoothedProgressRef.current = 0;
            if (audioRef.current) {
              audioRef.current.currentTime = 0;
            }
          }}
          onOpenSearch={() => setIsSearchOpen(true)}
          onOpenExport={() => setIsExportOpen(true)}
          isSpicetifyNative={isSpicetifyNative}
          accentColor={settings.primaryColor}
          glowColor={settings.glowColor}
          volume={audioVolume}
          isMuted={isAudioMuted}
          onVolumeChange={(v) => {
            setAudioVolume(v);
            setIsAudioMuted(false);
          }}
          onToggleMute={() => setIsAudioMuted((m) => !m)}
        />
      </div>

      {/* Hidden audio element for Web Simulator */}
      <audio
        ref={audioRef}
        src={audioSrc || undefined}
        preload="auto"
        onEnded={handleNextTrack}
      />

      {/* Modal: Visual Studio Settings (Colors, Font, Glow) */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onResetSettings={handleResetSettings}
      />

      {/* Modal: View Custom App Files & Installation Guide */}
      <SpicetifyExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        manifestContent={manifestRaw}
        indexContent={indexJsRaw}
      />

      {/* Modal: Search LRCLIB or enter custom LRC */}
      <TrackSearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onSelectResult={(track, lrc) => {
          setCurrentTrack({ ...track, presetLrc: lrc });
          setCurrentTimeMs(0);
          smoothedProgressRef.current = 0;
          setIsPlaying(true);
        }}
        onCustomLrcSubmit={(title, artist, lrc) => {
          setCurrentTrack({
            title,
            artist,
            album: 'Custom Composition',
            durationMs: 40000,
            uri: `custom:${Date.now()}`,
            presetLrc: lrc,
          });
          setCurrentTimeMs(0);
          smoothedProgressRef.current = 0;
          setIsPlaying(true);
        }}
      />
    </div>
  );
}
