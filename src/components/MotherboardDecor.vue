<script setup lang="ts">
import { computed, useId } from "vue";

export interface ObstacleBox {
  x: number;
  y: number;
  w: number;
  h: number;
  excludeFromBounds?: boolean;
}

export interface ConnectionPath {
  d: string;
}

const props = withDefaults(
  defineProps<{
    obstacles: ObstacleBox[];
    paths: ConnectionPath[];
    seed: string | number;
    minWidth?: number;
    minHeight?: number;
  }>(),
  {
    minWidth: 420,
    minHeight: 540,
  }
);

const uid = useId();

// Deterministic seeded PRNG
function createRng(seedVal: string | number) {
  const str = String(seedVal || "dataquest-pcb");
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0 || 123456789;
  return function next(): number {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function parsePathToSegments(d: string): Segment[] {
  const cleaned = d.replace(/^M\s*/, "").trim();
  if (!cleaned) return [];
  const rawPts = cleaned.split(/\s*L\s*/);
  const pts: { x: number; y: number }[] = [];
  for (const p of rawPts) {
    const [xs, ys] = p.split(",").map(Number);
    if (!Number.isNaN(xs) && !Number.isNaN(ys)) {
      pts.push({ x: xs, y: ys });
    }
  }
  const segs: Segment[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    segs.push({
      x1: pts[i].x,
      y1: pts[i].y,
      x2: pts[i + 1].x,
      y2: pts[i + 1].y,
    });
  }
  return segs;
}

function distToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

type ComponentKind =
  | "resistor"
  | "capacitor_elec"
  | "capacitor_smd"
  | "fuse"
  | "screw"
  | "crystal"
  | "diode";

interface CosmeticComponent {
  id: string;
  kind: ComponentKind;
  x: number;
  y: number;
  rotation: number;
  label: string;
  subLabel?: string;
  bands?: string[];
  bodyColor?: string;
}

interface CosmeticTrace {
  id: string;
  d: string;
  startVia: { x: number; y: number };
  endVia: { x: number; y: number };
}

const resistorBandPalettes = [
  ["#c0392b", "#8e44ad", "#d35400", "#d4af37"], // 27k ohm
  ["#8d6e63", "#222222", "#c0392b", "#d4af37"], // 1k ohm
  ["#f39c12", "#8e44ad", "#8d6e63", "#d4af37"], // 470 ohm
  ["#27ae60", "#2980b9", "#d35400", "#d4af37"], // 56k ohm
  ["#d35400", "#d35400", "#8d6e63", "#d4af37"], // 330 ohm
];

const boardLayout = computed(() => {
  const rng = createRng(props.seed);

  // Compute tight board bounding box around all gameplay nodes and traces,
  // with enough margin so the 4 corner mounting screws frame the board cleanly.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const obs of props.obstacles) {
    if (obs.excludeFromBounds) continue;
    minX = Math.min(minX, obs.x - 54);
    minY = Math.min(minY, obs.y - 48);
    maxX = Math.max(maxX, obs.x + obs.w + 54);
    maxY = Math.max(maxY, obs.y + obs.h + 48);
  }

  const gameplaySegments: Segment[] = [];
  for (const p of props.paths) {
    const segs = parsePathToSegments(p.d);
    for (const s of segs) {
      gameplaySegments.push(s);
      minX = Math.min(minX, s.x1 - 48, s.x2 - 48);
      minY = Math.min(minY, s.y1 - 48, s.y2 - 48);
      maxX = Math.max(maxX, s.x1 + 48, s.x2 + 48);
      maxY = Math.max(maxY, s.y1 + 48, s.y2 + 48);
    }
  }

  if (minX === Infinity) {
    minX = 0;
    minY = 0;
    maxX = props.minWidth;
    maxY = props.minHeight;
  } else {
    // Ensure minimum board dimensions centered on the content
    const curW = maxX - minX;
    const curH = maxY - minY;
    if (curW < props.minWidth) {
      const extra = (props.minWidth - curW) / 2;
      minX -= extra;
      maxX += extra;
    }
    if (curH < props.minHeight) {
      const extra = (props.minHeight - curH) / 2;
      minY -= extra;
      maxY += extra;
    }
  }

  minX = Math.floor(minX);
  minY = Math.floor(minY);
  maxX = Math.ceil(maxX);
  maxY = Math.ceil(maxY);

  const placedBoxes: ObstacleBox[] = [];
  const placedTraceSegments: Segment[] = [];

  const EDGE_MARGIN = 24;

  function isInsideBoard(px: number, py: number, margin: number = EDGE_MARGIN): boolean {
    return (
      px >= minX + margin &&
      px <= maxX - margin &&
      py >= minY + margin &&
      py <= maxY - margin
    );
  }

  function isPointClear(
    px: number,
    py: number,
    nodePad: number,
    linePad: number,
    placedPad: number = 14,
    decorTracePad: number = 12
  ): boolean {
    if (!isInsideBoard(px, py, EDGE_MARGIN)) {
      return false;
    }
    for (const obs of props.obstacles) {
      if (
        px >= obs.x - nodePad &&
        px <= obs.x + obs.w + nodePad &&
        py >= obs.y - nodePad &&
        py <= obs.y + obs.h + nodePad
      ) {
        return false;
      }
    }
    if (placedPad > -50) {
      for (const box of placedBoxes) {
        if (
          px >= box.x - placedPad &&
          px <= box.x + box.w + placedPad &&
          py >= box.y - placedPad &&
          py <= box.y + box.h + placedPad
        ) {
          return false;
        }
      }
    }
    for (const seg of gameplaySegments) {
      if (distToSegment(px, py, seg.x1, seg.y1, seg.x2, seg.y2) < linePad) {
        return false;
      }
    }
    if (decorTracePad > 0) {
      for (const seg of placedTraceSegments) {
        if (distToSegment(px, py, seg.x1, seg.y1, seg.x2, seg.y2) < decorTracePad) {
          return false;
        }
      }
    }
    return true;
  }

  function isBoxClear(
    cx: number,
    cy: number,
    halfW: number,
    halfH: number,
    nodePad = 26,
    linePad = 20,
    edgeMargin = EDGE_MARGIN
  ): boolean {
    const x0 = cx - halfW;
    const y0 = cy - halfH;
    const x1 = cx + halfW;
    const y1 = cy + halfH;

    if (
      x0 < minX + edgeMargin ||
      x1 > maxX - edgeMargin ||
      y0 < minY + edgeMargin ||
      y1 > maxY - edgeMargin
    ) {
      return false;
    }

    // Check against gameplay nodes
    for (const obs of props.obstacles) {
      const ox0 = obs.x - nodePad;
      const oy0 = obs.y - nodePad;
      const ox1 = obs.x + obs.w + nodePad;
      const oy1 = obs.y + obs.h + nodePad;
      if (x0 < ox1 && x1 > ox0 && y0 < oy1 && y1 > oy0) {
        return false;
      }
    }

    // Check against already placed cosmetic components
    const pad = 16;
    for (const box of placedBoxes) {
      if (
        x0 < box.x + box.w + pad &&
        x1 > box.x - pad &&
        y0 < box.y + box.h + pad &&
        y1 > box.y - pad
      ) {
        return false;
      }
    }

    // Check sample points of box against gameplay traces and placed decorative traces
    const checkPts = [
      { x: cx, y: cy },
      { x: x0, y: y0 },
      { x: x1, y: y0 },
      { x: x0, y: y1 },
      { x: x1, y: y1 },
      { x: cx, y: y0 },
      { x: cx, y: y1 },
      { x: x0, y: cy },
      { x: x1, y: cy },
    ];
    for (const pt of checkPts) {
      for (const seg of gameplaySegments) {
        if (distToSegment(pt.x, pt.y, seg.x1, seg.y1, seg.x2, seg.y2) < linePad) {
          return false;
        }
      }
      for (const seg of placedTraceSegments) {
        if (distToSegment(pt.x, pt.y, seg.x1, seg.y1, seg.x2, seg.y2) < 12) {
          return false;
        }
      }
    }
    return true;
  }

  function isTraceSegmentClear(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    ignorePlacedBox: boolean = false
  ): boolean {
    const dist = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(3, Math.ceil(dist / 6));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = ax + (bx - ax) * t;
      const py = ay + (by - ay) * t;
      if (!isPointClear(px, py, 24, 16, ignorePlacedBox ? -100 : 10, 12)) {
        return false;
      }
    }
    return true;
  }

  const components: CosmeticComponent[] = [];
  const traces: CosmeticTrace[] = [];

  // 1. Place Mounting Screws at all 4 corners to clearly define the motherboard edges
  const cornerInset = 22;
  const cornerScrews: { x: number; y: number }[] = [
    { x: minX + cornerInset, y: minY + cornerInset },
    { x: maxX - cornerInset, y: minY + cornerInset },
    { x: minX + cornerInset, y: maxY - cornerInset },
    { x: maxX - cornerInset, y: maxY - cornerInset },
  ];

  // Add mid-edge mounting screws for larger campaign boards
  const boardW = maxX - minX;
  const boardH = maxY - minY;
  if (boardW > 700) {
    cornerScrews.push(
      { x: Math.round(minX + boardW * 0.5), y: minY + cornerInset },
      { x: Math.round(minX + boardW * 0.5), y: maxY - cornerInset }
    );
  }
  if (boardH > 700) {
    cornerScrews.push(
      { x: minX + cornerInset, y: Math.round(minY + boardH * 0.5) },
      { x: maxX - cornerInset, y: Math.round(minY + boardH * 0.5) }
    );
  }

  let screwIdx = 1;
  for (const sc of cornerScrews) {
    // Always place the 4 main corner screws; check clearance for extra mid-board screws
    if (screwIdx <= 4 || isBoxClear(sc.x, sc.y, 14, 14, 18, 16, 6)) {
      components.push({
        id: `screw_${screwIdx}`,
        kind: "screw",
        x: sc.x,
        y: sc.y,
        rotation: Math.floor(rng() * 90),
        label: `M${screwIdx}`,
      });
      placedBoxes.push({ x: sc.x - 16, y: sc.y - 16, w: 32, h: 32 });
      screwIdx++;
    }
  }

  // 2. Scan a grid across the PCB and place non-chip components (resistors, capacitors, fuses, crystals, diodes)
  const cellW = 78;
  const cellH = 74;
  const cols = Math.max(1, Math.floor((boardW - 56) / cellW));
  const rows = Math.max(1, Math.floor((boardH - 56) / cellH));

  const candidateCells: { gx: number; gy: number }[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      candidateCells.push({ gx: c, gy: r });
    }
  }
  for (let i = candidateCells.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = candidateCells[i];
    candidateCells[i] = candidateCells[j];
    candidateCells[j] = tmp;
  }

  let rCount = 101;
  let cCount = 10;
  let fCount = 1;
  let yCount = 1;
  let dCount = 1;

  for (const cell of candidateCells) {
    if (rng() < 0.25) continue;

    const jitterX = (rng() - 0.5) * 22;
    const jitterY = (rng() - 0.5) * 22;
    const cx = Math.round(minX + 28 + cell.gx * cellW + cellW / 2 + jitterX);
    const cy = Math.round(minY + 28 + cell.gy * cellH + cellH / 2 + jitterY);

    const roll = rng();
    const rot = rng() < 0.5 ? 0 : 90;

    let kind: ComponentKind = "resistor";
    let halfW = 22;
    let halfH = 10;

    if (roll < 0.28) {
      kind = "resistor";
      halfW = rot === 0 ? 22 : 10;
      halfH = rot === 0 ? 10 : 22;
    } else if (roll < 0.46) {
      kind = "capacitor_elec";
      halfW = 14;
      halfH = 14;
    } else if (roll < 0.58) {
      kind = "capacitor_smd";
      halfW = rot === 0 ? 14 : 9;
      halfH = rot === 0 ? 9 : 14;
    } else if (roll < 0.70) {
      kind = "fuse";
      halfW = rot === 0 ? 24 : 11;
      halfH = rot === 0 ? 11 : 24;
    } else if (roll < 0.92) {
      kind = "diode";
      halfW = rot === 0 ? 18 : 9;
      halfH = rot === 0 ? 9 : 18;
    } else {
      kind = "crystal";
      halfW = rot === 0 ? 20 : 10;
      halfH = rot === 0 ? 10 : 20;
    }

    if (!isBoxClear(cx, cy, halfW, halfH, 26, 22)) continue;

    let label = "";
    let subLabel = "";
    let bands: string[] | undefined;
    let bodyColor: string | undefined;

    if (kind === "resistor") {
      label = `R${rCount++}`;
      bands = resistorBandPalettes[Math.floor(rng() * resistorBandPalettes.length)];
      bodyColor = rng() < 0.7 ? "#8a7248" : "#3a6370";
    } else if (kind === "capacitor_elec") {
      label = `C${cCount++}`;
      subLabel = rng() < 0.5 ? "100μF" : "47μF";
    } else if (kind === "capacitor_smd") {
      label = `C${cCount++}`;
    } else if (kind === "fuse") {
      label = `F${fCount++}`;
      subLabel = rng() < 0.5 ? "250V" : "5A";
    } else if (kind === "diode") {
      label = `D${dCount++}`;
    } else if (kind === "crystal") {
      label = `Y${yCount++}`;
      subLabel = "16MHz";
    }

    components.push({
      id: `comp_${components.length}`,
      kind,
      x: cx,
      y: cy,
      rotation: kind === "capacitor_elec" ? 0 : rot,
      label,
      subLabel,
      bands,
      bodyColor,
    });

    placedBoxes.push({
      x: cx - halfW,
      y: cy - halfH,
      w: halfW * 2,
      h: halfH * 2,
    });

    // Sprout a short decorative PCB trace with a forward 45-degree bend from the component lead
    if (rng() < 0.6) {
      const leadDir = rng() < 0.5 ? 1 : -1;
      const sx = rot === 0 ? cx + leadDir * halfW : cx;
      const sy = rot === 90 ? cy + leadDir * halfH : cy;
      const seg1Len = 12 + Math.floor(rng() * 18);
      const diagLen = 10 + Math.floor(rng() * 14);
      const turnSign = rng() < 0.5 ? 1 : -1;

      const mx = rot === 0 ? sx + leadDir * seg1Len : sx;
      const my = rot === 90 ? sy + leadDir * seg1Len : sy;
      const ex = rot === 0 ? mx + leadDir * diagLen : mx + turnSign * diagLen;
      const ey = rot === 90 ? my + leadDir * diagLen : my + turnSign * diagLen;

      if (
        isTraceSegmentClear(sx, sy, mx, my, true) &&
        isTraceSegmentClear(mx, my, ex, ey, false)
      ) {
        traces.push({
          id: `comp_trace_${traces.length}`,
          d: `M ${sx},${sy} L ${mx},${my} L ${ex},${ey}`,
          startVia: { x: sx, y: sy },
          endVia: { x: ex, y: ey },
        });
        placedTraceSegments.push(
          { x1: sx, y1: sy, x2: mx, y2: my },
          { x1: mx, y1: my, x2: ex, y2: ey }
        );
      }
    }
  }

  // 3. Add standalone decorative background circuit traces (45-degree forward S-jogs, never 'n' shaped, never overlapping)
  const extraTraceAttempts = Math.min(85, Math.floor(cols * rows * 1.1));
  for (let i = 0; i < extraTraceAttempts; i++) {
    const sx = Math.round(minX + 32 + rng() * Math.max(10, boardW - 64));
    const sy = Math.round(minY + 32 + rng() * Math.max(10, boardH - 64));

    const isHorizFirst = rng() < 0.5;
    const primaryDir = rng() < 0.5 ? 1 : -1;
    const jogDir = rng() < 0.5 ? 1 : -1;
    const len1 = 16 + Math.floor(rng() * 28);
    const diag = 10 + Math.floor(rng() * 16);
    const len2 = 14 + Math.floor(rng() * 24);

    // Forward S-jog: segment 1 moves along primary axis, segment 2 jogs 45 deg forward, segment 3 continues along primary axis
    const p1x = isHorizFirst ? sx + primaryDir * len1 : sx;
    const p1y = isHorizFirst ? sy : sy + primaryDir * len1;

    const p2x = isHorizFirst ? p1x + primaryDir * diag : p1x + jogDir * diag;
    const p2y = isHorizFirst ? p1y + jogDir * diag : p1y + primaryDir * diag;

    const p3x = isHorizFirst ? p2x + primaryDir * len2 : p2x;
    const p3y = isHorizFirst ? p2y : p2y + primaryDir * len2;

    if (
      isTraceSegmentClear(sx, sy, p1x, p1y) &&
      isTraceSegmentClear(p1x, p1y, p2x, p2y) &&
      isTraceSegmentClear(p2x, p2y, p3x, p3y)
    ) {
      traces.push({
        id: `bg_trace_${traces.length}`,
        d: `M ${sx},${sy} L ${p1x},${p1y} L ${p2x},${p2y} L ${p3x},${p3y}`,
        startVia: { x: sx, y: sy },
        endVia: { x: p3x, y: p3y },
      });
      placedTraceSegments.push(
        { x1: sx, y1: sy, x2: p1x, y2: p1y },
        { x1: p1x, y1: p1y, x2: p2x, y2: p2y },
        { x1: p2x, y1: p2y, x2: p3x, y2: p3y }
      );
    }
  }

  const svgPad = 16;
  return {
    minX,
    minY,
    maxX,
    maxY,
    boardW,
    boardH,
    svgLeft: minX - svgPad,
    svgTop: minY - svgPad,
    svgWidth: boardW + svgPad * 2,
    svgHeight: boardH + svgPad * 2,
    components,
    traces,
  };
});
</script>

<template>
  <svg
    class="motherboard-decor"
    :style="{
      position: 'absolute',
      left: `${boardLayout.svgLeft}px`,
      top: `${boardLayout.svgTop}px`,
      width: `${boardLayout.svgWidth}px`,
      height: `${boardLayout.svgHeight}px`,
      pointerEvents: 'none',
    }"
    :viewBox="`${boardLayout.svgLeft} ${boardLayout.svgTop} ${boardLayout.svgWidth} ${boardLayout.svgHeight}`"
  >
    <defs>
      <radialGradient :id="`pcb-bg-grad-${uid}`" cx="50%" cy="50%" r="70%">
        <stop offset="0%" stop-color="rgb(16, 65, 6)" />
        <stop offset="70%" stop-color="rgb(8, 47, 0)" />
        <stop offset="100%" stop-color="rgb(5, 30, 0)" />
      </radialGradient>

      <pattern
        :id="`pcb-dot-grid-${uid}`"
        width="24"
        height="24"
        patternUnits="userSpaceOnUse"
      >
        <circle cx="12" cy="12" r="0.85" fill="rgba(130, 200, 95, 0.16)" />
      </pattern>

      <clipPath :id="`pcb-inner-clip-${uid}`">
        <rect
          :x="boardLayout.minX + 10"
          :y="boardLayout.minY + 10"
          :width="Math.max(80, boardLayout.boardW - 20)"
          :height="Math.max(80, boardLayout.boardH - 20)"
          rx="8"
        />
      </clipPath>
    </defs>

    <!-- Solid Motherboard Substrate Background (defined by the screw corners) -->
    <rect
      :x="boardLayout.minX"
      :y="boardLayout.minY"
      :width="boardLayout.boardW"
      :height="boardLayout.boardH"
      :fill="`url(#pcb-bg-grad-${uid})`"
      stroke="#2d5a22"
      stroke-width="3"
      rx="12"
    />

    <!-- Subtle PCB Dot Grid & Outer Silkscreen Border -->
    <rect
      :x="boardLayout.minX + 4"
      :y="boardLayout.minY + 4"
      :width="Math.max(92, boardLayout.boardW - 8)"
      :height="Math.max(92, boardLayout.boardH - 8)"
      :fill="`url(#pcb-dot-grid-${uid})`"
      stroke="rgba(140, 200, 100, 0.25)"
      stroke-width="1.2"
      rx="10"
    />
    <rect
      :x="boardLayout.minX + 10"
      :y="boardLayout.minY + 10"
      :width="Math.max(80, boardLayout.boardW - 20)"
      :height="Math.max(80, boardLayout.boardH - 20)"
      fill="none"
      stroke="rgba(140, 200, 100, 0.12)"
      stroke-width="1"
      stroke-dasharray="8 4"
      rx="7"
    />

    <!-- Silkscreen Board Identifier -->
    <text
      :x="boardLayout.minX + 48"
      :y="boardLayout.maxY - 16"
      fill="rgba(170, 225, 140, 0.3)"
      font-family="'Courier New', Courier, monospace"
      font-size="9"
      font-weight="bold"
      letter-spacing="1.5"
    >
      DQ-MB // REV 2.4 // DATA-BUS
    </text>

    <!-- Clipped Interior: Decorative Traces & Non-Chip Components -->
    <g :clip-path="`url(#pcb-inner-clip-${uid})`">
      <!-- Extra Decorative Circuit Lines & Vias -->
      <g class="decor-traces" opacity="0.52">
        <g v-for="tr in boardLayout.traces" :key="tr.id">
          <path
            :d="tr.d"
            fill="none"
            stroke="#2f7a20"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          <!-- Start Via Pad -->
          <circle
            :cx="tr.startVia.x"
            :cy="tr.startVia.y"
            r="2.8"
            fill="#082f00"
            stroke="#4c9c38"
            stroke-width="1.3"
          />
          <!-- End Via Pad -->
          <circle
            :cx="tr.endVia.x"
            :cy="tr.endVia.y"
            r="2.8"
            fill="#082f00"
            stroke="#4c9c38"
            stroke-width="1.3"
          />
        </g>
      </g>

      <!-- Non-Chip Motherboard Components -->
      <g class="decor-components" opacity="0.82">
        <g
          v-for="comp in boardLayout.components"
          :key="comp.id"
          :transform="`translate(${comp.x}, ${comp.y})`"
        >
          <!-- 1. MOUNTING SCREW / STANDOFF -->
          <g v-if="comp.kind === 'screw'">
            <!-- Brass grounding ring -->
            <circle
              cx="0"
              cy="0"
              r="12"
              fill="#14330c"
              stroke="#8a7438"
              stroke-width="2.5"
            />
            <!-- Grounding via holes around standoff -->
            <circle cx="0" cy="-10.5" r="1" fill="#061d00" />
            <circle cx="0" cy="10.5" r="1" fill="#061d00" />
            <circle cx="-10.5" cy="0" r="1" fill="#061d00" />
            <circle cx="10.5" cy="0" r="1" fill="#061d00" />
            <circle cx="-7.4" cy="-7.4" r="1" fill="#061d00" />
            <circle cx="7.4" cy="-7.4" r="1" fill="#061d00" />
            <circle cx="-7.4" cy="7.4" r="1" fill="#061d00" />
            <circle cx="7.4" cy="7.4" r="1" fill="#061d00" />
            <!-- Metallic Screw Head -->
            <circle
              cx="0"
              cy="0"
              r="7.5"
              fill="#606b73"
              stroke="#8c98a1"
              stroke-width="1.2"
            />
            <!-- Phillips Cross Drive -->
            <g :transform="`rotate(${comp.rotation})`">
              <line
                x1="-4.5"
                y1="0"
                x2="4.5"
                y2="0"
                stroke="#22282c"
                stroke-width="1.8"
                stroke-linecap="round"
              />
              <line
                x1="0"
                y1="-4.5"
                x2="0"
                y2="4.5"
                stroke="#22282c"
                stroke-width="1.8"
                stroke-linecap="round"
              />
            </g>
          </g>

          <!-- 2. AXIAL RESISTOR -->
          <g v-else-if="comp.kind === 'resistor'">
            <g :transform="`rotate(${comp.rotation})`">
              <!-- Through-hole solder pads -->
              <circle cx="-17" cy="0" r="3" fill="#7c878e" stroke="#475258" stroke-width="1" />
              <circle cx="-17" cy="0" r="1.1" fill="#0a2405" />
              <circle cx="17" cy="0" r="3" fill="#7c878e" stroke="#475258" stroke-width="1" />
              <circle cx="17" cy="0" r="1.1" fill="#0a2405" />
              <!-- Axial wire leads -->
              <line x1="-15" y1="0" x2="15" y2="0" stroke="#99a3a8" stroke-width="1.8" />
              <!-- Resistor capsule body -->
              <rect
                x="-11"
                y="-4.5"
                width="22"
                height="9"
                rx="3.5"
                :fill="comp.bodyColor || '#8a7248'"
                stroke="#3b2f1a"
                stroke-width="1"
              />
              <!-- 4 Color code bands -->
              <template v-if="comp.bands">
                <rect x="-7.5" y="-4.5" width="2.2" height="9" :fill="comp.bands[0]" />
                <rect x="-3.2" y="-4.5" width="2.2" height="9" :fill="comp.bands[1]" />
                <rect x="1.1" y="-4.5" width="2.2" height="9" :fill="comp.bands[2]" />
                <rect x="6.2" y="-4.5" width="1.8" height="9" :fill="comp.bands[3]" />
              </template>
            </g>
            <text
              :x="comp.rotation === 0 ? 0 : 8"
              :y="comp.rotation === 0 ? -7 : 3"
              :text-anchor="comp.rotation === 0 ? 'middle' : 'start'"
              fill="rgba(180, 230, 155, 0.42)"
              font-family="'Courier New', Courier, monospace"
              font-size="7.5"
            >
              {{ comp.label }}
            </text>
          </g>

          <!-- 3. ELECTROLYTIC CAPACITOR (TOP-DOWN CAN) -->
          <g v-else-if="comp.kind === 'capacitor_elec'">
            <!-- Silkscreen base outline -->
            <rect
              x="-11.5"
              y="-11.5"
              width="23"
              height="23"
              rx="3"
              fill="none"
              stroke="rgba(180, 230, 155, 0.3)"
              stroke-width="1"
            />
            <!-- Outer aluminum can -->
            <circle
              cx="0"
              cy="0"
              r="9.5"
              fill="#5e6972"
              stroke="#000000"
              stroke-width="1.8"
            />
            <!-- Negative polarity dark stripe on right side -->
            <path
              d="M 4.5,-8.3 A 9.5,9.5 0 0,1 4.5,8.3 Z"
              fill="#5e6972"
            />
            <!-- Label -->
            <text
              x="0"
              y="18.5"
              text-anchor="middle"
              fill="rgba(180, 230, 155, 0.42)"
              font-family="'Courier New', Courier, monospace"
              font-size="7.5"
            >
              {{ comp.label }}
            </text>
          </g>

          <!-- 4. SMD CERAMIC CAPACITOR -->
          <g v-else-if="comp.kind === 'capacitor_smd'">
            <g :transform="`rotate(${comp.rotation})`">
              <!-- Copper/Gold PCB pads -->
              <rect x="-11" y="-4.5" width="4" height="9" rx="1" fill="#8c7538" />
              <rect x="7" y="-4.5" width="4" height="9" rx="1" fill="#8c7538" />
              <!-- Silver solder end caps -->
              <rect x="-8.5" y="-4" width="3" height="8" fill="#95a0a6" />
              <rect x="5.5" y="-4" width="3" height="8" fill="#95a0a6" />
              <!-- Ceramic dielectric center -->
              <rect x="-5.5" y="-4" width="11" height="8" fill="#7c522b" />
            </g>
            <text
              :x="comp.rotation === 0 ? 0 : 8"
              :y="comp.rotation === 0 ? -6.5 : 3"
              :text-anchor="comp.rotation === 0 ? 'middle' : 'start'"
              fill="rgba(180, 230, 155, 0.38)"
              font-family="'Courier New', Courier, monospace"
              font-size="7"
            >
              {{ comp.label }}
            </text>
          </g>

          <!-- 5. GLASS CARTRIDGE FUSE -->
          <g v-else-if="comp.kind === 'fuse'">
            <g :transform="`rotate(${comp.rotation})`">
              <!-- Silkscreen outline -->
              <rect
                x="-20"
                y="-6.5"
                width="40"
                height="13"
                fill="none"
                stroke="rgba(180, 230, 155, 0.25)"
                stroke-width="0.9"
                stroke-dasharray="3 2"
              />
              <!-- End cap clips & solder pads -->
              <rect x="-17" y="-5" width="6.5" height="10" rx="1.2" fill="#88949c" stroke="#475056" stroke-width="1" />
              <rect x="10.5" y="-5" width="6.5" height="10" rx="1.2" fill="#88949c" stroke="#475056" stroke-width="1" />
              <!-- Translucent glass cylinder -->
              <rect
                x="-10.5"
                y="-4.2"
                width="21"
                height="8.4"
                fill="rgba(160, 225, 200, 0.12)"
                stroke="rgba(170, 220, 195, 0.48)"
                stroke-width="1"
              />
              <!-- Internal fuse filament wire -->
              <path
                d="M -10.5,0 Q -5,-2.5 0,0 T 10.5,0"
                fill="none"
                stroke="#d4af37"
                stroke-width="1.1"
              />
            </g>
            <text
              :x="comp.rotation === 0 ? 0 : 10"
              :y="comp.rotation === 0 ? -8.5 : 3"
              :text-anchor="comp.rotation === 0 ? 'middle' : 'start'"
              fill="rgba(180, 230, 155, 0.44)"
              font-family="'Courier New', Courier, monospace"
              font-size="7.5"
            >
              {{ comp.label }} {{ comp.subLabel }}
            </text>
          </g>

          <!-- 6. DIODE -->
          <g v-else-if="comp.kind === 'diode'">
            <g :transform="`rotate(${comp.rotation})`">
              <circle cx="-13" cy="0" r="2.4" fill="#7c878e" />
              <circle cx="13" cy="0" r="2.4" fill="#7c878e" />
              <line x1="-12" y1="0" x2="12" y2="0" stroke="#99a3a8" stroke-width="1.5" />
              <!-- Epoxy black diode body -->
              <rect x="-7.5" y="-3.8" width="15" height="7.6" rx="1.5" fill="#23272a" stroke="#4b5257" stroke-width="0.9" />
              <!-- Silver cathode band -->
              <rect x="3" y="-3.8" width="2.6" height="7.6" fill="#b0bac0" />
            </g>
            <text
              :x="comp.rotation === 0 ? 0 : 7"
              :y="comp.rotation === 0 ? -6 : 3"
              :text-anchor="comp.rotation === 0 ? 'middle' : 'start'"
              fill="rgba(180, 230, 155, 0.38)"
              font-family="'Courier New', Courier, monospace"
              font-size="7"
            >
              {{ comp.label }}
            </text>
          </g>

          <!-- 7. QUARTZ CRYSTAL OSCILLATOR -->
          <g v-else-if="comp.kind === 'crystal'">
            <g :transform="`rotate(${comp.rotation})`">
              <!-- Metallic stadium HC-49 package -->
              <rect
                x="-14"
                y="-6"
                width="28"
                height="12"
                rx="6"
                fill="#556068"
                stroke="#8c98a0"
                stroke-width="1.2"
              />
              <rect
                x="-11.5"
                y="-4"
                width="23"
                height="8"
                rx="4"
                fill="#6a7680"
              />
            </g>
            <text
              :x="comp.rotation === 0 ? 0 : 9"
              :y="comp.rotation === 0 ? -8 : 3"
              :text-anchor="comp.rotation === 0 ? 'middle' : 'start'"
              fill="rgba(180, 230, 155, 0.42)"
              font-family="'Courier New', Courier, monospace"
              font-size="7"
            >
              {{ comp.label }} {{ comp.subLabel }}
            </text>
          </g>
        </g>
      </g>
    </g>
  </svg>
</template>

<style scoped>
.motherboard-decor {
  z-index: -2;
  user-select: none;
  filter: drop-shadow(0 12px 28px rgba(0, 0, 0, 0.75));
}
</style>
