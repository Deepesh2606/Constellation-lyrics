import { ParsedLine, ConstellationNode, AmbientStar } from '../types';

/**
 * Deterministic PRNG (Mulberry32) so a given song always builds
 * the exact same constellation geometry without jumping or flickering.
 */
function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashLines(lines: ParsedLine[]): number {
  let h = 2166136261;
  for (let i = 0; i < lines.length; i++) {
    const str = `${lines[i].timeMs}:${lines[i].text}`;
    for (let j = 0; j < str.length; j++) {
      h ^= str.charCodeAt(j);
      h = Math.imul(h, 16777619);
    }
  }
  return h >>> 0;
}

export function buildConstellationLayout(
  lines: ParsedLine[],
  width: number,
  height: number,
  minDistance: number = 60
): ConstellationNode[] {
  const nodes: ConstellationNode[] = [];
  if (!lines || !lines.length) return nodes;

  const rand = createSeededRandom(hashLines(lines) || 1337);
  const placedPoints: { x: number; y: number }[] = [];

  const checkMinDistance = (x: number, y: number, minDist: number): boolean => {
    for (const p of placedPoints) {
      const dx = p.x - x;
      const dy = p.y - y;
      if (dx * dx + dy * dy < minDist * minDist) {
        return false;
      }
    }
    return true;
  };

  const centerX = width / 2;
  const centerY = height / 2;

  let currentClusterX = centerX;
  let currentClusterY = centerY;
  let clusterAngle = Math.PI * 0.25;

  lines.forEach((line, lIdx) => {
    // Progress the cluster forward in a celestial spiral/drift
    const clusterStep = 170 + (Math.sin(lIdx * 0.8) * 40 + 50);
    clusterAngle += 0.45 + Math.sin(lIdx) * 0.2;
    currentClusterX += Math.cos(clusterAngle) * clusterStep;
    currentClusterY += Math.sin(clusterAngle) * clusterStep;

    const lineNodes: ConstellationNode[] = [];
    let lastX = currentClusterX;
    let lastY = currentClusterY;
    let lineAngle = clusterAngle + Math.sin(lIdx * 2) * 0.4;

    line.words.forEach((wordObj, wIdx) => {
      let bestX = lastX;
      let bestY = lastY;
      let found = false;

      // Try multiple deterministic candidate offsets from previous word in the line
      for (let attempt = 0; attempt < 28; attempt++) {
        const dist = 75 + rand() * 65;
        const deltaAngle = (rand() - 0.5) * (Math.PI * 0.7);
        const candAngle = lineAngle + deltaAngle;
        const candX = (wIdx === 0 ? currentClusterX : lastX) + Math.cos(candAngle) * dist;
        const candY = (wIdx === 0 ? currentClusterY : lastY) + Math.sin(candAngle) * dist;

        if (checkMinDistance(candX, candY, minDistance)) {
          bestX = candX;
          bestY = candY;
          lineAngle = candAngle;
          found = true;
          break;
        }
      }

      if (!found) {
        const fallbackDist = 85;
        bestX = lastX + Math.cos(lineAngle) * fallbackDist;
        bestY = lastY + Math.sin(lineAngle) * fallbackDist;
      }

      placedPoints.push({ x: bestX, y: bestY });
      const prev = wIdx > 0 ? lineNodes[wIdx - 1] : undefined;
      lastX = bestX;
      lastY = bestY;

      const isLineEnd = wIdx === line.words.length - 1;
      const node: ConstellationNode = {
        id: `node-${lIdx}-${wIdx}`,
        lineIndex: lIdx,
        wordIndex: wIdx,
        isLineEnd,
        isLastWordInLine: isLineEnd,
        text: wordObj.text,
        startTime: wordObj.startTime,
        endTime: wordObj.endTime,
        x: bestX,
        y: bestY,
        prevNodeId: prev?.id,
        prevNode: prev
          ? {
              x: prev.x,
              y: prev.y,
              startTime: prev.startTime,
              endTime: prev.endTime,
            }
          : undefined,
      };

      lineNodes.push(node);
      nodes.push(node);
    });
  });

  return nodes;
}

export function generateAmbientStars(count: number, width: number, height: number): AmbientStar[] {
  const rand = createSeededRandom(count * 9973 + 42);
  const stars: AmbientStar[] = [];
  const spread = Math.max(width, height, 900) * 4;
  for (let i = 0; i < count; i++) {
    stars.push({
      x: (rand() - 0.5) * spread,
      y: (rand() - 0.5) * spread,
      r: rand() * 1.6 + 0.4,
      baseOpacity: rand() * 0.35 + 0.1,
      speed: rand() * 0.002 + 0.0008,
      phase: rand() * Math.PI * 2,
    });
  }
  return stars;
}
