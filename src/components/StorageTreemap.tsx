import { useEffect, useMemo, useRef, useState } from "react";
import { File, Folder } from "lucide-react";
import { formatBytes } from "@/lib/format";
import type { StorageNode } from "@/types/cleaner";

interface StorageTreemapProps {
  nodes: StorageNode[];
  onSelectFolder: (node: StorageNode) => void;
  hoverHint: string;
  isLight: boolean;
}

interface LayoutRect {
  node: StorageNode;
  x: number;
  y: number;
  w: number;
  h: number;
  colorIdx: number;
}

const DIR_PALETTE_DARK = [
  "bg-emerald-600/85 hover:bg-emerald-500/95 border-emerald-400/35",
  "bg-teal-600/85 hover:bg-teal-500/95 border-teal-400/35",
  "bg-sky-600/85 hover:bg-sky-500/95 border-sky-400/35",
  "bg-indigo-600/85 hover:bg-indigo-500/95 border-indigo-400/35",
  "bg-violet-600/85 hover:bg-violet-500/95 border-violet-400/35",
  "bg-amber-600/85 hover:bg-amber-500/95 border-amber-400/35",
  "bg-cyan-600/85 hover:bg-cyan-500/95 border-cyan-400/35",
  "bg-rose-600/80 hover:bg-rose-500/90 border-rose-400/35",
];

const DIR_PALETTE_LIGHT = [
  "bg-emerald-500 hover:bg-emerald-600 border-emerald-300/60",
  "bg-teal-500 hover:bg-teal-600 border-teal-300/60",
  "bg-sky-500 hover:bg-sky-600 border-sky-300/60",
  "bg-indigo-500 hover:bg-indigo-600 border-indigo-300/60",
  "bg-violet-500 hover:bg-violet-600 border-violet-300/60",
  "bg-amber-500 hover:bg-amber-600 border-amber-300/60",
  "bg-cyan-500 hover:bg-cyan-600 border-cyan-300/60",
  "bg-rose-500 hover:bg-rose-600 border-rose-300/60",
];

interface WeightedItem {
  node: StorageNode;
  area: number;
  colorIdx: number;
}

function worstAspectRatio(row: WeightedItem[], shortSide: number): number {
  if (row.length === 0 || shortSide <= 0) return Infinity;
  let sum = 0;
  let maxA = 0;
  let minA = Infinity;
  for (const item of row) {
    sum += item.area;
    if (item.area > maxA) maxA = item.area;
    if (item.area < minA) minA = item.area;
  }
  if (minA <= 0) return Infinity;
  const s2 = sum * sum;
  const w2 = shortSide * shortSide;
  return Math.max((w2 * maxA) / s2, s2 / (w2 * minA));
}

/**
 * Classic Bruls-Huizing-van Wijk Squarified Treemap in real pixel coordinates.
 * Produces balanced, readable rectangular tiles without squashed horizontal strips.
 */
function computeSquarifiedTreemap(
  nodes: StorageNode[],
  width: number,
  height: number
): LayoutRect[] {
  if (nodes.length === 0 || width <= 0 || height <= 0) return [];

  const totalBytes = nodes.reduce((sum, n) => sum + Math.max(0, n.sizeBytes), 0);
  if (totalBytes <= 0) return [];

  const totalArea = width * height;
  const remaining: WeightedItem[] = nodes.map((node, idx) => ({
    node,
    area: (node.sizeBytes / totalBytes) * totalArea,
    colorIdx: idx,
  }));

  const rects: LayoutRect[] = [];
  let x = 0;
  let y = 0;
  let w = width;
  let h = height;

  const commitRow = (row: WeightedItem[], isLastRow: boolean) => {
    const rowArea = row.reduce((s, i) => s + i.area, 0);
    if (rowArea <= 0 || w <= 0 || h <= 0) return;

    if (w >= h) {
      // Lay row vertically along left strip
      const stripW = isLastRow ? w : Math.min(w, rowArea / Math.max(h, 1));
      let curY = y;
      for (let idx = 0; idx < row.length; idx++) {
        const item = row[idx];
        const remainingH = Math.max(0, y + h - curY);
        const tileH =
          idx === row.length - 1
            ? remainingH
            : Math.min(remainingH, (item.area / rowArea) * h);
        rects.push({
          node: item.node,
          x,
          y: curY,
          w: stripW,
          h: tileH,
          colorIdx: item.colorIdx,
        });
        curY += tileH;
      }
      x += stripW;
      w = Math.max(0, w - stripW);
    } else {
      // Lay row horizontally along top strip
      const stripH = isLastRow ? h : Math.min(h, rowArea / Math.max(w, 1));
      let curX = x;
      for (let idx = 0; idx < row.length; idx++) {
        const item = row[idx];
        const remainingW = Math.max(0, x + w - curX);
        const tileW =
          idx === row.length - 1
            ? remainingW
            : Math.min(remainingW, (item.area / rowArea) * w);
        rects.push({
          node: item.node,
          x: curX,
          y,
          w: tileW,
          h: stripH,
          colorIdx: item.colorIdx,
        });
        curX += tileW;
      }
      y += stripH;
      h = Math.max(0, h - stripH);
    }
  };

  let row: WeightedItem[] = [];
  for (const item of remaining) {
    const shortSide = Math.min(w, h);
    if (row.length === 0) {
      row.push(item);
      continue;
    }
    const candidate = [...row, item];
    if (worstAspectRatio(candidate, shortSide) <= worstAspectRatio(row, shortSide)) {
      row = candidate;
    } else {
      commitRow(row, false);
      row = [item];
    }
  }
  if (row.length > 0) {
    commitRow(row, true);
  }

  return rects;
}

export function StorageTreemap({
  nodes,
  onSelectFolder,
  hoverHint,
  isLight,
}: StorageTreemapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 800, height: 288 });
  const [hovered, setHovered] = useState<StorageNode | null>(null);

  // Group tiny < 1.2% tail nodes into one clean "Other" tile so no sliver overflows
  const preparedNodes = useMemo(() => {
    const nonZero = nodes.filter((n) => n.sizeBytes > 0);
    if (nonZero.length === 0) return [];
    const total = nonZero.reduce((s, n) => s + n.sizeBytes, 0);
    const primary: StorageNode[] = [];
    const tiny: StorageNode[] = [];

    for (const node of nonZero) {
      const share = total > 0 ? node.sizeBytes / total : 0;
      if (primary.length < 14 && share >= 0.012 && !node.isVirtualOther) {
        primary.push(node);
      } else {
        tiny.push(node);
      }
    }

    if (tiny.length === 1) {
      primary.push(tiny[0]);
    } else if (tiny.length > 1) {
      const tinySize = tiny.reduce((s, n) => s + n.sizeBytes, 0);
      const tinyFiles = tiny.reduce((s, n) => s + n.fileCount, 0);
      primary.push({
        name: `Other (${tiny.length})`,
        path: tiny[0].path,
        sizeBytes: tinySize,
        fileCount: tinyFiles,
        dirCount: tiny.filter((n) => n.isDir).length,
        isDir: false,
        isVirtualOther: true,
        percentage: total > 0 ? (tinySize / total) * 100 : 0,
        children: [],
      });
    }

    return primary;
  }, [nodes]);

  const hasNodes = preparedNodes.length > 0;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) {
        setSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNodes]);

  const rects = useMemo(
    () => computeSquarifiedTreemap(preparedNodes, size.width, size.height),
    [preparedNodes, size.width, size.height]
  );

  if (!hasNodes) return null;

  const palette = isLight ? DIR_PALETTE_LIGHT : DIR_PALETTE_DARK;
  const GAP = 4;

  return (
    <div className="space-y-2">
      <div
        className={`rounded-2xl border p-2 ${
          isLight ? "border-slate-200 bg-slate-100" : "border-slate-800 bg-slate-950"
        }`}
      >
        <div ref={containerRef} className="relative h-72 w-full overflow-hidden">
          {rects.map((rect) => {
            const { node } = rect;
            const tileW = Math.max(0, rect.w - GAP);
            const tileH = Math.max(0, rect.h - GAP);
            if (tileW < 4 || tileH < 4) return null;

            const isClickable = node.isDir && !node.isVirtualOther;
            const showFullCard = tileW >= 115 && tileH >= 62;
            const showInlineRow = !showFullCard && tileW >= 95 && tileH >= 26;
            const showMicroName = !showFullCard && !showInlineRow && tileW >= 46 && tileH >= 20;

            const colorClass = node.isVirtualOther
              ? isLight
                ? "bg-slate-400 hover:bg-slate-500 border-slate-300/70"
                : "bg-slate-700/85 hover:bg-slate-600/90 border-slate-500/35"
              : node.isDir
              ? palette[rect.colorIdx % palette.length]
              : isLight
              ? "bg-slate-600 hover:bg-slate-700 border-slate-500/60"
              : "bg-slate-800 hover:bg-slate-700 border-slate-600/45";

            const leftPct = (rect.x / size.width) * 100;
            const topPct = (rect.y / size.height) * 100;
            const widthPct = (rect.w / size.width) * 100;
            const heightPct = (rect.h / size.height) * 100;

            return (
              <button
                key={`${node.path}-${node.name}`}
                type="button"
                disabled={!isClickable}
                onMouseEnter={() => setHovered(node)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => isClickable && onSelectFolder(node)}
                style={{
                  left: `calc(${leftPct}% + ${GAP / 2}px)`,
                  top: `calc(${topPct}% + ${GAP / 2}px)`,
                  width: `calc(${widthPct}% - ${GAP}px)`,
                  height: `calc(${heightPct}% - ${GAP}px)`,
                }}
                className={`absolute overflow-hidden rounded-xl border px-2.5 py-2 text-left text-white shadow-sm transition-colors ${colorClass} ${
                  isClickable ? "cursor-pointer" : "cursor-default"
                }`}
              >
                {showFullCard && (
                  <div className="flex h-full flex-col justify-between gap-1">
                    <div className="flex items-center gap-1.5">
                      {node.isDir ? (
                        <Folder className="h-3.5 w-3.5 shrink-0 opacity-90" />
                      ) : (
                        <File className="h-3.5 w-3.5 shrink-0 opacity-80" />
                      )}
                      <span className="truncate text-xs font-semibold drop-shadow-sm">
                        {node.name}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-1.5 text-[11px] font-medium">
                      <span className="truncate font-bold">{formatBytes(node.sizeBytes)}</span>
                      <span className="shrink-0 opacity-85">{node.percentage.toFixed(1)}%</span>
                    </div>
                  </div>
                )}

                {showInlineRow && (
                  <div className="flex h-full items-center justify-between gap-1.5">
                    <span className="flex min-w-0 items-center gap-1">
                      {node.isDir ? (
                        <Folder className="h-3 w-3 shrink-0 opacity-90" />
                      ) : (
                        <File className="h-3 w-3 shrink-0 opacity-80" />
                      )}
                      <span className="truncate text-[11px] font-semibold">{node.name}</span>
                    </span>
                    <span className="shrink-0 text-[10px] font-bold opacity-90">
                      {formatBytes(node.sizeBytes)}
                    </span>
                  </div>
                )}

                {showMicroName && (
                  <div className="flex h-full items-center">
                    <span className="truncate text-[10px] font-semibold opacity-95">
                      {node.name}
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-xs ${
          isLight
            ? "border-slate-200 bg-white text-slate-600"
            : "border-slate-800/80 bg-slate-900/50 text-slate-400"
        }`}
      >
        {hovered ? (
          <>
            <div className="flex min-w-0 items-center gap-2">
              {hovered.isDir ? (
                <Folder className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              ) : (
                <File className="h-3.5 w-3.5 shrink-0 text-sky-400" />
              )}
              <span
                className={`truncate font-semibold ${
                  isLight ? "text-slate-900" : "text-slate-100"
                }`}
              >
                {hovered.name}
              </span>
              <span className="hidden truncate font-mono text-[11px] text-slate-500 md:inline">
                {hovered.path}
              </span>
            </div>
            <span className="shrink-0 font-semibold text-emerald-500">
              {formatBytes(hovered.sizeBytes)} ({hovered.percentage.toFixed(1)}%) •{" "}
              {hovered.fileCount.toLocaleString()} files
            </span>
          </>
        ) : (
          <span>{hoverHint}</span>
        )}
      </div>
    </div>
  );
}
