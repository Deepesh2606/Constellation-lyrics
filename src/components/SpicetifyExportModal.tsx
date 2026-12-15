import React, { useState } from 'react';
import {
  X,
  Check,
  Copy,
  Terminal,
  FolderCheck,
  FileCode,
  Download,
} from 'lucide-react';

interface SpicetifyExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  manifestContent: string;
  indexContent: string;
}

export const SpicetifyExportModal: React.FC<SpicetifyExportModalProps> = ({
  isOpen,
  onClose,
  manifestContent,
  indexContent,
}) => {
  const [activeTab, setActiveTab] = useState<'guide' | 'manifest' | 'index'>('guide');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!isOpen) return null;

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const downloadFile = (content: string, filename: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const cliCommands = `spicetify config custom_apps constellation\nspicetify apply`;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4">
      <div className="bg-[#0b0c10] border border-white/14 rounded-sm w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between bg-[#0e0f14]">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#d4ff3a] mb-0.5">
              Spicetify Custom App
            </p>
            <h2 className="font-display font-bold text-base sm:text-lg text-[#f5f3ee]">
              Install &amp; Export Constellation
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

        {/* Tabs & File Downloads */}
        <div className="flex flex-wrap items-center justify-between border-b border-white/10 px-5 bg-[#090a0e] gap-2">
          <div className="flex overflow-x-auto">
            {[
              { id: 'guide', label: 'Install Guide', icon: FolderCheck },
              { id: 'manifest', label: 'manifest.json', icon: FileCode },
              { id: 'index', label: 'index.js', icon: Terminal },
            ].map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id as 'guide' | 'manifest' | 'index')}
                  className={`py-3 px-3.5 text-xs font-mono uppercase tracking-wider border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    active
                      ? 'border-[#d4ff3a] text-[#d4ff3a] font-bold'
                      : 'border-transparent text-[#9b9a96] hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 py-2">
            <button
              onClick={() => downloadFile(manifestContent, 'manifest.json', 'application/json')}
              className="px-2.5 py-1.5 bg-[#121319] hover:border-[#d4ff3a] text-[#e5e4df] text-[11px] font-mono rounded-sm border border-white/12 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3 h-3 text-[#d4ff3a]" />
              manifest.json
            </button>
            <button
              onClick={() => downloadFile(indexContent, 'index.js', 'application/javascript')}
              className="px-2.5 py-1.5 bg-[#121319] hover:border-[#d4ff3a] text-[#e5e4df] text-[11px] font-mono rounded-sm border border-white/12 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3 h-3 text-[#d4ff3a]" />
              index.js
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {activeTab === 'guide' && (
            <div className="space-y-5 text-sm">
              <div className="border border-white/10 bg-[#070709] p-4 sm:p-5 space-y-4">
                <h3 className="font-display font-bold text-base text-[#f5f3ee]">
                  01 · Copy files into your Spicetify CustomApps folder
                </h3>
                <p className="text-xs text-[#9b9a96] leading-relaxed">
                  Create a <code className="font-mono text-[#d4ff3a]">constellation</code> directory
                  inside your Spicetify CustomApps path and place both{' '}
                  <code className="font-mono text-[#f5f3ee]">manifest.json</code> and{' '}
                  <code className="font-mono text-[#f5f3ee]">index.js</code> inside it:
                </p>

                <div className="space-y-2 text-xs">
                  <div className="bg-[#0e0f14] p-3 border border-white/10 font-mono text-[#e5e4df] flex items-center justify-between gap-2">
                    <div className="overflow-x-auto">
                      <span className="text-[#84837e] font-sans text-[11px] block mb-0.5">
                        macOS / Linux
                      </span>
                      ~/.config/spicetify/CustomApps/constellation/
                    </div>
                    <button
                      onClick={() =>
                        copyToClipboard('~/.config/spicetify/CustomApps/constellation/', 'path-nix')
                      }
                      className="text-[#9b9a96] hover:text-[#d4ff3a] p-1.5 shrink-0 cursor-pointer"
                      title="Copy Path"
                    >
                      {copiedKey === 'path-nix' ? (
                        <Check className="w-3.5 h-3.5 text-[#d4ff3a]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="bg-[#0e0f14] p-3 border border-white/10 font-mono text-[#e5e4df] flex items-center justify-between gap-2">
                    <div className="overflow-x-auto">
                      <span className="text-[#84837e] font-sans text-[11px] block mb-0.5">
                        Windows
                      </span>
                      %appdata%\spicetify\CustomApps\constellation\
                    </div>
                    <button
                      onClick={() =>
                        copyToClipboard('%appdata%\\spicetify\\CustomApps\\constellation\\', 'path-win')
                      }
                      className="text-[#9b9a96] hover:text-[#d4ff3a] p-1.5 shrink-0 cursor-pointer"
                      title="Copy Path"
                    >
                      {copiedKey === 'path-win' ? (
                        <Check className="w-3.5 h-3.5 text-[#d4ff3a]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="border border-white/10 bg-[#070709] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-base text-[#f5f3ee]">
                    02 · Register &amp; apply via Spicetify CLI
                  </h3>
                  <button
                    onClick={() => copyToClipboard(cliCommands, 'cli')}
                    className="flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#d4ff3a] hover:underline cursor-pointer"
                  >
                    {copiedKey === 'cli' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'cli' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="bg-[#0e0f14] p-3.5 border border-white/10 font-mono text-xs text-[#d4ff3a] overflow-x-auto leading-relaxed">
                  {cliCommands}
                </pre>
                <p className="text-xs text-[#9b9a96]">
                  Restart Spotify Desktop and open <strong>Constellation</strong> from the left
                  navigation sidebar while any song is playing.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'manifest' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#9b9a96] font-mono">
                  CustomApps/constellation/manifest.json
                </span>
                <button
                  onClick={() => copyToClipboard(manifestContent, 'manifest')}
                  className="px-3 py-1.5 bg-[#121319] hover:border-[#d4ff3a] text-xs font-mono text-[#e5e4df] rounded-sm border border-white/12 flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedKey === 'manifest' ? (
                    <Check className="w-3 h-3 text-[#d4ff3a]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  {copiedKey === 'manifest' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="p-4 bg-[#070709] border border-white/10 text-xs font-mono text-[#d4ff3a] overflow-x-auto max-h-[460px]">
                {manifestContent}
              </pre>
            </div>
          )}

          {activeTab === 'index' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#9b9a96] font-mono">
                  CustomApps/constellation/index.js
                </span>
                <button
                  onClick={() => copyToClipboard(indexContent, 'index')}
                  className="px-3 py-1.5 bg-[#121319] hover:border-[#d4ff3a] text-xs font-mono text-[#e5e4df] rounded-sm border border-white/12 flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedKey === 'index' ? (
                    <Check className="w-3 h-3 text-[#d4ff3a]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  {copiedKey === 'index' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="p-4 bg-[#070709] border border-white/10 text-xs font-mono text-[#d4d3ce] overflow-x-auto max-h-[460px]">
                {indexContent}
              </pre>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-white/10 bg-[#090a0e] flex items-center justify-between">
          <span className="text-[11px] font-mono text-[#84837e]">
            LRCLIB Synced Lyrics · #070709 · #d4ff3a
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-[#d4ff3a] text-[#070709] font-mono font-bold uppercase tracking-wider text-xs rounded-sm hover:bg-[#e1ff73] transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
