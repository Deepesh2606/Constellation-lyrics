import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  ConstellationNode,
  AmbientStar,
  ParsedLine,
  ConstellationSettings,
  DEFAULT_SETTINGS,
  FONT_FAMILY_MAP,
} from '../types';
import { buildConstellationLayout, generateAmbientStars } from '../utils/constellationLayout';
import {
  Navigation,
  ZoomIn,
  ZoomOut,
  Sparkles,
  Play,
  Pause,
  SkipForward,
  Search,
  Sliders,
  Music2,
  Pin,
  X,
} from 'lucide-react';

export const FAST_BEAT_PALETTES = [
  { primary: '#00f0ff', glow: '#38bdf8', past: '#7dd3fc', name: 'Cyber Cyan' },
  { primary: '#ff2a85', glow: '#f43f5e', past: '#f472b6', name: 'Neon Orchid' },
  { primary: '#10b981', glow: '#34d399', past: '#6ee7b7', name: 'Aurora Mint' },
  { primary: '#d946ef', glow: '#c084fc', past: '#e879f9', name: 'Electric Violet' },
  { primary: '#fbbf24', glow: '#f59e0b', past: '#fcd34d', name: 'Solar Amber' },
  { primary: '#ff3366', glow: '#f43f5e', past: '#fb7185', name: 'Mars Crimson' },
  { primary: '#d4ff3a', glow: '#a4c442', past: '#bef264', name: 'Electric Lime' },
];

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return [h * 360, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 360) + 360) % 360;
  let r: number, g: number, b: number;
  if (s === 0) {
    r = g = b = l;
  } else {
    const hue2rgb = (p: number, q: number, t: number) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h / 360 + 1 / 3);
    g = hue2rgb(p, q, h / 360);
    b = hue2rgb(p, q, h / 360 - 1 / 3);
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

function createChromaPaletteFromHsl(h: number, s: number, l: number, name: string) {
  const boostS = Math.max(0.86, Math.min(1.0, s * 1.15));
  const boostL = Math.max(0.52, Math.min(0.66, l * 1.08));
  const [pr, pg, pb] = hslToRgb(h, boostS, boostL);
  const [gr, gg, gb] = hslToRgb(h, Math.min(1, boostS * 1.05), Math.min(0.78, boostL * 1.15));
  const [par, pag, pab] = hslToRgb((h + 8) % 360, Math.max(0.7, boostS * 0.88), Math.min(0.72, boostL * 1.1));

  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return {
    primary: `#${toHex(pr)}${toHex(pg)}${toHex(pb)}`,
    glow: `#${toHex(gr)}${toHex(gg)}${toHex(gb)}`,
    past: `#${toHex(par)}${toHex(pag)}${toHex(pab)}`,
    name,
  };
}

interface ConstellationCanvasProps {
  parsedLines: ParsedLine[];
  currentTimeMs: number;
  durationMs?: number;
  isPlaying: boolean;
  trackTitle: string;
  trackArtist: string;
  coverUrl?: string;
  trackAlbum?: string;
  isLoadingLyrics: boolean;
  errorLyrics: string | null;
  settings?: ConstellationSettings;
  onWordClick?: (timeMs: number) => void;
  onTogglePlay?: () => void;
  onNextTrack?: () => void;
  onOpenSearch?: () => void;
  onOpenSettings?: () => void;
  onOpenExport?: () => void;
  embedded?: boolean;
}

export interface LinearCirclePos {
  x: number;
  y: number;
  activeIndex: number;
  activeLineIndex: number;
  progress: number;
  currNode: ConstellationNode;
  nextNode: ConstellationNode | null;
}

export function computeLinearCirclePos(
  nodes: ConstellationNode[],
  timeMs: number
): LinearCirclePos | null {
  if (!nodes || nodes.length === 0) return null;

  // Before first word
  if (timeMs <= nodes[0].startTime) {
    return {
      x: nodes[0].x,
      y: nodes[0].y,
      activeIndex: 0,
      activeLineIndex: nodes[0].lineIndex,
      progress: 0,
      currNode: nodes[0],
      nextNode: nodes[1] || null,
    };
  }

  const lastNode = nodes[nodes.length - 1];
  // After last word
  if (timeMs >= lastNode.endTime) {
    return {
      x: lastNode.x,
      y: lastNode.y,
      activeIndex: nodes.length - 1,
      activeLineIndex: lastNode.lineIndex,
      progress: 1,
      currNode: lastNode,
      nextNode: null,
    };
  }

  // Find the exact interval
  for (let i = 0; i < nodes.length; i++) {
    const curr = nodes[i];
    const next = nodes[i + 1];

    if (!next) {
      return {
        x: curr.x,
        y: curr.y,
        activeIndex: i,
        activeLineIndex: curr.lineIndex,
        progress: 1,
        currNode: curr,
        nextNode: null,
      };
    }

    if (timeMs >= curr.startTime && timeMs < next.startTime) {
      const duration = next.startTime - curr.startTime;
      if (duration <= 0) {
        return {
          x: curr.x,
          y: curr.y,
          activeIndex: i,
          activeLineIndex: curr.lineIndex,
          progress: 0,
          currNode: curr,
          nextNode: next,
        };
      }

      // Check for pause / instrumental break between lines
      const interLineGap = next.startTime - curr.endTime;
      let progress = 0;

      if (interLineGap > 1200) {
        if (timeMs <= curr.endTime) {
          // Still singing current line's final word
          progress = 0;
        } else if (timeMs < next.startTime - 900) {
          // In the middle of an instrumental break, rest at curr
          progress = 0;
        } else {
          // Final 900ms lead-in right before the next line starts: glide linearly to next!
          const leadProgress = (timeMs - (next.startTime - 900)) / 900;
          progress = Math.max(0, Math.min(1, leadProgress));
        }
      } else {
        // Standard contiguous linear progression between words:
        progress = Math.max(0, Math.min(1, (timeMs - curr.startTime) / duration));
      }

      const x = curr.x + (next.x - curr.x) * progress;
      const y = curr.y + (next.y - curr.y) * progress;

      return {
        x,
        y,
        activeIndex: i,
        activeLineIndex: curr.lineIndex,
        progress,
        currNode: curr,
        nextNode: next,
      };
    }
  }

  return {
    x: lastNode.x,
    y: lastNode.y,
    activeIndex: nodes.length - 1,
    activeLineIndex: lastNode.lineIndex,
    progress: 1,
    currNode: lastNode,
    nextNode: null,
  };
}

export const ConstellationCanvas: React.FC<ConstellationCanvasProps> = ({
  parsedLines,
  currentTimeMs,
  durationMs,
  isPlaying,
  trackTitle,
  trackArtist,
  coverUrl,
  trackAlbum,
  isLoadingLyrics,
  errorLyrics,
  settings = DEFAULT_SETTINGS,
  onWordClick,
  onTogglePlay,
  onNextTrack,
  onOpenSearch,
  onOpenSettings,
  embedded = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const cameraGroupRef = useRef<SVGGElement>(null);
  const beaconGroupRef = useRef<SVGGElement>(null);
  const progressLineRef = useRef<SVGLineElement>(null);

  // Layout states
  const [nodes, setNodes] = useState<ConstellationNode[]>([]);
  const [ambientStars, setAmbientStars] = useState<AmbientStar[]>([]);
  const [dimensions, setDimensions] = useState({ width: 1200, height: 800 });

  // Camera & Interaction
  const [autoFollow, setAutoFollow] = useState(true);
  const [zoomLevel, setZoomLevel] = useState(1);
  const cameraRef = useRef({ x: 0, y: 0, targetX: 0, targetY: 0 });
  const isDraggingRef = useRef(false);
  const lastMousePosRef = useRef({ x: 0, y: 0 });

  // Draggable & Resizable Now Playing iOS Widget position & size
  const [isPinned, setIsPinned] = useState(() => {
    try {
      const saved = localStorage.getItem('constellation_pin_title');
      return saved !== null ? saved === 'true' : true;
    } catch (e) {
      return true;
    }
  });
  const [isWidgetDismissed, setIsWidgetDismissed] = useState(false);
  const [isWidgetLocked, setIsWidgetLocked] = useState(() => {
    try {
      return localStorage.getItem('constellation_widget_locked') === 'true';
    } catch (e) {
      return false;
    }
  });

  const [widgetPos, setWidgetPos] = useState<{ x: number; y: number }>(() => {
    try {
      const saved = localStorage.getItem('constellation_widget_pos');
      if (saved) {
        const p = JSON.parse(saved);
        if (typeof p.x === 'number' && typeof p.y === 'number') return p;
      }
    } catch (e) {}
    return { x: 24, y: 24 };
  });

  const [widgetSize, setWidgetSize] = useState<{ width: number; height: number }>(() => {
    try {
      const saved = localStorage.getItem('constellation_widget_size');
      if (saved) {
        const p = JSON.parse(saved);
        if (typeof p.width === 'number' && typeof p.height === 'number') {
          return {
            width: Math.max(260, Math.min(850, p.width)),
            height: Math.max(76, Math.min(480, p.height)),
          };
        }
      }
    } catch (e) {}
    return { width: 390, height: 96 };
  });

  const [isDraggingWidget, setIsDraggingWidget] = useState(false);
  const [isResizingWidget, setIsResizingWidget] = useState(false);
  const widgetDragStartRef = useRef({ mouseX: 0, mouseY: 0, origX: 24, origY: 24 });
  const widgetResizeStartRef = useRef({ mouseX: 0, mouseY: 0, origWidth: 390, origHeight: 96 });
  const widgetMovedRef = useRef(false);

  // Dynamic Cover Art Multi-Palettes and fast periodic cycling
  const [coverPalettes, setCoverPalettes] = useState(FAST_BEAT_PALETTES);
  const [coverPaletteIdx, setCoverPaletteIdx] = useState(0);
  const lastLineIdxRef = useRef(-1);

  const cycleWidgetSize = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const sizes = [
      { width: 340, height: 88 },
      { width: 420, height: 100 },
      { width: 480, height: 140 },
      { width: 330, height: 430 },
    ];
    let nextIdx = 0;
    if (widgetSize.height < 94) nextIdx = 1;
    else if (widgetSize.height < 120) nextIdx = 2;
    else if (widgetSize.height < 220) nextIdx = 3;
    else nextIdx = 0;

    const next = sizes[nextIdx];
    setWidgetSize(next);
    try {
      localStorage.setItem('constellation_widget_size', JSON.stringify(next));
    } catch (err) {}
  };

  const handleWidgetMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    if (isWidgetLocked) return;
    if ((e.target as HTMLElement).closest('.pinned-play-btn') || (e.target as HTMLElement).closest('.pinned-pin-btn') || (e.target as HTMLElement).closest('.pinned-close-btn') || (e.target as HTMLElement).closest('.widget-resize-handle')) return;
    e.stopPropagation();
    widgetDragStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      origX: widgetPos.x,
      origY: widgetPos.y,
    };
    widgetMovedRef.current = false;
    setIsDraggingWidget(true);

    const onMouseMove = (me: MouseEvent) => {
      const dx = me.clientX - widgetDragStartRef.current.mouseX;
      const dy = me.clientY - widgetDragStartRef.current.mouseY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        widgetMovedRef.current = true;
      }
      const containerW = containerRef.current?.clientWidth || window.innerWidth;
      const containerH = containerRef.current?.clientHeight || window.innerHeight;
      const maxX = Math.max(16, containerW - widgetSize.width - 12);
      const maxY = Math.max(16, containerH - widgetSize.height - 12);
      const nextX = Math.max(12, Math.min(maxX, widgetDragStartRef.current.origX + dx));
      const nextY = Math.max(12, Math.min(maxY, widgetDragStartRef.current.origY + dy));
      setWidgetPos({ x: nextX, y: nextY });
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      setIsDraggingWidget(false);
      setWidgetPos((curr) => {
        try {
          localStorage.setItem('constellation_widget_pos', JSON.stringify(curr));
        } catch (err) {}
        return curr;
      });
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const handleWidgetTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    if (isWidgetLocked) return;
    if ((e.target as HTMLElement).closest('.pinned-play-btn') || (e.target as HTMLElement).closest('.pinned-pin-btn') || (e.target as HTMLElement).closest('.pinned-close-btn') || (e.target as HTMLElement).closest('.widget-resize-handle')) return;
    e.stopPropagation();
    const touch = e.touches[0];
    widgetDragStartRef.current = {
      mouseX: touch.clientX,
      mouseY: touch.clientY,
      origX: widgetPos.x,
      origY: widgetPos.y,
    };
    widgetMovedRef.current = false;
    setIsDraggingWidget(true);

    const onTouchMove = (me: TouchEvent) => {
      if (me.touches.length !== 1) return;
      me.preventDefault();
      const t = me.touches[0];
      const dx = t.clientX - widgetDragStartRef.current.mouseX;
      const dy = t.clientY - widgetDragStartRef.current.mouseY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        widgetMovedRef.current = true;
      }
      const containerW = containerRef.current?.clientWidth || window.innerWidth;
      const containerH = containerRef.current?.clientHeight || window.innerHeight;
      const maxX = Math.max(16, containerW - widgetSize.width - 12);
      const maxY = Math.max(16, containerH - widgetSize.height - 12);
      const nextX = Math.max(12, Math.min(maxX, widgetDragStartRef.current.origX + dx));
      const nextY = Math.max(12, Math.min(maxY, widgetDragStartRef.current.origY + dy));
      setWidgetPos({ x: nextX, y: nextY });
    };

    const onTouchEnd = () => {
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      setIsDraggingWidget(false);
      setWidgetPos((curr) => {
        try {
          localStorage.setItem('constellation_widget_pos', JSON.stringify(curr));
        } catch (err) {}
        return curr;
      });
    };

    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd);
  };

  const handleWidgetResizeMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    widgetResizeStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      origWidth: widgetSize.width,
      origHeight: widgetSize.height,
    };
    setIsResizingWidget(true);

    const onMouseMove = (me: MouseEvent) => {
      const dx = me.clientX - widgetResizeStartRef.current.mouseX;
      const dy = me.clientY - widgetResizeStartRef.current.mouseY;
      const containerW = containerRef.current?.clientWidth || window.innerWidth;
      const containerH = containerRef.current?.clientHeight || window.innerHeight;
      const maxW = containerW - widgetPos.x - 16;
      const maxH = containerH - widgetPos.y - 16;
      const nextW = Math.max(260, Math.min(Math.min(850, maxW), widgetResizeStartRef.current.origWidth + dx));
      const nextH = Math.max(76, Math.min(Math.min(480, maxH), widgetResizeStartRef.current.origHeight + dy));
      setWidgetSize({ width: Math.round(nextW), height: Math.round(nextH) });
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      setIsResizingWidget(false);
      setWidgetSize((curr) => {
        try {
          localStorage.setItem('constellation_widget_size', JSON.stringify(curr));
        } catch (err) {}
        return curr;
      });
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const handleWidgetResizeTouchStart = (e: React.TouchEvent) => {
    if (!e.touches || e.touches.length !== 1) return;
    e.stopPropagation();
    const t = e.touches[0];
    widgetResizeStartRef.current = {
      mouseX: t.clientX,
      mouseY: t.clientY,
      origWidth: widgetSize.width,
      origHeight: widgetSize.height,
    };
    setIsResizingWidget(true);

    const onTouchMove = (me: TouchEvent) => {
      if (!me.touches || me.touches.length !== 1) return;
      me.preventDefault();
      const touch = me.touches[0];
      const dx = touch.clientX - widgetResizeStartRef.current.mouseX;
      const dy = touch.clientY - widgetResizeStartRef.current.mouseY;
      const containerW = containerRef.current?.clientWidth || window.innerWidth;
      const containerH = containerRef.current?.clientHeight || window.innerHeight;
      const maxW = containerW - widgetPos.x - 16;
      const maxH = containerH - widgetPos.y - 16;
      const nextW = Math.max(260, Math.min(Math.min(850, maxW), widgetResizeStartRef.current.origWidth + dx));
      const nextH = Math.max(76, Math.min(Math.min(480, maxH), widgetResizeStartRef.current.origHeight + dy));
      setWidgetSize({ width: Math.round(nextW), height: Math.round(nextH) });
    };

    const onTouchEnd = () => {
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      setIsResizingWidget(false);
      setWidgetSize((curr) => {
        try {
          localStorage.setItem('constellation_widget_size', JSON.stringify(curr));
        } catch (err) {}
        return curr;
      });
    };

    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd);
  };

  // Dynamic font from settings
  const fontInfo = useMemo(() => {
    return FONT_FAMILY_MAP[settings.fontFamily] || FONT_FAMILY_MAP.sans;
  }, [settings.fontFamily]);

  // Star count from settings
  const starCount = useMemo(() => {
    switch (settings.starDensity) {
      case 'off':
        return 0;
      case 'low':
        return 40;
      case 'high':
        return 220;
      case 'medium':
      default:
        return 100;
    }
  }, [settings.starDensity]);

  // Stable content signature so identical lyrics never trigger a layout reset or camera jump
  const lyricsSignature = useMemo(() => {
    if (!parsedLines || parsedLines.length === 0) return '';
    return parsedLines.map((l) => `${l.timeMs}:${l.text}`).join('|');
  }, [parsedLines]);

  const parsedLinesRef = useRef(parsedLines);
  parsedLinesRef.current = parsedLines;

  // Rebuild constellation layout ONLY when actual lyrics content or star density changes
  useEffect(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const w = rect.width > 0 ? rect.width : 1000;
    const h = rect.height > 0 ? rect.height : 640;
    setDimensions({ width: w, height: h });

    const currentLines = parsedLinesRef.current;
    const newNodes = buildConstellationLayout(currentLines, w, h, 56);
    setNodes(newNodes);
    setAmbientStars(generateAmbientStars(starCount, w, h));

    if (newNodes.length > 0) {
      cameraRef.current.x = newNodes[0].x;
      cameraRef.current.y = newNodes[0].y;
      cameraRef.current.targetX = newNodes[0].x;
      cameraRef.current.targetY = newNodes[0].y;
    }
  }, [lyricsSignature, starCount]);

  // Window resize observer
  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          setDimensions({ width, height });
        }
      }
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  // Compute active word and active line
  const circlePos = useMemo(() => {
    return computeLinearCirclePos(nodes, currentTimeMs);
  }, [nodes, currentTimeMs]);

  const activeNode = circlePos ? nodes[circlePos.activeIndex] : null;
  const activeLineIdx = circlePos ? circlePos.activeLineIndex : -1;

  // Detect song sections (Intro, Verse, Chorus, Drop, Bridge, Outro)
  const songSections = useMemo(() => {
    if (!parsedLines || parsedLines.length < 3) return [];
    const secs: { name: string; timeMs: number; endTime: number }[] = [];
    const total = durationMs || (parsedLines[parsedLines.length - 1].timeMs + 8000);

    if (parsedLines[0].timeMs > 5000) {
      secs.push({ name: 'Intro', timeMs: 0, endTime: parsedLines[0].timeMs });
    }

    const counts: Record<string, number> = {};
    parsedLines.forEach((l) => {
      const norm = (l.text || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (norm.length > 6) counts[norm] = (counts[norm] || 0) + 1;
    });

    let cur = { name: 'Verse 1', timeMs: parsedLines[0].timeMs, endTime: parsedLines[0].endTime };
    let vCount = 1;
    let cCount = 1;

    for (let i = 1; i < parsedLines.length; i++) {
      const line = parsedLines[i];
      const prev = parsedLines[i - 1];
      const norm = (line.text || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const isRepeat = (counts[norm] || 0) > 1;
      const timeGap = line.timeMs - prev.endTime;

      if (timeGap > 4500 || (isRepeat && !cur.name.startsWith('Chorus'))) {
        cur.endTime = prev.endTime;
        secs.push(cur);
        if (isRepeat) {
          cur = { name: `Chorus ${cCount > 1 ? cCount : ''}`.trim(), timeMs: line.timeMs, endTime: line.endTime };
          cCount++;
        } else {
          vCount++;
          cur = { name: `Verse ${vCount}`, timeMs: line.timeMs, endTime: line.endTime };
        }
      } else {
        cur.endTime = line.endTime;
      }
    }
    if (cur) secs.push(cur);
    return secs;
  }, [parsedLines, durationMs]);

  // Current active section
  const activeSection = useMemo(() => {
    if (!songSections || !songSections.length) return null;
    for (let i = 0; i < songSections.length; i++) {
      if (currentTimeMs >= songSections[i].timeMs && currentTimeMs <= songSections[i].endTime) {
        return songSections[i];
      }
    }
    return null;
  }, [songSections, currentTimeMs]);

  // Dynamic Cover Art Multi-Palette Extraction
  useEffect(() => {
    if (!coverUrl) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 48;
        canvas.height = 48;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 48, 48);
        const imgData = ctx.getImageData(0, 0, 48, 48).data;
        const sectors = Array.from({ length: 8 }, () => ({ maxSat: -1, bestHsl: null as [number, number, number] | null }));
        const sectorNames = [
          'Crimson Nova', 'Solar Flare', 'Amber Glow', 'Emerald Mint',
          'Cyber Cyan', 'Electric Cobalt', 'Ultraviolet', 'Neon Orchid'
        ];
        for (let i = 0; i < imgData.length; i += 16) {
          const r = imgData[i], g = imgData[i + 1], b = imgData[i + 2], a = imgData[i + 3];
          if (a < 128) continue;
          const [h, s, l] = rgbToHsl(r, g, b);
          if (l < 0.12 || l > 0.92) continue;
          const secIdx = Math.floor(((h % 360) + 360) % 360 / 45);
          if (s > sectors[secIdx].maxSat) {
            sectors[secIdx].maxSat = s;
            sectors[secIdx].bestHsl = [h, s, l];
          }
        }
        const extracted = [];
        for (let sIdx = 0; sIdx < 8; sIdx++) {
          const sec = sectors[sIdx];
          if (sec.bestHsl && sec.maxSat > 0.15) {
            extracted.push(createChromaPaletteFromHsl(sec.bestHsl[0], sec.bestHsl[1], sec.bestHsl[2], sectorNames[sIdx]));
          }
        }
        if (extracted.length >= 2) {
          if (extracted.length < 6) {
            const bH = sectors[0].bestHsl?.[0] || 0;
            const shifts = [45, 90, 135, 180, 225, 270, 315];
            for (let si = 0; si < shifts.length && extracted.length < 8; si++) {
              const sH = (bH + shifts[si]) % 360;
              extracted.push(createChromaPaletteFromHsl(sH, 0.88, 0.58, `Harmonic ${sectorNames[Math.floor(sH / 45)]}`));
            }
          }
          setCoverPalettes(extracted.slice(0, 8));
          setCoverPaletteIdx(0);
        }
      } catch (e) {}
    };
    img.src = coverUrl;
  }, [coverUrl]);

  // Fast periodic cover-palette rotation (every 2.4s or on lyric line advance)
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setCoverPaletteIdx((prev) => (prev + 1) % coverPalettes.length);
    }, 2400);
    return () => clearInterval(interval);
  }, [isPlaying, coverPalettes.length]);

  useEffect(() => {
    if (activeLineIdx >= 0 && activeLineIdx !== lastLineIdxRef.current) {
      lastLineIdxRef.current = activeLineIdx;
      setCoverPaletteIdx((prev) => (prev + 1) % coverPalettes.length);
    }
  }, [activeLineIdx, coverPalettes.length]);

  // Dynamic Chroma Palette for Popular Verses & Beats - Whole Complete Environment Transform
  const activeChroma = useMemo(() => {
    const pal = coverPalettes[coverPaletteIdx % coverPalettes.length] || FAST_BEAT_PALETTES[0];
    const displayName = activeSection?.name || pal.name;
    return {
      primary: pal.primary,
      glow: pal.glow,
      past: pal.past,
      name: displayName,
    };
  }, [coverPalettes, coverPaletteIdx, activeSection]);

  // Keep live animation inputs in a ref so a single persistent rAF loop runs smoothly without 60Hz teardown
  const liveAnimRef = useRef({
    circlePos,
    autoFollow,
    dimensions,
    zoomLevel,
    cameraSmoothness: settings.cameraSmoothness || 0.06,
    showProgressTrail: settings.showProgressTrail,
  });
  liveAnimRef.current = {
    circlePos,
    autoFollow,
    dimensions,
    zoomLevel,
    cameraSmoothness: settings.cameraSmoothness || 0.06,
    showProgressTrail: settings.showProgressTrail,
  };

  // Single persistent 60/120 FPS continuous linear positioning & camera lerp loop
  useEffect(() => {
    let animId: number;

    const loop = () => {
      animId = requestAnimationFrame(loop);
      const {
        circlePos: pos,
        autoFollow: follow,
        dimensions: dims,
        zoomLevel: zoom,
        cameraSmoothness,
        showProgressTrail,
      } = liveAnimRef.current;

      if (pos) {
        if (beaconGroupRef.current) {
          beaconGroupRef.current.style.display = 'block';
          beaconGroupRef.current.setAttribute(
            'transform',
            `translate(${pos.x.toFixed(2)}, ${pos.y.toFixed(2)})`
          );
        }

        if (progressLineRef.current && showProgressTrail && pos.progress > 0) {
          progressLineRef.current.style.display = 'block';
          progressLineRef.current.setAttribute('x1', pos.currNode.x.toFixed(2));
          progressLineRef.current.setAttribute('y1', pos.currNode.y.toFixed(2));
          progressLineRef.current.setAttribute('x2', pos.x.toFixed(2));
          progressLineRef.current.setAttribute('y2', pos.y.toFixed(2));
        } else if (progressLineRef.current) {
          progressLineRef.current.style.display = 'none';
        }

        if (follow) {
          cameraRef.current.targetX = pos.x;
          cameraRef.current.targetY = pos.y;
        }
      } else if (beaconGroupRef.current) {
        beaconGroupRef.current.style.display = 'none';
        if (progressLineRef.current) progressLineRef.current.style.display = 'none';
      }

      const smoothness = cameraSmoothness || 0.06;
      cameraRef.current.x += (cameraRef.current.targetX - cameraRef.current.x) * smoothness;
      cameraRef.current.y += (cameraRef.current.targetY - cameraRef.current.y) * smoothness;

      if (cameraGroupRef.current) {
        const cx = dims.width / 2;
        const cy = dims.height / 2;
        const tx = cx - cameraRef.current.x * zoom;
        const ty = cy - cameraRef.current.y * zoom;
        cameraGroupRef.current.setAttribute(
          'transform',
          `translate(${tx.toFixed(2)}, ${ty.toFixed(2)}) scale(${zoom})`
        );
      }
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, []);

  // Mouse & touch pan handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    isDraggingRef.current = true;
    lastMousePosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingRef.current) return;
    const dx = e.clientX - lastMousePosRef.current.x;
    const dy = e.clientY - lastMousePosRef.current.y;
    lastMousePosRef.current = { x: e.clientX, y: e.clientY };

    setAutoFollow(false);
    cameraRef.current.targetX -= dx / zoomLevel;
    cameraRef.current.targetY -= dy / zoomLevel;
    cameraRef.current.x -= dx / zoomLevel;
    cameraRef.current.y -= dy / zoomLevel;
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    isDraggingRef.current = true;
    lastMousePosRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDraggingRef.current || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - lastMousePosRef.current.x;
    const dy = t.clientY - lastMousePosRef.current.y;
    lastMousePosRef.current = { x: t.clientX, y: t.clientY };

    setAutoFollow(false);
    cameraRef.current.targetX -= dx / zoomLevel;
    cameraRef.current.targetY -= dy / zoomLevel;
    cameraRef.current.x -= dx / zoomLevel;
    cameraRef.current.y -= dy / zoomLevel;
  };

  const handleTouchEnd = () => {
    isDraggingRef.current = false;
  };

  // Non-passive wheel zoom only when full-screen / simulator (never trap landing-page scroll when embedded)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || embedded) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.08 : 0.92;
      setZoomLevel((prev) => Math.min(2.2, Math.max(0.45, prev * factor)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [embedded]);

  const handleRecenter = () => {
    setAutoFollow(true);
    setZoomLevel(1);
    if (circlePos) {
      cameraRef.current.targetX = circlePos.x;
      cameraRef.current.targetY = circlePos.y;
    }
  };

  // Glow filter radii based on intensity setting
  const glowStdDev = useMemo(() => {
    switch (settings.glowIntensity) {
      case 'off':
        return 0;
      case 'subtle':
        return 2.4;
      case 'supernova':
        return 8.5;
      case 'hyperdrive':
        return 14.5;
      case 'normal':
      default:
        return 4.8;
    }
  }, [settings.glowIntensity]);

  const hasGlow = settings.glowIntensity !== 'off';

  // Font weight conversion
  const fontWeightNum = useMemo(() => {
    switch (settings.fontWeight) {
      case 'normal':
        return 400;
      case 'medium':
        return 500;
      case 'semibold':
        return 600;
      case 'black':
        return 900;
      case 'bold':
      default:
        return 700;
    }
  }, [settings.fontWeight]);

  return (
    <div
      ref={containerRef}
      id="spicetify-constellation-root"
      className="relative w-full h-full overflow-hidden select-none cursor-grab active:cursor-grabbing transition-colors duration-300 touch-pan-y"
      style={{ backgroundColor: settings.bgColor, fontFamily: fontInfo.css }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Dynamic Atmospheric Cover Aura Backdrop (Spotify mobile lyrics style) */}
      <div
        className="absolute inset-0 pointer-events-none z-0 transition-all duration-700 ease-out"
        style={{
          background: `radial-gradient(ellipse at 50% 38%, ${activeChroma.primary}33 0%, ${activeChroma.glow}18 45%, transparent 75%)`,
          opacity: 0.95,
        }}
      />

      {/* SVG Celestial Field */}
      <svg
        ref={svgRef}
        className="w-full h-full absolute inset-0 block"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          {/* Dynamic Celestial Primary Glow Filter */}
          <filter id="celestial-glow" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation={glowStdDev} result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          {/* Super Bloom Aura Filter */}
          <filter id="super-glow" x="-120%" y="-120%" width="340%" height="340%">
            <feGaussianBlur stdDeviation={glowStdDev * 1.8} result="superBlur" />
            <feMerge>
              <feMergeNode in="superBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          {/* Word Glow DropShadow Filter */}
          <filter id="word-glow" x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow
              dx="0"
              dy="0"
              stdDeviation={glowStdDev * 0.8}
              floodColor={activeChroma.glow}
              floodOpacity={hasGlow ? '0.9' : '0'}
            />
          </filter>

          <radialGradient id="nebula-haze" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={activeChroma.primary} stopOpacity="0.12" />
            <stop offset="70%" stopColor={settings.bgColor} stopOpacity="0" />
          </radialGradient>

          <radialGradient id="space-vignette" cx="50%" cy="50%" r="50%">
            <stop offset="65%" stopColor={settings.bgColor} stopOpacity="0" />
            <stop offset="100%" stopColor={settings.bgColor} stopOpacity="0.88" />
          </radialGradient>
        </defs>

        {/* Dynamic Transformed Universe Group */}
        <g ref={cameraGroupRef} id="camera-viewport-group">
          {/* Subtle Dynamic Nebula clouds in background */}
          {circlePos && (
            <circle
              cx={circlePos.x}
              cy={circlePos.y}
              r="440"
              fill="url(#nebula-haze)"
              pointerEvents="none"
            />
          )}

          {/* Ambient Twinkling Stars */}
          <g className="ambient-stars" pointerEvents="none">
            {ambientStars.map((star, sIdx) => {
              const twinkle = Math.sin(currentTimeMs * star.speed + star.phase);
              const op = Math.max(0.08, star.baseOpacity + twinkle * 0.14);
              return (
                <circle
                  key={`amb-${sIdx}`}
                  cx={star.x}
                  cy={star.y}
                  r={star.r}
                  fill={activeChroma.primary}
                  opacity={op.toFixed(3)}
                />
              );
            })}
          </g>

          {/* Constellation Connecting Lines */}
          <g className="constellation-lines" pointerEvents="none">
            {nodes.map((node) => {
              if (!node.prevNode) return null;

              const isPast = currentTimeMs >= node.endTime;
              const isActiveLine =
                currentTimeMs >= node.prevNode.startTime && currentTimeMs < node.endTime;
              const lineDistFromActive = Math.abs(node.lineIndex - activeLineIdx);

              let lineOpacity = 0.22;
              let strokeColor = `${activeChroma.primary}33`;
              let strokeWidth = 1.1;

              if (node.lineIndex < activeLineIdx - 2) {
                // Fade out older lines
                const age = activeLineIdx - node.lineIndex;
                lineOpacity = Math.max(0.02, 0.14 - age * 0.04);
                strokeColor = `${activeChroma.past || activeChroma.primary}25`;
              } else if (isActiveLine) {
                lineOpacity = 0.95;
                strokeColor = activeChroma.primary;
                strokeWidth = 2.4;
              } else if (isPast) {
                lineOpacity = Math.max(0.25, 0.7 - lineDistFromActive * 0.18);
                strokeColor = `${activeChroma.past || activeChroma.primary}cc`;
                strokeWidth = 1.4;
              }

              return (
                <line
                  key={`line-${node.id}`}
                  x1={node.prevNode.x}
                  y1={node.prevNode.y}
                  x2={node.x}
                  y2={node.y}
                  stroke={strokeColor}
                  strokeWidth={strokeWidth}
                  strokeOpacity={lineOpacity}
                  strokeLinecap="round"
                  filter={isActiveLine && hasGlow ? 'url(#celestial-glow)' : undefined}
                />
              );
            })}
          </g>

          {/* Linear Progress Trail Line: Traces path linearly between words */}
          {settings.showProgressTrail && (
            <line
              ref={progressLineRef}
              stroke={activeChroma.primary}
              strokeWidth="2.8"
              strokeOpacity="0.95"
              strokeLinecap="round"
              filter={hasGlow ? 'url(#celestial-glow)' : undefined}
              pointerEvents="none"
              style={{ display: 'none' }}
            />
          )}

          {/* ACTIVE CELESTIAL BEACON / MOVING CIRCLE (Glides 100% linearly with time) */}
          <g
            id="active-celestial-beacon"
            ref={beaconGroupRef}
            pointerEvents="none"
            style={{ display: 'none' }}
          >
            {/* 1. Target Reticle Style */}
            {settings.beaconStyle === 'reticle' && (
              <>
                <circle
                  r="18"
                  fill="none"
                  stroke={activeChroma.primary}
                  strokeWidth="1.6"
                  strokeOpacity="0.85"
                  filter={hasGlow ? 'url(#celestial-glow)' : undefined}
                  className="animate-ping"
                />
                <circle
                  r="23"
                  fill="none"
                  stroke={activeChroma.primary}
                  strokeWidth="1"
                  strokeOpacity="0.35"
                />
                <circle
                  r="5.5"
                  fill={activeChroma.primary}
                  filter={hasGlow ? 'url(#celestial-glow)' : undefined}
                />
                <line
                  x1="-14"
                  y1="0"
                  x2="14"
                  y2="0"
                  stroke={activeChroma.primary}
                  strokeWidth="1.4"
                  strokeOpacity="0.9"
                  filter={hasGlow ? 'url(#celestial-glow)' : undefined}
                />
                <line
                  x1="0"
                  y1="-14"
                  x2="0"
                  y2="14"
                  stroke={activeChroma.primary}
                  strokeWidth="1.4"
                  strokeOpacity="0.9"
                  filter={hasGlow ? 'url(#celestial-glow)' : undefined}
                />
              </>
            )}

            {/* 2. Radiant Orb Style */}
            {settings.beaconStyle === 'orb' && (
              <>
                <circle
                  r="22"
                  fill={activeChroma.glow}
                  fillOpacity="0.25"
                  filter={hasGlow ? 'url(#super-glow)' : undefined}
                />
                <circle
                  r="14"
                  fill="none"
                  stroke={activeChroma.primary}
                  strokeWidth="2"
                  strokeOpacity="0.9"
                  filter={hasGlow ? 'url(#celestial-glow)' : undefined}
                  className="animate-pulse"
                />
                <circle
                  r="7.5"
                  fill={activeChroma.primary}
                  filter={hasGlow ? 'url(#celestial-glow)' : undefined}
                />
                <circle r="2.5" fill="#ffffff" />
              </>
            )}

            {/* 3. Pulsing Ring Style */}
            {settings.beaconStyle === 'ring' && (
              <>
                <circle
                  r="16"
                  fill="none"
                  stroke={activeChroma.primary}
                  strokeWidth="2.5"
                  strokeOpacity="0.95"
                  filter={hasGlow ? 'url(#celestial-glow)' : undefined}
                  className="animate-pulse"
                />
                <circle
                  r="24"
                  fill="none"
                  stroke={activeChroma.primary}
                  strokeWidth="1"
                  strokeOpacity="0.25"
                />
                <circle r="4" fill={activeChroma.primary} />
              </>
            )}

            {/* 4. Minimal Star Style */}
            {settings.beaconStyle === 'minimal' && (
              <>
                <circle
                  r="6.5"
                  fill={activeChroma.primary}
                  filter={hasGlow ? 'url(#celestial-glow)' : undefined}
                />
                <circle
                  r="11"
                  fill="none"
                  stroke={activeChroma.primary}
                  strokeWidth="1"
                  strokeOpacity="0.5"
                />
              </>
            )}
          </g>

          {/* Constellation Word Nodes */}
          <g className="constellation-nodes">
            {nodes.map((node, nIdx) => {
              const isWordActive = circlePos?.activeIndex === nIdx;
              const isWordPast = currentTimeMs >= node.endTime;

              let starRadius = 2.4;
              let starOpacity = 0.35;
              let starFill = `${settings.primaryColor}40`;
              let textOpacity = 0.4;
              let textColor = settings.futureColor;
              let wordFontSize = settings.fontSize * 0.9;
              let currentWeight = 400;
              let filterAttr: string | undefined = undefined;

              if (isWordActive) {
                starRadius = 6.8;
                starOpacity = 1.0;
                starFill = activeChroma.primary;
                textOpacity = 1.0;
                textColor = '#ffffff';
                wordFontSize = settings.fontSize * 1.25;
                currentWeight = fontWeightNum;
                filterAttr = hasGlow ? 'url(#celestial-glow)' : undefined;
              } else if (node.lineIndex === activeLineIdx) {
                if (isWordPast) {
                  starRadius = 4.0;
                  starOpacity = 0.9;
                  starFill = activeChroma.past || activeChroma.primary;
                  textOpacity = 0.95;
                  textColor = activeChroma.past || activeChroma.primary;
                  wordFontSize = settings.fontSize;
                  currentWeight = Math.max(500, fontWeightNum - 100);
                } else {
                  // Upcoming words in current line
                  starRadius = 3.2;
                  starOpacity = 0.7;
                  starFill = `${activeChroma.primary}99`;
                  textOpacity = 0.75;
                  textColor = `${activeChroma.primary}cc`;
                  wordFontSize = settings.fontSize * 0.95;
                  currentWeight = 500;
                }
              } else if (node.lineIndex < activeLineIdx) {
                // Older lines fading out
                const age = activeLineIdx - node.lineIndex;
                starOpacity = Math.max(0.04, 0.35 - age * 0.1);
                textOpacity = Math.max(0.04, 0.4 - age * 0.12);
                starFill = `${activeChroma.past || activeChroma.primary}40`;
                textColor = `${activeChroma.past || activeChroma.primary}88`;
                starRadius = 2.2;
              } else {
                // Future upcoming lines
                const distance = node.lineIndex - activeLineIdx;
                starOpacity = Math.max(0.12, 0.35 - distance * 0.08);
                textOpacity = Math.max(0.12, 0.4 - distance * 0.08);
                starFill = `${activeChroma.primary}44`;
                textColor = `${activeChroma.primary}99`;
                starRadius = 2.0;
              }

              // Popped look for stream ending words
              const isLineEnd = !!node.isLineEnd;
              if (isLineEnd) {
                if (isWordActive) {
                  starRadius = 8.5;
                  wordFontSize = settings.fontSize * 1.35;
                  currentWeight = 800;
                } else if (node.lineIndex <= activeLineIdx) {
                  starRadius = Math.max(starRadius, 4.8);
                  starOpacity = Math.max(starOpacity, 0.85);
                  textOpacity = Math.max(textOpacity, 0.85);
                  wordFontSize = Math.max(wordFontSize, settings.fontSize * 1.05);
                  currentWeight = Math.max(currentWeight, 700);
                  starFill = activeChroma.primary;
                  textColor = activeChroma.primary;
                }
              }

              return (
                <g
                  key={node.id}
                  className={`cursor-pointer transition-transform duration-150 hover:scale-125 ${isLineEnd ? 'star-node-line-end' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onWordClick?.(node.startTime);
                  }}
                >
                  {/* Popped accent ring for stream-ending word */}
                  {isLineEnd && (
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={isWordActive ? 15 : 10}
                      fill="none"
                      stroke={activeChroma.primary}
                      strokeWidth={isWordActive ? 2 : 1.2}
                      strokeDasharray={isWordActive ? undefined : '2 2'}
                      opacity={isWordActive ? 1 : 0.45}
                    />
                  )}

                  {/* Star point */}
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={starRadius}
                    fill={starFill}
                    opacity={starOpacity}
                    filter={filterAttr}
                  />

                  {/* Star label (Lyric Word) */}
                  <text
                    x={node.x}
                    y={node.y + (isWordActive ? 22 : 18)}
                    textAnchor="middle"
                    fill={textColor}
                    fontSize={wordFontSize}
                    fontWeight={currentWeight}
                    letterSpacing={`${settings.letterSpacing}em`}
                    opacity={textOpacity}
                    filter={isWordActive && hasGlow ? 'url(#word-glow)' : undefined}
                    className="select-none"
                    style={{
                      textTransform: settings.textTransform,
                      fontFamily: fontInfo.css,
                    }}
                  >
                    {node.text}
                  </text>
                </g>
              );
            })}
          </g>
        </g>

        {/* Outer Vignette gradient overlay */}
        <rect width="100%" height="100%" fill="url(#space-vignette)" pointerEvents="none" />
      </svg>

      {/* Floating Canvas Controls (Top Right) */}
      <div className="absolute top-3 right-3 sm:top-4 sm:right-4 flex items-center gap-2 z-20 pointer-events-auto">
        <button
          onClick={handleRecenter}
          className="px-2.5 sm:px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider rounded-sm flex items-center gap-1.5 transition-colors backdrop-blur-md border cursor-pointer"
          style={{
            backgroundColor: autoFollow ? `${settings.primaryColor}18` : 'rgba(11, 12, 16, 0.85)',
            borderColor: autoFollow ? `${settings.primaryColor}80` : 'rgba(255, 255, 255, 0.14)',
            color: autoFollow ? settings.primaryColor : '#d4d4d8',
          }}
          title="Keep camera focused on linearly moving lyrics"
        >
          <Navigation className={`w-3 h-3 ${autoFollow ? 'rotate-45' : ''}`} />
          <span className="hidden sm:inline">{autoFollow ? 'Auto-Track' : 'Recenter'}</span>
        </button>

        <div className="flex items-center bg-[#0b0c10]/85 backdrop-blur-md border border-white/15 rounded-sm">
          <button
            onClick={() => setZoomLevel((z) => Math.max(0.45, z - 0.15))}
            className="p-1.5 text-neutral-400 hover:text-white transition-colors cursor-pointer"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono tabular-nums text-neutral-300 px-1.5 min-w-[42px] text-center">
            {Math.round(zoomLevel * 100)}%
          </span>
          <button
            onClick={() => setZoomLevel((z) => Math.min(2.2, z + 0.15))}
            className="p-1.5 text-neutral-400 hover:text-white transition-colors cursor-pointer"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive Helper Hint (Top Left) */}
      <div className="absolute top-3 left-3 sm:top-4 sm:left-4 hidden md:flex items-center gap-2 px-2.5 py-1.5 bg-[#0b0c10]/75 backdrop-blur-md border border-white/10 rounded-sm text-[11px] font-mono text-neutral-400 pointer-events-none z-20">
        <span>Click any star to seek · Drag to pan</span>
      </div>

      {/* Status Overlay: Loading / Error / Empty state */}
      {isLoadingLyrics && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 z-10 pointer-events-none text-center">
          <div
            className="w-10 h-10 border-2 rounded-full animate-spin shadow-lg"
            style={{
              borderColor: `${settings.primaryColor}33`,
              borderTopColor: settings.primaryColor,
              boxShadow: `0 0 16px ${settings.glowColor}55`,
            }}
          />
          <p className="text-sm font-medium text-neutral-300 tracking-wide">
            Mapping celestial lyrics from LRCLIB...
          </p>
        </div>
      )}

      {!isLoadingLyrics && (errorLyrics || nodes.length === 0) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 z-10 pointer-events-none text-center px-6">
          <div className="p-3 bg-neutral-900/80 border border-neutral-800 rounded-full text-neutral-500 shadow-xl">
            <Sparkles className="w-6 h-6 text-neutral-600" />
          </div>
          <p className="text-base font-semibold text-neutral-300">
            {errorLyrics || 'No lyrics found'}
          </p>
          <p className="text-xs text-neutral-500 max-w-sm">
            {trackTitle
              ? `No synced LRC lyrics were returned for "${trackTitle}". Try picking another song or pasting custom lyrics.`
              : 'Play a song to view its synced constellation.'}
          </p>
        </div>
      )}

      {/* Floating Now Playing Widget (Full Simulator Mode Only) */}
      {!embedded && isPinned && !isWidgetDismissed && trackTitle && (() => {
        const isVertical = widgetSize.height >= 180 && widgetSize.height > widgetSize.width * 0.68;
        const isTall = widgetSize.height >= 120;
        const artSize = isTall
          ? Math.max(54, Math.min(84, widgetSize.height - 48))
          : Math.max(50, Math.min(68, widgetSize.height - 24));
        const duration = durationMs || 180000;
        const progressPct = Math.max(0, Math.min(100, (currentTimeMs / duration) * 100));

        return (
          <div
            onMouseDown={handleWidgetMouseDown}
            onTouchStart={handleWidgetTouchStart}
            className={`absolute z-30 flex flex-col justify-between px-4 py-3 rounded-[28px] backdrop-blur-2xl bg-[#0a0c14]/90 border border-white/18 select-none transition-[box-shadow,border-color,background] touch-none overflow-hidden ${
              isDraggingWidget
                ? 'cursor-grabbing scale-[1.025] border-white/35 shadow-[0_38px_85px_rgba(0,0,0,0.92)]'
                : isResizingWidget
                ? 'cursor-nwse-resize border-white/40 shadow-[0_36px_85px_rgba(0,0,0,0.9)]'
                : 'cursor-grab hover:border-white/25 shadow-[0_24px_60px_rgba(0,0,0,0.75)]'
            }`}
            style={{
              left: widgetPos.x,
              top: widgetPos.y,
              width: widgetSize.width,
              height: widgetSize.height,
              boxShadow: isDraggingWidget || isResizingWidget
                ? `0 36px 85px rgba(0,0,0,0.92), 0 0 45px ${activeChroma.glow}50, inset 0 1px 2px rgba(255,255,255,0.35)`
                : `0 24px 60px rgba(0,0,0,0.75), 0 0 35px ${activeChroma.glow}25, inset 0 1px 1.5px rgba(255,255,255,0.2)`,
            }}
            title={`${trackTitle} by ${trackArtist}${trackAlbum ? ` (${trackAlbum})` : ''} • Double click top pill to cycle sizes`}
          >
            {/* Apple-style Drag Capsule Pill at top (Double-click to cycle standard sizes) */}
            <div
              onDoubleClick={cycleWidgetSize}
              className="absolute top-1.5 left-1/2 -translate-x-1/2 w-9 h-1 rounded-full bg-white/30 cursor-pointer transition-all hover:bg-white/60 hover:w-12 z-10"
              title="Double-click to cycle sizes • Drag anywhere to move"
            />

            {/* VERTICAL SPOTIFY NOW PLAYING CARD LAYOUT (When vertically elongated) */}
            {isVertical ? (
              <div className="flex flex-col justify-between w-full h-full pt-1.5 pb-0.5">
                {/* Header row: Section kicker + Lock and Close buttons */}
                <div className="flex items-center justify-between w-full mb-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="text-[10.5px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full border transition-colors"
                      style={{
                        color: activeChroma.primary,
                        borderColor: `${activeChroma.primary}44`,
                        backgroundColor: `${activeChroma.primary}18`,
                        textShadow: `0 0 10px ${activeChroma.glow}88`,
                      }}
                    >
                      ✦ {activeChroma.name.toUpperCase()}
                    </span>
                    {isPlaying && (
                      <div className="flex items-end gap-0.5 h-3">
                        <span className="w-0.5 h-1 rounded-full animate-bounce" style={{ backgroundColor: activeChroma.primary }} />
                        <span className="w-0.5 h-3 rounded-full animate-bounce [animation-delay:0.15s]" style={{ backgroundColor: activeChroma.primary }} />
                        <span className="w-0.5 h-2 rounded-full animate-bounce [animation-delay:0.3s]" style={{ backgroundColor: activeChroma.primary }} />
                        <span className="w-0.5 h-2.5 rounded-full animate-bounce [animation-delay:0.45s]" style={{ backgroundColor: activeChroma.primary }} />
                      </div>
                    )}
                    {isWidgetLocked && (
                      <span className="text-[9.5px] font-bold text-white/40 tracking-wider">🔒 LOCKED</span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {/* Pin / Lock Button */}
                    <button
                      type="button"
                      className={`pinned-pin-btn w-7 h-7 rounded-full flex items-center justify-center border transition-all hover:scale-105 active:scale-95 cursor-pointer ${
                        isWidgetLocked
                          ? 'bg-white/20 border-white/30 text-white'
                          : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                      }`}
                      style={isWidgetLocked ? { color: activeChroma.primary, borderColor: `${activeChroma.primary}88` } : {}}
                      title={isWidgetLocked ? 'Unpin / Unlock Position' : 'Pin / Lock Position'}
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsWidgetLocked((curr) => {
                          const next = !curr;
                          try { localStorage.setItem('constellation_widget_locked', String(next)); } catch (err) {}
                          return next;
                        });
                      }}
                    >
                      <Pin className={`w-3.5 h-3.5 ${isWidgetLocked ? 'fill-current' : ''}`} />
                    </button>

                    {/* Close Button */}
                    <button
                      type="button"
                      className="pinned-close-btn w-7 h-7 rounded-full flex items-center justify-center bg-white/10 hover:bg-red-500/25 border border-white/15 hover:border-red-500/50 text-white/70 hover:text-red-400 transition-all cursor-pointer"
                      title="Close Now Playing (re-enables on restart or from bottom bar)"
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsWidgetDismissed(true);
                      }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Center Large Square Album Artwork */}
                <div className="relative w-full aspect-square rounded-[20px] overflow-hidden my-auto max-h-[calc(100%-150px)] shadow-2xl border border-white/18 bg-neutral-900 flex-shrink-1">
                  {coverUrl ? (
                    <img src={coverUrl} alt={trackTitle} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-white/5 flex items-center justify-center">
                      <Music2 className="w-10 h-10" style={{ color: activeChroma.primary }} />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-br from-white/30 via-transparent to-transparent pointer-events-none" />
                </div>

                {/* Bold Track Titles Block */}
                <div className="flex flex-col w-full text-left mt-2 overflow-hidden">
                  <div className="text-[21px] font-black text-white truncate leading-tight tracking-tight drop-shadow-md">
                    {trackTitle}
                  </div>
                  <div className="text-[14.5px] text-neutral-200 truncate font-bold leading-snug mt-0.5">
                    {trackArtist}
                    {trackAlbum && trackAlbum !== trackTitle && (
                      <span className="text-neutral-400 text-xs font-normal ml-1.5">• {trackAlbum}</span>
                    )}
                  </div>
                </div>

                {/* Bottom Scrubber & Transport Controls */}
                <div className="flex flex-col gap-2 w-full mt-2">
                  <div className="w-full flex flex-col gap-1 pointer-events-none">
                    <div className="w-full h-1 bg-white/15 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-[width] duration-150"
                        style={{
                          width: `${progressPct}%`,
                          backgroundColor: activeChroma.primary,
                          boxShadow: `0 0 8px ${activeChroma.glow}`,
                        }}
                      />
                    </div>
                    <div className="flex justify-between text-[10px] font-semibold text-white/50 tabular-nums">
                      <span>{Math.floor(currentTimeMs / 60000)}:{Math.floor((currentTimeMs % 60000) / 1000).toString().padStart(2, '0')}</span>
                      <span>{Math.floor(duration / 60000)}:{Math.floor((duration % 60000) / 1000).toString().padStart(2, '0')}</span>
                    </div>
                  </div>

                  {onTogglePlay && (
                    <div className="flex items-center justify-center w-full">
                      <button
                        type="button"
                        className="w-11 h-11 rounded-full flex items-center justify-center text-black font-bold transition-all hover:scale-105 active:scale-95 shadow-lg cursor-pointer"
                        style={{
                          backgroundColor: activeChroma.primary,
                          boxShadow: `0 0 16px ${activeChroma.glow}`,
                        }}
                        title={isPlaying ? 'Pause' : 'Play'}
                        onClick={(e) => {
                          e.stopPropagation();
                          onTogglePlay();
                        }}
                      >
                        {isPlaying ? (
                          <Pause className="w-5 h-5 fill-current text-black" />
                        ) : (
                          <Play className="w-5 h-5 fill-current text-black ml-0.5" />
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* HORIZONTAL ROW LAYOUT: Left Artwork + Texts + Controls */
              <div className="flex flex-col justify-center w-full h-full">
                <div className="flex items-center gap-3.5 w-full">
                  {/* Left Side Cover Art */}
                  <div
                    className="relative rounded-[18px] overflow-hidden shrink-0 shadow-lg border border-white/18 bg-neutral-900 transition-all"
                    style={{ width: artSize, height: artSize }}
                  >
                    {coverUrl ? (
                      <img src={coverUrl} alt={trackTitle} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full bg-white/5 flex items-center justify-center">
                        <Music2 className="w-6 h-6" style={{ color: activeChroma.primary }} />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-br from-white/30 via-transparent to-transparent pointer-events-none" />
                  </div>

                  {/* Texts & Equalizer */}
                  <div className="flex flex-col min-w-0 pr-1 flex-1 overflow-hidden">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span
                        className="text-[10px] font-black uppercase tracking-widest transition-colors"
                        style={{
                          color: activeChroma.primary,
                          textShadow: `0 0 10px ${activeChroma.glow}88`,
                        }}
                      >
                        {activeChroma.name.toUpperCase()}
                      </span>
                      {isPlaying && (
                        <div className="flex items-end gap-0.5 h-3">
                          <span className="w-0.5 h-1 rounded-full animate-bounce" style={{ backgroundColor: activeChroma.primary }} />
                          <span className="w-0.5 h-3 rounded-full animate-bounce [animation-delay:0.15s]" style={{ backgroundColor: activeChroma.primary }} />
                          <span className="w-0.5 h-2 rounded-full animate-bounce [animation-delay:0.3s]" style={{ backgroundColor: activeChroma.primary }} />
                          <span className="w-0.5 h-2.5 rounded-full animate-bounce [animation-delay:0.45s]" style={{ backgroundColor: activeChroma.primary }} />
                        </div>
                      )}
                      {isWidgetLocked && (
                        <span className="ml-auto text-[9px] font-bold text-white/35 tracking-wider uppercase">
                          🔒 LOCKED
                        </span>
                      )}
                    </div>
                    <div className="text-[17px] font-black text-white truncate max-w-[240px] sm:max-w-xs leading-tight tracking-tight">
                      {trackTitle}
                    </div>
                    <div className="text-[13px] text-neutral-200 truncate max-w-[240px] sm:max-w-xs font-bold leading-snug">
                      {trackArtist}
                      {trackAlbum && trackAlbum !== trackTitle && (
                        <span className="text-neutral-400 text-[11.5px] font-normal ml-1.5">• {trackAlbum}</span>
                      )}
                    </div>
                  </div>

                  {/* Pin / Lock Button on Badge */}
                  <button
                    type="button"
                    className={`pinned-pin-btn w-8 h-8 rounded-full flex items-center justify-center border transition-all hover:scale-105 active:scale-95 shrink-0 ml-1 cursor-pointer ${
                      isWidgetLocked
                        ? 'bg-white/20 border-white/30 text-white'
                        : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                    }`}
                    style={isWidgetLocked ? { color: activeChroma.primary, borderColor: `${activeChroma.primary}88` } : {}}
                    title={isWidgetLocked ? 'Unpin / Unlock Position' : 'Pin / Lock Position'}
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsWidgetLocked((curr) => {
                        const next = !curr;
                        try { localStorage.setItem('constellation_widget_locked', String(next)); } catch (err) {}
                        return next;
                      });
                    }}
                  >
                    <Pin className={`w-3.5 h-3.5 ${isWidgetLocked ? 'fill-current' : ''}`} />
                  </button>

                  {/* Quick Play/Pause Action Button */}
                  {onTogglePlay && (
                    <button
                      type="button"
                      className="pinned-play-btn w-9 h-9 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-all hover:scale-105 active:scale-95 shrink-0 ml-1 cursor-pointer"
                      title={isPlaying ? 'Pause' : 'Play'}
                      onClick={(e) => {
                        e.stopPropagation();
                        onTogglePlay();
                      }}
                    >
                      {isPlaying ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      )}
                    </button>
                  )}

                  {/* Close Button */}
                  <button
                    type="button"
                    className="pinned-close-btn w-8 h-8 rounded-full flex items-center justify-center bg-white/10 hover:bg-red-500/25 border border-white/15 hover:border-red-500/50 text-white/70 hover:text-red-400 transition-all shrink-0 ml-1 cursor-pointer"
                    title="Close Now Playing (re-enables on restart or from bottom bar)"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsWidgetDismissed(true);
                    }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Scrubber row when widget is horizontal and tall enough */}
                {isTall && (
                  <div className="w-full flex flex-col gap-1 mt-2 pointer-events-none">
                    <div className="w-full h-1 bg-white/15 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-[width] duration-150"
                        style={{
                          width: `${progressPct}%`,
                          backgroundColor: activeChroma.primary,
                          boxShadow: `0 0 8px ${activeChroma.glow}`,
                        }}
                      />
                    </div>
                    <div className="flex justify-between text-[9.5px] font-semibold text-white/45 tabular-nums">
                      <span>{Math.floor(currentTimeMs / 60000)}:{Math.floor((currentTimeMs % 60000) / 1000).toString().padStart(2, '0')}</span>
                      <span>{Math.floor(duration / 60000)}:{Math.floor((duration % 60000) / 1000).toString().padStart(2, '0')}</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Corner Resize Handle (Apple style - subtle dot matrix without arrow symbols) */}
            <div
              onMouseDown={handleWidgetResizeMouseDown}
              onTouchStart={handleWidgetResizeTouchStart}
              className="absolute bottom-1 right-1 w-4 h-4 cursor-nwse-resize flex items-center justify-center text-white/35 hover:text-white hover:scale-125 transition-all z-20"
              title="Resize widget"
            >
              <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor">
                <circle cx="8.5" cy="1.5" r="1" />
                <circle cx="8.5" cy="5" r="1" />
                <circle cx="8.5" cy="8.5" r="1" />
                <circle cx="5" cy="5" r="1" />
                <circle cx="5" cy="8.5" r="1" />
                <circle cx="1.5" cy="8.5" r="1" />
              </svg>
            </div>
          </div>
        );
      })()}

      {/* Track Info & Interactive Player Bar (Full Simulator Mode Only) */}
      {!embedded && (
        <div
          className="constellation-bottom-bar absolute bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-2.5 sm:gap-3 px-3.5 sm:px-4 py-2 bg-[#0b0c10]/92 backdrop-blur-xl border rounded-md shadow-2xl z-20 pointer-events-auto max-w-[calc(100%-24px)] transition-colors"
          style={{
            borderColor: `${activeChroma.primary}55`,
          }}
        >
          {coverUrl && (
            <img
              src={coverUrl}
              alt=""
              className="w-8 h-8 rounded-sm object-cover shrink-0 border border-white/15"
            />
          )}

          {onTogglePlay && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onTogglePlay();
              }}
              className="w-8 h-8 rounded-sm text-black flex items-center justify-center hover:opacity-90 active:scale-95 transition-all shrink-0 font-bold cursor-pointer"
              style={{
                backgroundColor: activeChroma.primary,
              }}
              title={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current text-black" />
              ) : (
                <Play className="w-4 h-4 fill-current text-black ml-0.5" />
              )}
            </button>
          )}

          <div className="flex flex-col overflow-hidden max-w-[160px] sm:max-w-xs">
            <div className="text-xs sm:text-sm font-bold text-white truncate">
              {trackTitle || 'Waiting for playback'}
            </div>
            {trackArtist && (
              <div className="text-[11px] text-neutral-400 truncate">{trackArtist}</div>
            )}
          </div>

          {onNextTrack && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onNextTrack();
              }}
              className="p-1.5 text-neutral-400 hover:text-white rounded-sm hover:bg-white/5 transition-colors cursor-pointer"
              title="Next Song"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>
          )}

          <button
            onClick={(e) => {
              e.stopPropagation();
              if (isWidgetDismissed) {
                setIsWidgetDismissed(false);
                setIsPinned(true);
              } else {
                setIsPinned((curr) => {
                  const next = !curr;
                  try {
                    localStorage.setItem('constellation_pin_title', String(next));
                  } catch (err) {}
                  return next;
                });
              }
            }}
            className={`hidden sm:flex p-1.5 rounded-sm hover:bg-white/5 transition-colors cursor-pointer ${
              isPinned && !isWidgetDismissed ? 'text-white' : 'text-neutral-500 hover:text-neutral-300'
            }`}
            style={isPinned && !isWidgetDismissed ? { color: activeChroma.primary } : {}}
            title={isPinned && !isWidgetDismissed ? 'Hide Floating Now Playing Card' : 'Show Floating Now Playing Card'}
          >
            <Pin className={`w-4 h-4 ${isPinned && !isWidgetDismissed ? 'fill-current' : ''}`} />
          </button>

          {onOpenSearch && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpenSearch();
              }}
              className="p-1.5 text-neutral-400 hover:text-white rounded-sm hover:bg-white/5 transition-colors cursor-pointer"
              title="Search Song Lyrics"
            >
              <Search className="w-4 h-4" />
            </button>
          )}

          {onOpenSettings && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpenSettings();
              }}
              className="p-1.5 rounded-sm hover:bg-white/5 transition-colors cursor-pointer"
              style={{ color: settings.primaryColor }}
              title="Open Constellation Visual Settings"
            >
              <Sliders className="w-4 h-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
