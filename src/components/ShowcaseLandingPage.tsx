import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Upload,
  Terminal,
  Copy,
  Check,
  ArrowUpRight,
  Plus,
  Menu,
  X,
  Video,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import { ConstellationCanvas } from './ConstellationCanvas';
import { PRESET_TRACKS } from '../utils/lrclib';
import { parseLrc } from '../utils/lrcParser';
import { ConstellationSettings, DEFAULT_SETTINGS, BeaconStyle } from '../types';

interface ShowcaseLandingPageProps {
  onOpenSimulator: () => void;
}

const ACCENT_PRESETS = [
  { name: 'Acid Lime', primary: '#d4ff3a', glow: '#b8e61e', tag: 'Default' },
  { name: 'Cyber Cyan', primary: '#00f0ff', glow: '#38bdf8', tag: 'Synth' },
  { name: 'Mars Crimson', primary: '#ff3366', glow: '#f43f5e', tag: 'After Hours' },
  { name: 'Solar Amber', primary: '#fbbf24', glow: '#f59e0b', tag: 'Warm' },
  { name: 'Electric Violet', primary: '#d946ef', glow: '#c084fc', tag: 'Nebula' },
];

const BEACON_STYLES: { id: BeaconStyle; label: string }[] = [
  { id: 'reticle', label: 'Reticle' },
  { id: 'orb', label: 'Orb' },
  { id: 'ring', label: 'Ring' },
  { id: 'minimal', label: 'Star' },
];

function formatTimecode(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const ShowcaseLandingPage: React.FC<ShowcaseLandingPageProps> = ({ onOpenSimulator }) => {
  const [showcaseMode, setShowcaseMode] = useState<'live' | 'video'>('live');
  const [selectedTrackIdx, setSelectedTrackIdx] = useState(0);
  const [isLivePlaying, setIsLivePlaying] = useState(true);
  const [isLiveMuted, setIsLiveMuted] = useState(true);
  const [liveTimeMs, setLiveTimeMs] = useState(0);
  const [selectedAccentIdx, setSelectedAccentIdx] = useState(0);
  const [beaconStyle, setBeaconStyle] = useState<BeaconStyle>('reticle');

  // Video showcase states
  const [videoSrc, setVideoSrc] = useState<string>('/demo.mp4');
  const [videoError, setVideoError] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(true);
  const [isVideoPlaying, setIsVideoPlaying] = useState(true);
  const [isDragOver, setIsDragOver] = useState(false);

  // Navigation, OS installer, FAQ
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [osTab, setOsTab] = useState<'mac' | 'win'>('mac');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const videoRef = useRef<HTMLVideoElement>(null);
  const liveAudioRef = useRef<HTMLAudioElement>(null);
  const liveTimeRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrubberRef = useRef<HTMLDivElement>(null);

  const activeTrack = PRESET_TRACKS[selectedTrackIdx] || PRESET_TRACKS[0];
  const activeAccent = ACCENT_PRESETS[selectedAccentIdx] || ACCENT_PRESETS[0];
  const loopDurationMs = Math.min(activeTrack.durationMs || 30000, 95000);

  // Keep liveTimeRef mirrored for instant audio sync on user interaction
  liveTimeRef.current = liveTimeMs;

  // Memoize parsed lines so ConstellationCanvas never resets layout between frames
  const parsedLines = useMemo(() => {
    return parseLrc(activeTrack.presetLrc || '');
  }, [activeTrack.presetLrc]);

  // Memoize settings object so ConstellationCanvas receives stable references
  const liveSettings = useMemo<ConstellationSettings>(
    () => ({
      ...DEFAULT_SETTINGS,
      bgColor: '#070709',
      primaryColor: activeAccent.primary,
      glowColor: activeAccent.glow,
      beaconStyle,
      starDensity: 'medium',
      glowIntensity: 'normal',
    }),
    [activeAccent.primary, activeAccent.glow, beaconStyle]
  );

  // Keep HTMLAudioElement play/pause/mute state locked to Live Canvas controls
  useEffect(() => {
    const audio = liveAudioRef.current;
    if (!audio) return;

    audio.volume = 0.85;
    audio.muted = isLiveMuted;

    if (showcaseMode === 'live' && isLivePlaying && !isLiveMuted && activeTrack.audioUrl) {
      const targetSec = liveTimeRef.current / 1000;
      if (Math.abs(audio.currentTime - targetSec) > 0.2) {
        try {
          audio.currentTime = targetSec;
        } catch {
          // ignore if metadata not loaded yet
        }
      }
      audio.play().catch(() => {
        // Browser blocked unmuted playback before user gesture
      });
    } else {
      audio.pause();
    }
  }, [showcaseMode, isLivePlaying, isLiveMuted, activeTrack.audioUrl]);

  // Smooth 60fps clock locked directly to audio.currentTime when sound is active
  useEffect(() => {
    if (showcaseMode !== 'live' || !isLivePlaying) return;
    let rafId: number;
    let lastTimestamp = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(100, now - lastTimestamp);
      lastTimestamp = now;

      const audio = liveAudioRef.current;
      if (audio && !isLiveMuted && !audio.paused && audio.readyState >= 2) {
        const audioMs = audio.currentTime * 1000;
        liveTimeRef.current = audioMs;
        setLiveTimeMs(audioMs);
      } else {
        setLiveTimeMs((prev) => {
          const next = prev + dt;
          const wrapped = next >= loopDurationMs ? 0 : next;
          liveTimeRef.current = wrapped;
          return wrapped;
        });
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [showcaseMode, isLivePlaying, isLiveMuted, loopDurationMs]);

  const seekLiveCanvas = (ms: number) => {
    const clamped = Math.max(0, Math.min(loopDurationMs, ms));
    liveTimeRef.current = clamped;
    setLiveTimeMs(clamped);
    if (liveAudioRef.current) {
      try {
        liveAudioRef.current.currentTime = clamped / 1000;
      } catch {
        // ignore
      }
    }
  };

  const handleSelectTrack = (idx: number) => {
    setSelectedTrackIdx(idx);
    liveTimeRef.current = 0;
    setLiveTimeMs(0);
    setIsLivePlaying(true);
    if (liveAudioRef.current) {
      try {
        liveAudioRef.current.currentTime = 0;
      } catch {
        // ignore
      }
    }
  };

  const handleToggleLiveSound = () => {
    const audio = liveAudioRef.current;
    const nextMuted = !isLiveMuted;
    setIsLiveMuted(nextMuted);

    if (!nextMuted && audio) {
      audio.muted = false;
      audio.volume = 0.85;
      const maxAudioSec = audio.duration && isFinite(audio.duration) ? audio.duration : loopDurationMs / 1000;
      const targetSec = (liveTimeRef.current / 1000) % maxAudioSec;
      try {
        audio.currentTime = targetSec;
      } catch {
        // ignore
      }
      setIsLivePlaying(true);
      audio.play().catch(() => {});
    } else if (audio) {
      audio.muted = true;
      audio.pause();
    }
  };

  const handleScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!scrubberRef.current) return;
    const rect = scrubberRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekLiveCanvas(ratio * loopDurationMs);
  };

  const copyCommand = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleVideoFile = (file: File) => {
    if (!file.type.startsWith('video/')) return;
    const url = URL.createObjectURL(file);
    setVideoSrc(url);
    setVideoError(false);
    setShowcaseMode('video');
    setIsVideoMuted(false);
    setIsVideoPlaying(true);
    setTimeout(() => {
      videoRef.current?.play().catch(() => {});
    }, 80);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleVideoFile(file);
  };

  const toggleVideoPlay = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      videoRef.current.play().catch(() => {});
      setIsVideoPlaying(true);
    } else {
      videoRef.current.pause();
      setIsVideoPlaying(false);
    }
  };

  const toggleVideoMute = () => {
    if (!videoRef.current) return;
    const nextMuted = !isVideoMuted;
    videoRef.current.muted = nextMuted;
    setIsVideoMuted(nextMuted);
    if (!nextMuted && videoRef.current.paused) {
      videoRef.current.play().catch(() => {});
      setIsVideoPlaying(true);
    }
  };

  const installSteps = useMemo(
    () =>
      osTab === 'mac'
        ? [
            {
              num: '01',
              title: 'Install Spicetify CLI',
              desc: 'If Spicetify is not yet configured on macOS or Linux, install the CLI first.',
              cmd: 'curl -fsSL https://raw.githubusercontent.com/spicetify/cli/main/install.sh | sh',
            },
            {
              num: '02',
              title: 'Clone Repository',
              desc: 'Download the Constellation source directly from GitHub.',
              cmd: 'git clone https://github.com/Deepesh12369/constellation---spicetify-synced-lyrics.git',
            },
            {
              num: '03',
              title: 'Copy Into CustomApps',
              desc: 'Place the custom app folder inside your Spicetify configuration directory.',
              cmd: 'mkdir -p ~/.config/spicetify/CustomApps/constellation && cp -r constellation---spicetify-synced-lyrics/CustomApps/constellation/* ~/.config/spicetify/CustomApps/constellation/',
            },
            {
              num: '04',
              title: 'Register & Apply',
              desc: 'Enable Constellation in your Spicetify config and patch the Spotify desktop client.',
              cmd: 'spicetify config custom_apps constellation && spicetify apply',
            },
            {
              num: '05',
              title: 'Launch Inside Spotify',
              desc: 'Open Spotify Desktop, start any track, and select Constellation from your left navigation sidebar.',
              cmd: null,
            },
          ]
        : [
            {
              num: '01',
              title: 'Install Spicetify CLI',
              desc: 'Run the official Spicetify PowerShell installer on Windows.',
              cmd: 'iwr -useb https://raw.githubusercontent.com/spicetify/cli/main/install.ps1 | iex',
            },
            {
              num: '02',
              title: 'Clone Repository',
              desc: 'Pull the Constellation files to your local machine.',
              cmd: 'git clone https://github.com/Deepesh12369/constellation---spicetify-synced-lyrics.git',
            },
            {
              num: '03',
              title: 'Copy Into CustomApps',
              desc: 'Move the constellation custom app folder into your AppData Spicetify directory.',
              cmd: 'Copy-Item -Recurse -Force ".\\constellation---spicetify-synced-lyrics\\CustomApps\\constellation" "$env:APPDATA\\spicetify\\CustomApps\\constellation"',
            },
            {
              num: '04',
              title: 'Register & Apply',
              desc: 'Enable Constellation and apply changes to Spotify Desktop.',
              cmd: 'spicetify config custom_apps constellation; spicetify apply',
            },
            {
              num: '05',
              title: 'Launch Inside Spotify',
              desc: 'Restart Spotify Desktop, play any song, and open Constellation from the sidebar.',
              cmd: null,
            },
          ],
    [osTab]
  );

  const faqs = [
    {
      q: 'Does Constellation require Spotify Premium or API keys?',
      a: 'No. Synced lyrics are fetched directly from the open LRCLIB database using plain fetch requests, and track metadata is read locally from Spicetify.Player.data.',
    },
    {
      q: 'Why does a song occasionally show "No lyrics found"?',
      a: 'Constellation queries LRCLIB by exact track, artist, album, and duration, then falls back to fuzzy search. Instrumental or brand-new releases without community-synced LRC files display a clean fallback state.',
    },
    {
      q: 'How do I customize star shapes, glow intensity, or fonts?',
      a: 'Open the visual workbench inside the simulator or Spotify custom app to change star geometry, typography, bloom strength, starfield density, and camera smoothness. Changes persist automatically.',
    },
    {
      q: 'Will it break my existing Spicetify theme?',
      a: 'Every rule is scoped to #spicetify-constellation-root so colors, fonts, and layout stay contained inside the Constellation view without leaking into Spotify’s native sidebar or player chrome.',
    },
  ];

  const progressPct = Math.min(100, Math.max(0, (liveTimeMs / loopDurationMs) * 100));

  const handleOpenFullSimulator = () => {
    liveAudioRef.current?.pause();
    onOpenSimulator();
  };

  return (
    <div className="min-h-screen bg-[#070709] text-[#f5f3ee] selection:bg-[#d4ff3a] selection:text-[#070709] overflow-x-clip">
      {/* Synced Live Canvas Audio Engine */}
      <audio
        ref={liveAudioRef}
        src={activeTrack.audioUrl || undefined}
        loop
        preload="auto"
      />
      {/* Subtle Architectural Coordinate Grid Backdrop */}
      <div
        className="fixed inset-0 pointer-events-none opacity-[0.035] z-0"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(245,243,238,0.5) 1px, transparent 1px), linear-gradient(to bottom, rgba(245,243,238,0.5) 1px, transparent 1px)',
          backgroundSize: '72px 72px',
        }}
      />

      {/* 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-50 h-16 bg-[#070709]/92 backdrop-blur-md border-b border-white/[0.09]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#top"
            className="flex items-center gap-2.5 text-[#f5f3ee] hover:text-[#d4ff3a] transition-colors shrink-0"
          >
            <svg width="24" height="24" viewBox="0 0 64 64" fill="none" aria-hidden="true">
              <rect width="64" height="64" rx="14" fill="#070709" />
              <rect x="1.5" y="1.5" width="61" height="61" rx="12.5" stroke="#d4ff3a" strokeOpacity="0.4" strokeWidth="2" />
              <path d="M14 46 L26 26 L40 36 L50 16" stroke="#d4ff3a" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="14" cy="46" r="4" fill="#f5f3ee" />
              <circle cx="26" cy="26" r="4.5" fill="#d4ff3a" />
              <circle cx="40" cy="36" r="4" fill="#f5f3ee" />
              <path d="M50 7 L52 14 L59 16 L52 18 L50 25 L48 18 L41 16 L48 14 Z" fill="#d4ff3a" />
              <circle cx="50" cy="16" r="2.2" fill="#070709" />
            </svg>
            <span className="font-display font-extrabold text-sm tracking-[0.16em] uppercase">
              Constellation
            </span>
          </a>

          {/* Zone 2: Center Navigation (4 links) */}
          <nav className="hidden md:flex items-center gap-8 text-[13px] font-medium text-[#9b9a96]">
            <a href="#stage" className="hover:text-[#f5f3ee] transition-colors">
              Live Stage
            </a>
            <a href="#architecture" className="hover:text-[#f5f3ee] transition-colors">
              Architecture
            </a>
            <a href="#install" className="hover:text-[#f5f3ee] transition-colors">
              Install
            </a>
            <a href="#faq" className="hover:text-[#f5f3ee] transition-colors">
              FAQ
            </a>
          </nav>

          {/* Zone 3: Single Primary CTA + Mobile Toggle */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleOpenFullSimulator}
              className="hidden sm:inline-flex items-center gap-1.5 h-10 px-4 bg-[#d4ff3a] hover:bg-[#e1ff73] text-[#070709] text-xs font-bold uppercase tracking-[0.08em] rounded-sm transition-colors cursor-pointer"
            >
              Open Simulator
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden inline-flex items-center justify-center w-11 h-11 text-[#f5f3ee] border border-white/12 rounded-sm hover:border-white/30 transition-colors cursor-pointer"
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-b border-white/12 bg-[#0b0c10] px-4 py-4 space-y-1">
            {[
              { label: 'Live Stage', href: '#stage' },
              { label: 'Architecture', href: '#architecture' },
              { label: 'Install', href: '#install' },
              { label: 'FAQ', href: '#faq' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between min-h-11 px-2 text-sm font-medium text-[#d4d3ce] hover:text-[#d4ff3a] border-b border-white/[0.06] last:border-b-0"
              >
                <span>{item.label}</span>
                <ArrowUpRight className="w-4 h-4 opacity-50" />
              </a>
            ))}
            <div className="pt-3">
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleOpenFullSimulator();
                }}
                className="w-full min-h-11 bg-[#d4ff3a] text-[#070709] text-xs font-bold uppercase tracking-[0.1em] rounded-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                Open Full Simulator
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="top" className="relative z-10">
        {/* HERO MASTHEAD */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-14 lg:pt-18 pb-8 sm:pb-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-end">
            <div className="lg:col-span-8">
              <p className="font-mono text-[11px] sm:text-xs uppercase tracking-[0.18em] text-[#9b9a96] mb-4">
                Spicetify Custom App · LRCLIB Synced Lyrics · Real-Time SVG
              </p>
              <h1
                className="font-display font-extrabold tracking-[-0.035em] leading-[0.94] text-[#f5f3ee] uppercase"
                style={{ fontSize: 'clamp(2.5rem, 6.2vw, 5.2rem)' }}
              >
                Spotify lyrics,
                <br />
                drawn in{' '}
                <span className="font-editorial italic font-normal lowercase tracking-normal text-[#d4ff3a]">
                  starlight.
                </span>
              </h1>
            </div>

            <div className="lg:col-span-4 flex flex-col gap-5 lg:pb-1.5">
              <p className="text-sm sm:text-[15px] leading-relaxed text-[#a8a7a2]">
                Every word plots as a luminous star node connected along its lyric line. A
                camera-tracked beacon glides in real time with your Spotify playback.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={handleOpenFullSimulator}
                  className="min-h-11 px-5 bg-[#d4ff3a] hover:bg-[#e1ff73] text-[#070709] text-xs font-bold uppercase tracking-[0.09em] rounded-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  Launch Web Simulator
                  <ArrowUpRight className="w-4 h-4" />
                </button>
                <a
                  href="#install"
                  className="min-h-11 px-5 border border-white/18 hover:border-white/45 text-[#f5f3ee] text-xs font-semibold uppercase tracking-[0.09em] rounded-sm inline-flex items-center gap-2 transition-colors"
                >
                  <Terminal className="w-3.5 h-3.5 text-[#d4ff3a]" />
                  Install CLI
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* OBSERVATORY INTERACTIVE STAGE */}
        <section id="stage" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20 sm:pb-24">
          <div className="border border-white/12 bg-[#0a0b0e] overflow-hidden">
            {/* Stage Instrument Header */}
            <div className="border-b border-white/10 px-3 sm:px-5 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[#0c0d12]">
              {/* Mode Switcher */}
              <div className="flex items-center gap-1.5 overflow-x-auto">
                <button
                  onClick={() => setShowcaseMode('live')}
                  className={`min-h-9 px-3.5 text-xs font-mono uppercase tracking-wider rounded-sm border transition-colors inline-flex items-center gap-2 shrink-0 cursor-pointer ${
                    showcaseMode === 'live'
                      ? 'bg-[#d4ff3a] text-[#070709] border-[#d4ff3a] font-bold'
                      : 'bg-transparent text-[#9b9a96] border-white/10 hover:text-[#f5f3ee] hover:border-white/25'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  01 Live Canvas
                </button>
                <button
                  onClick={() => setShowcaseMode('video')}
                  className={`min-h-9 px-3.5 text-xs font-mono uppercase tracking-wider rounded-sm border transition-colors inline-flex items-center gap-2 shrink-0 cursor-pointer ${
                    showcaseMode === 'video'
                      ? 'bg-[#d4ff3a] text-[#070709] border-[#d4ff3a] font-bold'
                      : 'bg-transparent text-[#9b9a96] border-white/10 hover:text-[#f5f3ee] hover:border-white/25'
                  }`}
                >
                  <Video className="w-3.5 h-3.5" />
                  02 Demo Reel
                </button>
              </div>

              {/* Contextual Controls */}
              {showcaseMode === 'live' ? (
                <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                  {/* Track Picker */}
                  <div className="flex items-center gap-1 overflow-x-auto max-w-full">
                    {PRESET_TRACKS.map((track, idx) => (
                      <button
                        key={track.uri}
                        onClick={() => handleSelectTrack(idx)}
                        className={`min-h-8 px-2.5 text-[11px] font-mono rounded-sm border transition-colors whitespace-nowrap cursor-pointer ${
                          selectedTrackIdx === idx
                            ? 'border-[#d4ff3a]/70 bg-[#d4ff3a]/12 text-[#d4ff3a]'
                            : 'border-white/10 text-[#9b9a96] hover:text-[#f5f3ee] hover:border-white/25'
                        }`}
                      >
                        {track.title}
                      </button>
                    ))}
                  </div>

                  {/* Beacon Style Toggle (Desktop) */}
                  <div className="hidden xl:flex items-center border border-white/10 rounded-sm overflow-hidden">
                    {BEACON_STYLES.map((style) => (
                      <button
                        key={style.id}
                        onClick={() => setBeaconStyle(style.id)}
                        className={`px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider transition-colors cursor-pointer ${
                          beaconStyle === style.id
                            ? 'bg-white/14 text-[#f5f3ee]'
                            : 'text-[#84837e] hover:text-[#f5f3ee]'
                        }`}
                      >
                        {style.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-8 px-3 border border-white/15 hover:border-[#d4ff3a] text-xs font-mono text-[#d4d3ce] hover:text-[#d4ff3a] rounded-sm inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Load Local Video
                  </button>
                </div>
              )}
            </div>

            {/* Main Viewport */}
            <div className="relative w-full h-[420px] sm:h-[500px] lg:h-[580px] bg-[#070709]">
              {showcaseMode === 'live' ? (
                <ConstellationCanvas
                  embedded
                  parsedLines={parsedLines}
                  currentTimeMs={liveTimeMs}
                  durationMs={activeTrack.durationMs}
                  isPlaying={isLivePlaying}
                  trackTitle={activeTrack.title}
                  trackArtist={activeTrack.artist}
                  trackAlbum={activeTrack.album}
                  coverUrl={activeTrack.coverUrl}
                  isLoadingLyrics={false}
                  errorLyrics={null}
                  settings={liveSettings}
                  onWordClick={(ms) => {
                    seekLiveCanvas(ms);
                    setIsLivePlaying(true);
                  }}
                />
              ) : (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOver(true);
                  }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={handleDrop}
                  className={`relative w-full h-full flex items-center justify-center transition-colors ${
                    isDragOver ? 'bg-[#d4ff3a]/10' : 'bg-[#070709]'
                  }`}
                >
                  {!videoError ? (
                    <>
                      <video
                        ref={videoRef}
                        src={videoSrc}
                        autoPlay
                        loop
                        muted={isVideoMuted}
                        playsInline
                        onError={() => setVideoError(true)}
                        onClick={toggleVideoPlay}
                        className="w-full h-full object-contain cursor-pointer"
                      />
                      <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-2 pointer-events-none">
                        <div className="flex items-center gap-2 pointer-events-auto">
                          <button
                            onClick={toggleVideoPlay}
                            className="min-h-10 min-w-10 bg-[#0b0c10]/90 border border-white/15 hover:border-white/40 text-white rounded-sm flex items-center justify-center cursor-pointer"
                            title={isVideoPlaying ? 'Pause video' : 'Play video'}
                          >
                            {isVideoPlaying ? (
                              <Pause className="w-4 h-4" />
                            ) : (
                              <Play className="w-4 h-4 ml-0.5" />
                            )}
                          </button>
                          <button
                            onClick={toggleVideoMute}
                            className="min-h-10 px-3 bg-[#0b0c10]/90 border border-white/15 hover:border-[#d4ff3a] text-xs font-mono text-white rounded-sm inline-flex items-center gap-2 cursor-pointer"
                          >
                            {isVideoMuted ? (
                              <>
                                <VolumeX className="w-4 h-4 text-[#d4ff3a]" />
                                Unmute
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-4 h-4 text-[#d4ff3a]" />
                                Sound On
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="max-w-md mx-auto px-6 text-center space-y-5">
                      <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#9b9a96]">
                        Screen Recording Preview
                      </p>
                      <h3 className="font-display font-bold text-xl sm:text-2xl text-[#f5f3ee]">
                        Drop a Spotify clip to preview it in frame.
                      </h3>
                      <p className="text-sm text-[#9b9a96] leading-relaxed">
                        Add <code className="font-mono text-[#d4ff3a]">public/demo.mp4</code> to
                        bundle a permanent demo reel, or drop a local MP4 / WebM capture here.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                        <button
                          onClick={() => fileInputRef.current?.click()}
                          className="min-h-11 px-4 bg-[#d4ff3a] text-[#070709] text-xs font-bold uppercase tracking-wider rounded-sm inline-flex items-center gap-2 cursor-pointer"
                        >
                          <Upload className="w-4 h-4" />
                          Choose Video File
                        </button>
                        <button
                          onClick={() => setShowcaseMode('live')}
                          className="min-h-11 px-4 border border-white/18 hover:border-white/40 text-[#f5f3ee] text-xs font-semibold uppercase tracking-wider rounded-sm cursor-pointer"
                        >
                          Back to Live Canvas
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleVideoFile(file);
                }}
                className="hidden"
              />
            </div>

            {/* Stage Bottom Telemetry & Scrubber Bar (Live Mode) */}
            {showcaseMode === 'live' && (
              <div className="border-t border-white/10 px-3 sm:px-5 py-3 bg-[#0c0d12] flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
                <div className="flex items-center justify-between sm:justify-start gap-3 shrink-0">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setIsLivePlaying((p) => !p)}
                      className="w-10 h-10 bg-[#d4ff3a] hover:bg-[#e1ff73] text-[#070709] rounded-sm flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      title={isLivePlaying ? 'Pause constellation' : 'Play constellation'}
                    >
                      {isLivePlaying ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      )}
                    </button>
                    <button
                      onClick={() => {
                        seekLiveCanvas(0);
                        setIsLivePlaying(true);
                      }}
                      className="w-10 h-10 border border-white/12 hover:border-white/30 text-[#9b9a96] hover:text-[#f5f3ee] rounded-sm flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      title="Restart track"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    {activeTrack.audioUrl && (
                      <button
                        onClick={handleToggleLiveSound}
                        className={`h-10 px-3 border rounded-sm inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider transition-colors cursor-pointer shrink-0 ${
                          !isLiveMuted
                            ? 'border-[#d4ff3a]/70 bg-[#d4ff3a]/14 text-[#d4ff3a]'
                            : 'border-white/15 bg-[#070709] text-[#f5f3ee] hover:border-[#d4ff3a]'
                        }`}
                        title={isLiveMuted ? 'Unmute synced track audio' : 'Mute track audio'}
                      >
                        {isLiveMuted ? (
                          <>
                            <VolumeX className="w-3.5 h-3.5 text-[#d4ff3a]" />
                            <span>Sound</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3.5 h-3.5 text-[#d4ff3a]" />
                            <span>Synced</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-[#f5f3ee] truncate max-w-[160px] sm:max-w-[190px]">
                      {activeTrack.title}
                    </div>
                    <div className="text-[11px] text-[#9b9a96] truncate max-w-[160px] sm:max-w-[190px]">
                      {activeTrack.artist}
                    </div>
                  </div>
                </div>

                {/* Clickable Scrubber */}
                <div className="flex-1 flex items-center gap-3">
                  <span className="font-mono text-[11px] tabular-nums text-[#9b9a96] w-9 text-right shrink-0">
                    {formatTimecode(liveTimeMs)}
                  </span>
                  <div
                    ref={scrubberRef}
                    onClick={handleScrub}
                    className="relative flex-1 h-7 flex items-center cursor-pointer group"
                    role="slider"
                    aria-label="Seek lyric timeline"
                    aria-valuemin={0}
                    aria-valuemax={loopDurationMs}
                    aria-valuenow={Math.round(liveTimeMs)}
                  >
                    <div className="w-full h-[3px] bg-white/12 relative overflow-hidden">
                      <div
                        className="h-full transition-[width] duration-75"
                        style={{
                          width: `${progressPct}%`,
                          backgroundColor: activeAccent.primary,
                        }}
                      />
                    </div>
                    <div
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-none border border-[#070709] transition-transform group-hover:scale-125"
                      style={{
                        left: `${progressPct}%`,
                        backgroundColor: activeAccent.primary,
                      }}
                    />
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-[#9b9a96] w-9 shrink-0">
                    {formatTimecode(loopDurationMs)}
                  </span>
                </div>

                <button
                  onClick={handleOpenFullSimulator}
                  className="hidden md:inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#d4ff3a] hover:underline shrink-0 cursor-pointer"
                >
                  Full Audio &amp; Search
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </section>

        {/* SECTION 2: ENGINE ARCHITECTURE (ASYMMETRIC EDITORIAL HAIRLINE GRID) */}
        <section id="architecture" className="border-t border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-18 sm:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end mb-12 sm:mb-14">
              <div className="lg:col-span-7">
                <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#d4ff3a] mb-3">
                  01 / Engine Architecture
                </p>
                <h2
                  className="font-display font-extrabold tracking-[-0.03em] leading-[1.02] text-[#f5f3ee]"
                  style={{ fontSize: 'clamp(1.85rem, 3.8vw, 3.1rem)' }}
                >
                  Built for rhythm, not static lyric walls.
                </h2>
              </div>
              <p className="lg:col-span-5 text-sm sm:text-[15px] text-[#9b9a96] leading-relaxed">
                Constellation turns raw LRC timestamps into deterministic celestial geometry. Every
                animation frame reads Spotify&apos;s playback clock and lerps the viewport cleanly
                from word to word.
              </p>
            </div>

            {/* Asymmetric 12-Col Architectural Grid */}
            <div className="border border-white/10">
              {/* Row 1: 7-col Vector Diagram + 5-col Interactive Chroma Inspector */}
              <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/10">
                {/* Wide Feature: Linear Vector Sync */}
                <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-8 bg-[#0a0b0f]">
                  <div>
                    <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.14em] text-[#84837e] mb-4">
                      <span>01 · Linear Interpolation</span>
                      <span>requestAnimationFrame</span>
                    </div>
                    <h3 className="font-display font-bold text-xl sm:text-2xl text-[#f5f3ee] mb-3">
                      Sub-frame word beacons &amp; camera tracking
                    </h3>
                    <p className="text-sm text-[#9b9a96] leading-relaxed max-w-xl">
                      Each LRC line is split into timed word nodes spaced along a collision-free
                      spiral. A live beacon travels smoothly along the connecting vector between the
                      current and next word, pausing automatically when Spotify pauses.
                    </p>
                  </div>

                  {/* Bespoke Schematic Vector Diagram */}
                  <div className="border border-white/[0.08] bg-[#070709] p-4 sm:p-5">
                    <svg
                      viewBox="0 0 560 150"
                      className="w-full h-auto block"
                      role="img"
                      aria-label="Schematic diagram of constellation word nodes and linear interpolation path"
                    >
                      {/* Coordinate crosshairs */}
                      <line x1="0" y1="75" x2="560" y2="75" stroke="rgba(255,255,255,0.06)" strokeDasharray="3 5" />
                      <line x1="185" y1="0" x2="185" y2="150" stroke="rgba(255,255,255,0.06)" strokeDasharray="3 5" />
                      <line x1="365" y1="0" x2="365" y2="150" stroke="rgba(255,255,255,0.06)" strokeDasharray="3 5" />

                      {/* Completed vector segment */}
                      <line x1="56" y1="106" x2="185" y2="54" stroke="#d4ff3a" strokeWidth="1.5" strokeOpacity="0.65" />
                      {/* Active interpolated progress vector */}
                      <line x1="185" y1="54" x2="310" y2="83" stroke="#d4ff3a" strokeWidth="2.2" />
                      {/* Upcoming dimmed segments */}
                      <line x1="310" y1="83" x2="365" y2="96" stroke="rgba(255,255,255,0.2)" strokeWidth="1.2" strokeDasharray="4 4" />
                      <line x1="365" y1="96" x2="496" y2="42" stroke="rgba(255,255,255,0.16)" strokeWidth="1.2" strokeDasharray="4 4" />

                      {/* Node 1 (Past) */}
                      <circle cx="56" cy="106" r="4" fill="#d4ff3a" fillOpacity="0.7" />
                      <text x="56" y="130" textAnchor="middle" fill="#9b9a96" fontSize="11" fontFamily="JetBrains Mono, monospace">
                        00:50.8 · LOOK
                      </text>

                      {/* Node 2 (Active Start) */}
                      <circle cx="185" cy="54" r="5" fill="#d4ff3a" />
                      <text x="185" y="34" textAnchor="middle" fill="#f5f3ee" fontSize="11" fontFamily="JetBrains Mono, monospace" fontWeight="700">
                        00:51.4 · WHAT
                      </text>

                      {/* Moving Beacon */}
                      <circle cx="310" cy="83" r="11" fill="#d4ff3a" fillOpacity="0.16" stroke="#d4ff3a" strokeWidth="1.2" />
                      <circle cx="310" cy="83" r="4" fill="#d4ff3a" />
                      <text x="310" y="64" textAnchor="middle" fill="#d4ff3a" fontSize="10" fontFamily="JetBrains Mono, monospace">
                        t = 0.68
                      </text>

                      {/* Node 3 (Upcoming) */}
                      <circle cx="365" cy="96" r="3.5" fill="rgba(255,255,255,0.35)" />
                      <text x="365" y="122" textAnchor="middle" fill="#6f6e6a" fontSize="11" fontFamily="JetBrains Mono, monospace">
                        00:52.1 · YOU
                      </text>

                      {/* Node 4 (Upcoming) */}
                      <circle cx="496" cy="42" r="3.5" fill="rgba(255,255,255,0.28)" />
                      <text x="496" y="26" textAnchor="middle" fill="#6f6e6a" fontSize="11" fontFamily="JetBrains Mono, monospace">
                        00:52.9 · DONE
                      </text>
                    </svg>
                  </div>
                </div>

                {/* Narrow Feature: Interactive Chroma Palette Switcher */}
                <div className="lg:col-span-5 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6 bg-[#0a0b0f]">
                  <div>
                    <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.14em] text-[#84837e] mb-4">
                      <span>02 · Live Chroma</span>
                      <span>Interactive</span>
                    </div>
                    <h3 className="font-display font-bold text-xl sm:text-2xl text-[#f5f3ee] mb-3">
                      Test live starlight palettes
                    </h3>
                    <p className="text-sm text-[#9b9a96] leading-relaxed">
                      In Spotify, Constellation samples artwork hues across 8 color sectors. Pick a
                      swatch below to immediately tint the live observatory stage above.
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    {ACCENT_PRESETS.map((preset, idx) => {
                      const isActive = idx === selectedAccentIdx;
                      return (
                        <button
                          key={preset.name}
                          onClick={() => setSelectedAccentIdx(idx)}
                          className={`w-full min-h-11 px-3.5 py-2 border flex items-center justify-between text-left transition-colors cursor-pointer ${
                            isActive
                              ? 'border-white/35 bg-white/[0.05]'
                              : 'border-white/[0.08] hover:border-white/20 bg-[#070709]'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className="w-4 h-4 shrink-0 border border-white/20"
                              style={{ backgroundColor: preset.primary }}
                            />
                            <span className="text-xs font-semibold text-[#f5f3ee]">
                              {preset.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 font-mono text-[11px]">
                            <span className="text-[#84837e] uppercase">{preset.primary}</span>
                            {isActive && (
                              <span style={{ color: preset.primary }} className="font-bold">
                                ACTIVE
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Row 2: 3-Column Technical Specification Strip */}
              <div className="grid grid-cols-1 md:grid-cols-3 border-t border-white/10 divide-y md:divide-y-0 md:divide-x divide-white/10">
                <div className="p-6 sm:p-8 bg-[#08090c]">
                  <p className="font-mono text-[11px] text-[#d4ff3a] mb-3">03 · LRCLIB PIPELINE</p>
                  <h3 className="font-display font-bold text-lg text-[#f5f3ee] mb-2">
                    Dual-stage lookup &amp; URI cache
                  </h3>
                  <p className="text-sm text-[#9b9a96] leading-relaxed">
                    Queries <code className="font-mono text-xs text-[#d4d3ce]">/api/get</code> by
                    track duration and album first, falls back to fuzzy search, and caches synced
                    LRC lines in memory per Spotify URI.
                  </p>
                </div>

                <div className="p-6 sm:p-8 bg-[#08090c]">
                  <p className="font-mono text-[11px] text-[#d4ff3a] mb-3">04 · SCOPED STYLES</p>
                  <h3 className="font-display font-bold text-lg text-[#f5f3ee] mb-2">
                    Zero Spotify UI bleed
                  </h3>
                  <p className="text-sm text-[#9b9a96] leading-relaxed">
                    Every CSS declaration is scoped strictly beneath the custom app root container,
                    adapting cleanly to window resizes without disturbing Spotify&apos;s controls.
                  </p>
                </div>

                <div className="p-6 sm:p-8 bg-[#08090c]">
                  <p className="font-mono text-[11px] text-[#d4ff3a] mb-3">05 · WORKBENCH</p>
                  <h3 className="font-display font-bold text-lg text-[#f5f3ee] mb-2">
                    Deep visual customization
                  </h3>
                  <p className="text-sm text-[#9b9a96] leading-relaxed">
                    Switch between 5 star geometries, 6 curated typefaces, ambient star densities,
                    and a draggable, resizable floating Now Playing card.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: SPICETIFY CLI INSTALLATION */}
        <section id="install" className="border-t border-white/10 bg-[#090a0e]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-18 sm:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
              {/* Sticky Left Rail */}
              <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-6">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#d4ff3a] mb-3">
                    02 / Desktop Installation
                  </p>
                  <h2
                    className="font-display font-extrabold tracking-[-0.03em] leading-[1.03] text-[#f5f3ee] mb-4"
                    style={{ fontSize: 'clamp(1.85rem, 3.6vw, 2.9rem)' }}
                  >
                    Run natively inside Spotify.
                  </h2>
                  <p className="text-sm text-[#9b9a96] leading-relaxed">
                    Follow five terminal steps to add Constellation to your Spotify desktop sidebar.
                    No build toolchain required.
                  </p>
                </div>

                {/* OS Selector */}
                <div className="inline-grid grid-cols-2 border border-white/14 bg-[#070709] p-1 w-full sm:w-auto">
                  <button
                    onClick={() => setOsTab('mac')}
                    className={`min-h-10 px-4 text-xs font-mono uppercase tracking-wider transition-colors cursor-pointer ${
                      osTab === 'mac'
                        ? 'bg-[#d4ff3a] text-[#070709] font-bold'
                        : 'text-[#9b9a96] hover:text-[#f5f3ee]'
                    }`}
                  >
                    macOS / Linux
                  </button>
                  <button
                    onClick={() => setOsTab('win')}
                    className={`min-h-10 px-4 text-xs font-mono uppercase tracking-wider transition-colors cursor-pointer ${
                      osTab === 'win'
                        ? 'bg-[#d4ff3a] text-[#070709] font-bold'
                        : 'text-[#9b9a96] hover:text-[#f5f3ee]'
                    }`}
                  >
                    Windows
                  </button>
                </div>

                <div className="pt-2 border-t border-white/10 text-xs font-mono text-[#84837e] space-y-1.5">
                  <div>Target · CustomApps/constellation/</div>
                  <div>Files · manifest.json + index.js</div>
                </div>
              </div>

              {/* Right Stepper */}
              <div className="lg:col-span-8 border border-white/10 divide-y divide-white/10 bg-[#070709]">
                {installSteps.map((step) => (
                  <div key={step.num} className="p-5 sm:p-7 space-y-3.5">
                    <div className="flex items-baseline gap-3">
                      <span className="font-mono text-xs font-bold text-[#d4ff3a] tabular-nums">
                        {step.num}
                      </span>
                      <h3 className="font-display font-bold text-base sm:text-lg text-[#f5f3ee]">
                        {step.title}
                      </h3>
                    </div>
                    <p className="text-sm text-[#9b9a96] leading-relaxed sm:pl-7">{step.desc}</p>

                    {step.cmd && (
                      <div className="sm:pl-7">
                        <div className="flex items-stretch border border-white/12 bg-[#0c0d12]">
                          <pre className="flex-1 px-3.5 py-3 font-mono text-xs text-[#e5e4df] overflow-x-auto leading-relaxed">
                            <code>{step.cmd}</code>
                          </pre>
                          <button
                            onClick={() => copyCommand(step.cmd!, `${osTab}-${step.num}`)}
                            className="px-3.5 border-l border-white/10 hover:bg-white/[0.06] text-xs font-mono uppercase tracking-wider text-[#9b9a96] hover:text-[#d4ff3a] inline-flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
                            title="Copy command"
                          >
                            {copiedId === `${osTab}-${step.num}` ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-[#d4ff3a]" />
                                <span className="text-[#d4ff3a] hidden sm:inline">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: TECHNICAL FAQ */}
        <section id="faq" className="border-t border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-18 sm:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-4">
                <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#d4ff3a] mb-3">
                  03 / Questions
                </p>
                <h2
                  className="font-display font-extrabold tracking-[-0.03em] leading-[1.05] text-[#f5f3ee]"
                  style={{ fontSize: 'clamp(1.75rem, 3.2vw, 2.5rem)' }}
                >
                  Details &amp; compatibility.
                </h2>
              </div>

              <div className="lg:col-span-8 border-t border-white/10 divide-y divide-white/10">
                {faqs.map((item, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div key={item.q}>
                      <button
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        className="w-full py-5 min-h-14 flex items-center justify-between gap-4 text-left group cursor-pointer"
                        aria-expanded={isOpen}
                      >
                        <span className="font-display font-semibold text-base sm:text-lg text-[#f5f3ee] group-hover:text-[#d4ff3a] transition-colors">
                          {item.q}
                        </span>
                        <Plus
                          className={`w-4 h-4 shrink-0 text-[#9b9a96] transition-transform duration-200 ${
                            isOpen ? 'rotate-45 text-[#d4ff3a]' : ''
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <p className="pb-6 pr-8 text-sm text-[#9b9a96] leading-relaxed">{item.a}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* FINAL CTA STRIP */}
        <section className="border-t border-white/10 bg-[#0b0c10]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-18 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <h2 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-[#f5f3ee] mb-2">
                Test any song on LRCLIB right in your browser.
              </h2>
              <p className="text-sm text-[#9b9a96]">
                Launch the full simulator with audio previews, live lyrics search, and custom LRC
                import.
              </p>
            </div>
            <button
              onClick={handleOpenFullSimulator}
              className="min-h-12 px-6 bg-[#d4ff3a] hover:bg-[#e1ff73] text-[#070709] text-xs font-bold uppercase tracking-[0.1em] rounded-sm inline-flex items-center justify-center gap-2 transition-colors shrink-0 cursor-pointer"
            >
              Launch Full Simulator
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      </main>

      {/* QUIET ARCHITECTURAL FOOTER */}
      <footer className="border-t border-white/10 bg-[#070709]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#84837e]">
          <div className="flex items-center gap-3">
            <span className="font-display font-extrabold uppercase tracking-[0.16em] text-[#f5f3ee]">
              Constellation
            </span>
            <span className="text-white/20">/</span>
            <span className="font-mono">Spicetify Synced Lyrics</span>
          </div>

          <div className="flex flex-wrap items-center gap-5 font-mono text-[11px]">
            <a href="#stage" className="hover:text-[#f5f3ee] transition-colors">
              Live Stage
            </a>
            <a href="#architecture" className="hover:text-[#f5f3ee] transition-colors">
              Architecture
            </a>
            <a href="#install" className="hover:text-[#f5f3ee] transition-colors">
              Install
            </a>
            <button
              onClick={handleOpenFullSimulator}
              className="text-[#d4ff3a] hover:underline cursor-pointer"
            >
              Simulator
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
