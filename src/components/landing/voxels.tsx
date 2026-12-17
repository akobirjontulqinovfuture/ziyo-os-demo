"use client";
// Client component on purpose: the RSC payload then carries only the small height maps, not every polygon twice.
// Isometric voxel clusters: the landing page's 3D motif. Pure SVG, each cube drops in once.
type Palette = { top: string; left: string; right: string; edge: string; edgeOpacity: number };
const PALETTES = {
  emerald: { top: "#d4f7e7", left: "#6fdcae", right: "#22b07c", edge: "#ffffff", edgeOpacity: 0.75 },
  sky: { top: "#e8f3ff", left: "#b3d8fb", right: "#78b6ec", edge: "#ffffff", edgeOpacity: 0.75 },
  /** Light porcelain cubes: crisp on dark backgrounds. */
  porcelain: { top: "#ffffff", left: "#d7dce4", right: "#a9b2c0", edge: "#ffffff", edgeOpacity: 0.9 },
  ink: { top: "#4a5568", left: "#2a3342", right: "#161d29", edge: "#7b8697", edgeOpacity: 0.55 },
} satisfies Record<string, Palette>;
const ACCENT: Palette = PALETTES.emerald;

/** heights[row][col] = stack height at that cell. accent = cube indexes painted emerald. */
export function Voxels({ heights, palette = "emerald", size = 26, accent = [], className }: { heights: number[][]; palette?: keyof typeof PALETTES; size?: number; accent?: number[]; className?: string }) {
  const base: Palette = PALETTES[palette];
  const w = size, hw = w / 2, qh = w / 4;
  const cubes: { x: number; y: number; z: number }[] = [];
  heights.forEach((row, y) => row.forEach((h, x) => { for (let z = 0; z < h; z++) cubes.push({ x, y, z }); }));
  cubes.sort((a, b) => a.x + a.y - (b.x + b.y) || a.z - b.z);
  const rows = heights.length, cols = Math.max(...heights.map((r) => r.length));
  const maxH = Math.max(...heights.flat());
  const ox = rows * hw, oy = maxH * hw;
  const vw = (rows + cols) * hw, vh = (rows + cols) * qh + maxH * hw + hw;
  return (
    <svg aria-hidden="true" viewBox={"0 0 " + vw + " " + vh} className={className} shapeRendering="geometricPrecision">
      {cubes.map((q, i) => {
        const c = accent.includes(i) ? ACCENT : base;
        const sx = ox + (q.x - q.y) * hw, sy = oy + (q.x + q.y) * qh - q.z * hw;
        const top = [sx, sy, sx + hw, sy + qh, sx, sy + 2 * qh, sx - hw, sy + qh].join(" ");
        const left = [sx - hw, sy + qh, sx, sy + 2 * qh, sx, sy + 2 * qh + hw, sx - hw, sy + qh + hw].join(" ");
        const right = [sx + hw, sy + qh, sx, sy + 2 * qh, sx, sy + 2 * qh + hw, sx + hw, sy + qh + hw].join(" ");
        return (
          <g key={i} className="cube" style={{ ["--c" as string]: i }} strokeLinejoin="round">
            <polygon points={left} fill={c.left} stroke={c.edge} strokeOpacity={c.edgeOpacity * 0.6} strokeWidth="0.7" />
            <polygon points={right} fill={c.right} stroke={c.edge} strokeOpacity={c.edgeOpacity * 0.45} strokeWidth="0.7" />
            <polygon points={top} fill={c.top} stroke={c.edge} strokeOpacity={c.edgeOpacity} strokeWidth="0.7" />
          </g>
        );
      })}
    </svg>
  );
}
