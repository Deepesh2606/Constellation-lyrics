import React, { useState } from 'react';
import { Search, Music, X, FileText } from 'lucide-react';
import { searchLRCLIB } from '../utils/lrclib';
import { LRCLibSearchResult, TrackInfo } from '../types';

interface TrackSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectResult: (track: TrackInfo, lrc: string) => void;
  onCustomLrcSubmit: (title: string, artist: string, lrc: string) => void;
}

export const TrackSearchModal: React.FC<TrackSearchModalProps> = ({
  isOpen,
  onClose,
  onSelectResult,
  onCustomLrcSubmit,
}) => {
  const [tab, setTab] = useState<'search' | 'custom'>('search');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<LRCLibSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searched, setSearched] = useState(false);

  const [customTitle, setCustomTitle] = useState('Cosmic Melody');
  const [customArtist, setCustomArtist] = useState('Starlight Ensemble');
  const [customLrcText, setCustomLrcText] = useState(
    `[00:00.00] Drift through the silent starlight\n[00:04.50] Galaxies whisper into the dark\n[00:09.20] Glowing constellations ignite the night\n[00:14.00] In a lime green electric spark\n[00:19.50] Floating endless across the cosmic void\n[00:25.00] Where melody turns to stardust`
  );

  if (!isOpen) return null;

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!query.trim()) return;

    setIsSearching(true);
    setSearched(true);
    const res = await searchLRCLIB(query);
    setResults(res);
    setIsSearching(false);
  };

  const handlePickResult = (item: LRCLibSearchResult) => {
    if (!item.syncedLyrics) return;
    const track: TrackInfo = {
      title: item.trackName,
      artist: item.artistName,
      album: item.albumName,
      durationMs: item.duration * 1000,
      uri: `lrclib:${item.id}`,
    };
    onSelectResult(track, item.syncedLyrics);
    onClose();
  };

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customLrcText.trim()) return;
    onCustomLrcSubmit(customTitle, customArtist, customLrcText);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4">
      <div className="bg-[#0b0c10] border border-white/14 rounded-sm w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between bg-[#0e0f14]">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#d4ff3a] mb-0.5">
              LRCLIB Database
            </p>
            <h2 className="font-display font-bold text-base sm:text-lg text-[#f5f3ee]">
              Find Synced Lyrics
            </h2>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 text-[#9b9a96] hover:text-white border border-white/10 hover:border-white/30 rounded-sm flex items-center justify-center transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-white/10 px-5 bg-[#090a0e]">
          <button
            onClick={() => setTab('search')}
            className={`py-3 px-4 text-xs font-mono uppercase tracking-wider border-b-2 transition-colors flex items-center gap-2 cursor-pointer ${
              tab === 'search'
                ? 'border-[#d4ff3a] text-[#d4ff3a] font-bold'
                : 'border-transparent text-[#9b9a96] hover:text-white'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            LRCLIB Search
          </button>
          <button
            onClick={() => setTab('custom')}
            className={`py-3 px-4 text-xs font-mono uppercase tracking-wider border-b-2 transition-colors flex items-center gap-2 cursor-pointer ${
              tab === 'custom'
                ? 'border-[#d4ff3a] text-[#d4ff3a] font-bold'
                : 'border-transparent text-[#9b9a96] hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Custom LRC
          </button>
        </div>

        {tab === 'search' && (
          <div className="p-5 flex-1 flex flex-col overflow-hidden space-y-4">
            <form onSubmit={handleSearch} className="flex gap-2">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search artist or track (e.g. Daft Punk Instant Crush)..."
                className="flex-1 bg-[#070709] border border-white/14 rounded-sm px-3.5 py-2.5 text-sm text-[#f5f3ee] placeholder-[#6f6e6a] focus:outline-none focus:border-[#d4ff3a]"
                autoFocus
              />
              <button
                type="submit"
                disabled={isSearching}
                className="px-5 py-2.5 bg-[#d4ff3a] text-[#070709] font-mono font-bold uppercase tracking-wider text-xs rounded-sm hover:bg-[#e1ff73] disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
              >
                {isSearching ? 'Searching' : 'Search'}
              </button>
            </form>

            <div className="flex-1 overflow-y-auto divide-y divide-white/[0.07] border border-white/10 bg-[#070709]">
              {results.length > 0 &&
                results.map((item) => {
                  const hasSynced = !!item.syncedLyrics;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      disabled={!hasSynced}
                      onClick={() => hasSynced && handlePickResult(item)}
                      className={`w-full p-3.5 flex items-center justify-between gap-3 text-left transition-colors ${
                        hasSynced
                          ? 'hover:bg-white/[0.04] cursor-pointer group'
                          : 'opacity-45 cursor-not-allowed'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-sm flex items-center justify-center shrink-0 border ${
                            hasSynced
                              ? 'bg-[#d4ff3a]/10 text-[#d4ff3a] border-[#d4ff3a]/30'
                              : 'bg-white/[0.03] text-[#6f6e6a] border-white/10'
                          }`}
                        >
                          <Music className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#f5f3ee] truncate group-hover:text-[#d4ff3a] transition-colors">
                            {item.trackName}
                          </p>
                          <p className="text-xs text-[#9b9a96] truncate">
                            {item.artistName} {item.albumName ? `· ${item.albumName}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 font-mono text-[11px]">
                        <span className={hasSynced ? 'text-[#d4ff3a]' : 'text-[#6f6e6a]'}>
                          {hasSynced ? 'SYNCED' : 'PLAIN'}
                        </span>
                        <span className="text-[#84837e] tabular-nums">
                          {Math.floor(item.duration / 60)}:
                          {(item.duration % 60).toString().padStart(2, '0')}
                        </span>
                      </div>
                    </button>
                  );
                })}

              {searched && !isSearching && results.length === 0 && (
                <div className="text-center py-10 text-[#9b9a96] text-sm px-4">
                  No lyrics found for &quot;{query}&quot;. Try another artist or song title.
                </div>
              )}

              {!searched && (
                <div className="text-center py-12 text-[#6f6e6a] font-mono text-xs px-4">
                  Enter an artist or track title above to query LRCLIB synced lyrics.
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'custom' && (
          <form onSubmit={handleApplyCustom} className="p-5 flex-1 flex flex-col space-y-3.5 overflow-y-auto">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#9b9a96] mb-1.5">
                  Track Title
                </label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  className="w-full bg-[#070709] border border-white/14 rounded-sm px-3 py-2 text-xs text-[#f5f3ee] focus:outline-none focus:border-[#d4ff3a]"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#9b9a96] mb-1.5">
                  Artist
                </label>
                <input
                  type="text"
                  value={customArtist}
                  onChange={(e) => setCustomArtist(e.target.value)}
                  className="w-full bg-[#070709] border border-white/14 rounded-sm px-3 py-2 text-xs text-[#f5f3ee] focus:outline-none focus:border-[#d4ff3a]"
                  required
                />
              </div>
            </div>

            <div className="flex-1 flex flex-col">
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[#9b9a96] mb-1.5">
                LRC Lyrics (<code className="text-[#d4ff3a]">[mm:ss.xx] line</code>)
              </label>
              <textarea
                value={customLrcText}
                onChange={(e) => setCustomLrcText(e.target.value)}
                rows={9}
                className="w-full flex-1 bg-[#070709] border border-white/14 rounded-sm p-3 text-xs font-mono text-[#e5e4df] focus:outline-none focus:border-[#d4ff3a] resize-none"
                placeholder="[00:00.00] First line of lyrics"
                required
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 bg-[#d4ff3a] text-[#070709] font-mono font-bold uppercase tracking-wider text-xs rounded-sm hover:bg-[#e1ff73] transition-colors cursor-pointer"
            >
              Render Custom Constellation
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
