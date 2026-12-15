import React, { useRef } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Search,
  Terminal,
  ListMusic,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TrackInfo } from '../types';

interface SpotifyPlayerBarProps {
  currentTrack: TrackInfo;
  isPlaying: boolean;
  currentTimeMs: number;
  onTogglePlay: () => void;
  onSeek: (ms: number) => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  presetTracks: TrackInfo[];
  onSelectTrack: (track: TrackInfo) => void;
  onOpenSearch: () => void;
  onOpenExport: () => void;
  isSpicetifyNative: boolean;
  accentColor?: string;
  glowColor?: string;
  volume?: number;
  isMuted?: boolean;
  onVolumeChange?: (val: number) => void;
  onToggleMute?: () => void;
}

function formatTime(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
}

export const SpotifyPlayerBar: React.FC<SpotifyPlayerBarProps> = ({
  currentTrack,
  isPlaying,
  currentTimeMs,
  onTogglePlay,
  onSeek,
  onPrevTrack,
  onNextTrack,
  presetTracks,
  onSelectTrack,
  onOpenSearch,
  onOpenExport,
  accentColor = '#d4ff3a',
  volume = 0.85,
  isMuted = false,
  onVolumeChange,
  onToggleMute,
}) => {
  const progressBarRef = useRef<HTMLDivElement>(null);

  const duration = currentTrack.durationMs || 180000;
  const progressPercent = Math.min(100, Math.max(0, (currentTimeMs / duration) * 100));

  const handleProgressBarClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!progressBarRef.current) return;
    const rect = progressBarRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, clickX / rect.width));
    onSeek(ratio * duration);
  };

  return (
    <footer className="bg-[#090a0e]/95 backdrop-blur-xl border-t border-white/[0.09] px-3 sm:px-5 py-2.5 md:py-3 text-[#f5f3ee] select-none z-40 shrink-0">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 md:gap-4">
        {/* Top Row on Mobile / Left Column on Desktop: Track Info (+ compact transport on mobile) */}
        <div className="flex items-center justify-between gap-3 md:w-1/4 md:min-w-[200px]">
          <div className="flex items-center gap-3 min-w-0">
            {currentTrack.coverUrl ? (
              <img
                src={currentTrack.coverUrl}
                alt={currentTrack.title}
                className="w-10 h-10 md:w-12 md:h-12 rounded-sm object-cover border border-white/12 shrink-0"
              />
            ) : (
              <div
                className="w-10 h-10 md:w-12 md:h-12 rounded-sm bg-[#121319] border border-white/12 flex items-center justify-center shrink-0"
                style={{ color: accentColor }}
              >
                <ListMusic className="w-5 h-5" />
              </div>
            )}
            <div className="flex flex-col min-w-0">
              <span className="text-xs sm:text-sm font-bold text-[#f5f3ee] truncate">
                {currentTrack.title || 'No Track'}
              </span>
              <span className="text-[11px] sm:text-xs text-[#9b9a96] truncate">
                {currentTrack.artist || 'Unknown Artist'}
              </span>
            </div>
          </div>

          {/* Compact Mobile Transport */}
          <div className="flex md:hidden items-center gap-1.5 shrink-0">
            <button
              onClick={onPrevTrack}
              className="w-9 h-9 text-[#9b9a96] hover:text-white flex items-center justify-center cursor-pointer"
              title="Previous Song"
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </button>
            <button
              onClick={onTogglePlay}
              className="w-9 h-9 rounded-sm text-[#070709] flex items-center justify-center font-bold cursor-pointer"
              style={{ backgroundColor: accentColor }}
              title={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current text-[#070709]" />
              ) : (
                <Play className="w-4 h-4 fill-current text-[#070709] ml-0.5" />
              )}
            </button>
            <button
              onClick={onNextTrack}
              className="w-9 h-9 text-[#9b9a96] hover:text-white flex items-center justify-center cursor-pointer"
              title="Next Song"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>
          </div>
        </div>

        {/* Center Column: Desktop Transport + Universal Scrubber */}
        <div className="flex flex-col items-center gap-1.5 flex-1 md:max-w-xl">
          <div className="hidden md:flex items-center gap-4">
            <button
              onClick={onPrevTrack}
              className="text-[#9b9a96] hover:text-white p-1.5 transition-colors cursor-pointer"
              title="Previous Song"
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </button>

            <button
              onClick={onTogglePlay}
              className="w-9 h-9 rounded-sm text-[#070709] flex items-center justify-center hover:opacity-90 active:scale-95 transition-all font-bold cursor-pointer"
              style={{ backgroundColor: accentColor }}
              title={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current text-[#070709]" />
              ) : (
                <Play className="w-4 h-4 fill-current text-[#070709] ml-0.5" />
              )}
            </button>

            <button
              onClick={onNextTrack}
              className="text-[#9b9a96] hover:text-white p-1.5 transition-colors cursor-pointer"
              title="Next Song"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>
          </div>

          <div className="w-full flex items-center gap-2.5">
            <span className="text-[11px] font-mono tabular-nums text-[#84837e] w-9 text-right shrink-0">
              {formatTime(currentTimeMs)}
            </span>

            <div
              ref={progressBarRef}
              onClick={handleProgressBarClick}
              className="relative flex-1 h-5 flex items-center cursor-pointer group"
            >
              <div className="w-full h-[3px] bg-white/14 overflow-hidden">
                <div
                  className="h-full transition-[width] duration-75"
                  style={{
                    width: `${progressPercent}%`,
                    backgroundColor: accentColor,
                  }}
                />
              </div>
              <div
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 bg-[#f5f3ee] opacity-0 group-hover:opacity-100 transition-opacity"
                style={{ left: `${progressPercent}%` }}
              />
            </div>

            <span className="text-[11px] font-mono tabular-nums text-[#84837e] w-9 shrink-0">
              {formatTime(duration)}
            </span>
          </div>
        </div>

        {/* Right Column (Desktop): Volume, Presets, Search & Install */}
        <div className="hidden md:flex items-center justify-end gap-2 w-1/4 min-w-[200px]">
          <div className="hidden xl:block">
            <select
              value={currentTrack.title}
              onChange={(e) => {
                const selected = presetTracks.find((t) => t.title === e.target.value);
                if (selected) onSelectTrack(selected);
              }}
              aria-label="Quick track selector"
              className="h-8 bg-[#0e0f14] text-xs font-mono text-[#d4d3ce] border border-white/12 rounded-sm px-2 focus:outline-none cursor-pointer max-w-[150px]"
            >
              {presetTracks.map((t) => (
                <option key={t.uri} value={t.title}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>

          {onToggleMute && (
            <div className="flex items-center gap-1.5 px-2 h-8 bg-[#0e0f14] border border-white/12 rounded-sm">
              <button
                onClick={onToggleMute}
                className="text-[#9b9a96] hover:text-white p-0.5 transition-colors cursor-pointer"
                title={isMuted ? 'Unmute Audio' : 'Mute Audio'}
              >
                {isMuted ? (
                  <VolumeX className="w-3.5 h-3.5 text-[#d4ff3a]" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>
              {onVolumeChange && (
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={isMuted ? 0 : volume}
                  onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                  className="w-14 h-1 accent-[#d4ff3a] bg-white/15 cursor-pointer"
                  title="Simulator Volume"
                />
              )}
            </div>
          )}

          <button
            onClick={onOpenSearch}
            className="h-8 px-2.5 text-[#d4d3ce] hover:text-white bg-[#0e0f14] border border-white/12 hover:border-white/30 rounded-sm inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider transition-colors cursor-pointer"
            title="Search any song on LRCLIB"
          >
            <Search className="w-3.5 h-3.5" style={{ color: accentColor }} />
            <span className="hidden lg:inline">Search</span>
          </button>

          <button
            onClick={onOpenExport}
            className="h-8 px-2.5 text-[#070709] rounded-sm inline-flex items-center gap-1.5 text-xs font-bold font-mono uppercase tracking-wider transition-opacity hover:opacity-90 cursor-pointer"
            style={{ backgroundColor: accentColor }}
            title="Install in Spotify / Spicetify"
          >
            <Terminal className="w-3.5 h-3.5 text-[#070709]" />
            <span className="hidden lg:inline">Install</span>
          </button>
        </div>
      </div>
    </footer>
  );
};
