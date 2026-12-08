import type { Room, RoomKind } from "@/lib/types";
import { roomName } from "@/lib/options";
import { formatArea, formatUAHShort } from "@/lib/format";
import { cn } from "@/lib/utils";
import { kitchenZoneArea } from "@/lib/layouts";

/**
 * A schematic floor plan drawn from the estimate's own rooms: each room is a
 * rectangle with its real area, annotated with what its renovation costs.
 * It is a diagram, not a survey drawing — proportions follow the areas, not
 * the real walls — and it says so in its caption.
 *
 * Layout: habitable rooms in one band, service rooms (kitchen, bathroom,
 * hallway…) in a second band, a balcony as a strip outside the outer wall.
 */

const HABITABLE: RoomKind[] = ["living", "kitchen-living", "bedroom", "kids", "other"];
const SERVICE_ORDER: RoomKind[] = ["kitchen", "hallway", "bathroom", "toilet"];

export interface PlanRoom {
  room: Room;
  /** Cost of the room's renovation; omit to draw areas only (e.g. while planning). */
  amount?: number;
}

interface Box {
  r: PlanRoom;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Plan geometry in metres. */
export function planLayout(rooms: PlanRoom[], aspect = 1.55) {
  const balcony = rooms.filter((r) => r.room.kind === "balcony");
  const main = rooms.filter((r) => r.room.kind !== "balcony" && r.room.area > 0);
  const top = main.filter((r) => HABITABLE.includes(r.room.kind)).sort((a, b) => b.room.area - a.room.area);
  const service = main
    .filter((r) => !HABITABLE.includes(r.room.kind))
    .sort((a, b) => SERVICE_ORDER.indexOf(a.room.kind) - SERVICE_ORDER.indexOf(b.room.kind));
  const bands = [top, service].filter((b) => b.length);
  const total = main.reduce((s, r) => s + r.room.area, 0) || 1;
  const W = Math.sqrt(total * aspect);
  const H = total / W;

  const boxes: Box[] = [];
  let y = 0;
  for (const band of bands) {
    const bandArea = band.reduce((s, r) => s + r.room.area, 0);
    const h = bandArea / W;
    let x = 0;
    for (const r of band) {
      const w = r.room.area / h;
      boxes.push({ r, x, y, w, h });
      x += w;
    }
    y += h;
  }
  // Balconies hang off the outer wall, right-aligned, about 1.2 m deep.
  const balconyBoxes: Box[] = [];
  let bx = W;
  for (const r of balcony) {
    const h = Math.min(1.4, Math.max(1, r.room.area / 3));
    const w = Math.min(W * 0.6, r.room.area / h);
    bx -= w;
    balconyBoxes.push({ r, x: bx, y: -h, w, h });
  }
  return { W, H, boxes, balconyBoxes, bandBreak: bands.length > 1 ? bands[0].reduce((s, r) => s + r.room.area, 0) / W : null };
}

const metres = (n: number) => `${new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(n)} м`;

interface PlanDrawingProps {
  rooms: PlanRoom[];
  className?: string;
  /** Draws the walls on first paint (one orchestrated moment; off for reduced motion). */
  animate?: boolean;
  /** Accessible summary of what the plan shows. */
  label: string;
}

export function PlanDrawing({ rooms, className, animate = false, label }: PlanDrawingProps) {
  const { W, H, boxes, balconyBoxes } = planLayout(rooms);
  const U = 100; // SVG units per metre
  const balconyDepth = balconyBoxes.length ? Math.max(...balconyBoxes.map((b) => b.h)) : 0;
  const pad = 0.55; // room for dimension lines, m
  const vb = { x: -pad, y: -pad - balconyDepth, w: W + pad * 2, h: H + pad * 2 + balconyDepth };
  const pct = (x: number, axis: "x" | "y") => (axis === "x" ? ((x - vb.x) / vb.w) * 100 : ((x - vb.y) / vb.h) * 100);
  const draw = animate ? "motion-safe:[stroke-dasharray:1] motion-safe:animate-draw" : "";

  // Door openings: each habitable room opens onto the service band; each service room onto the room above it.
  const doors = boxes
    // Service rooms in a shallow band keep their door off the drawing: it would cross the label.
    .filter((b) => (b.y === 0 ? boxes.some((o) => o.y > 0) : b.h >= 1.6))
    .map((b) => {
      const onBottom = b.y === 0; // top band: door in its bottom wall, at the left, opening up into the room
      const yWall = onBottom ? b.y + b.h : b.y;
      const leaf = Math.min(0.8, b.w * 0.4);
      // Service rooms: door at the right end of their top wall, so it never crosses the label at the left.
      const x0 = onBottom ? b.x + Math.min(0.35, b.w * 0.15) : b.x + b.w - leaf - Math.min(0.25, b.w * 0.1);
      return { x0, yWall, leaf, dir: onBottom ? -1 : 1, key: b.r.room.id };
    })
    .filter((d) => d.leaf > 0.3);
  // Windows: on the outer wall of habitable rooms (top edge) and the kitchen.
  const windows = boxes
    .filter((b) => b.y === 0 && HABITABLE.includes(b.r.room.kind))
    .map((b) => ({ x: b.x + b.w * 0.3, w: Math.min(1.6, b.w * 0.4), y: 0, key: b.r.room.id }));

  return (
    <figure className={cn("relative", className)}>
      <div className="@container relative" style={{ aspectRatio: `${vb.w} / ${vb.h}` }}>
        <svg
          viewBox={`${vb.x * U} ${vb.y * U} ${vb.w * U} ${vb.h * U}`}
          className="absolute inset-0 size-full overflow-visible text-ink"
          role="img"
          aria-label={label}
          fill="none"
          stroke="currentColor"
          strokeLinecap="square"
        >
          {/* Outer walls: heavy line, as on a plan. */}
          <rect
            x={0}
            y={0}
            width={W * U}
            height={H * U}
            strokeWidth={9}
            pathLength={1}
            className={draw}
            vectorEffect="non-scaling-stroke"
            style={{ strokeWidth: 3.2 }}
          />
          {/* Partitions. */}
          {boxes.map((b) => (
            <rect
              key={b.r.room.id}
              x={b.x * U}
              y={b.y * U}
              width={b.w * U}
              height={b.h * U}
              pathLength={1}
              vectorEffect="non-scaling-stroke"
              style={{ strokeWidth: 1.25 }}
              className={cn(draw, "motion-safe:[animation-delay:250ms]")}
            />
          ))}
          {/* Kitchen zone of a kitchen-living room: priced as a kitchen, marked with a dashed boundary. */}
          {boxes
            .filter((b) => b.r.room.kind === "kitchen-living")
            .map((b) => {
              const zw = Math.min(b.w * 0.6, kitchenZoneArea(b.r.room.area) / b.h);
              const x = (b.x + b.w - zw) * U;
              return (
                <g key={`${b.r.room.id}-zone`} className="text-accent-strong">
                  <line x1={x} x2={x} y1={b.y * U} y2={(b.y + b.h) * U} vectorEffect="non-scaling-stroke" style={{ strokeWidth: 1 }} strokeDasharray="5 4" />
                </g>
              );
            })}
          {/* Balcony: thin line outside the outer wall. */}
          {balconyBoxes.map((b) => (
            <rect
              key={b.r.room.id}
              x={b.x * U}
              y={b.y * U}
              width={b.w * U}
              height={b.h * U}
              vectorEffect="non-scaling-stroke"
              style={{ strokeWidth: 1 }}
              strokeDasharray="6 5"
              className="text-ink/60"
            />
          ))}
          {/* Door openings with their swing. */}
          <g className={cn(animate && "motion-safe:animate-fade motion-safe:[animation-delay:1100ms]")}>
            {doors.map((d) => (
              <g key={d.key}>
                <line
                  x1={d.x0 * U}
                  x2={(d.x0 + d.leaf) * U}
                  y1={d.yWall * U}
                  y2={d.yWall * U}
                  stroke="var(--color-background)"
                  vectorEffect="non-scaling-stroke"
                  style={{ strokeWidth: 3.5 }}
                />
                <line
                  x1={d.x0 * U}
                  y1={d.yWall * U}
                  x2={d.x0 * U}
                  y2={(d.yWall + d.dir * d.leaf) * U}
                  vectorEffect="non-scaling-stroke"
                  style={{ strokeWidth: 1.25 }}
                />
                <path
                  d={`M ${(d.x0 + d.leaf) * U} ${d.yWall * U} A ${d.leaf * U} ${d.leaf * U} 0 0 ${d.dir === -1 ? 0 : 1} ${d.x0 * U} ${(d.yWall + d.dir * d.leaf) * U}`}
                  vectorEffect="non-scaling-stroke"
                  style={{ strokeWidth: 0.75 }}
                  className="text-ink/55"
                />
              </g>
            ))}
            {/* Windows: a break in the outer wall with the glazing line. */}
            {windows.map((w) => (
              <g key={w.key}>
                <line x1={w.x * U} x2={(w.x + w.w) * U} y1={0} y2={0} stroke="var(--color-background)" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 4.5 }} />
                <line x1={w.x * U} x2={(w.x + w.w) * U} y1={-4} y2={-4} vectorEffect="non-scaling-stroke" style={{ strokeWidth: 0.75 }} />
                <line x1={w.x * U} x2={(w.x + w.w) * U} y1={4} y2={4} vectorEffect="non-scaling-stroke" style={{ strokeWidth: 0.75 }} />
              </g>
            ))}
          </g>
          {/* Dimension lines: overall width (bottom) and depth (left). */}
          <g className="text-muted" vectorEffect="non-scaling-stroke">
            <line x1={0} x2={W * U} y1={(H + 0.32) * U} y2={(H + 0.32) * U} vectorEffect="non-scaling-stroke" style={{ strokeWidth: 0.75 }} />
            <line x1={0} x2={0} y1={(H + 0.2) * U} y2={(H + 0.44) * U} vectorEffect="non-scaling-stroke" style={{ strokeWidth: 0.75 }} />
            <line x1={W * U} x2={W * U} y1={(H + 0.2) * U} y2={(H + 0.44) * U} vectorEffect="non-scaling-stroke" style={{ strokeWidth: 0.75 }} />
            <line x1={-0.32 * U} x2={-0.32 * U} y1={0} y2={H * U} vectorEffect="non-scaling-stroke" style={{ strokeWidth: 0.75 }} />
            <line x1={-0.44 * U} x2={-0.2 * U} y1={0} y2={0} vectorEffect="non-scaling-stroke" style={{ strokeWidth: 0.75 }} />
            <line x1={-0.44 * U} x2={-0.2 * U} y1={H * U} y2={H * U} vectorEffect="non-scaling-stroke" style={{ strokeWidth: 0.75 }} />
          </g>
        </svg>

        {/* Measurements as text, positioned over the dimension lines. */}
        <span
          aria-hidden
          className="tabular absolute -translate-x-1/2 -translate-y-1/2 bg-background px-1.5 text-[0.75rem] text-muted"
          style={{ left: `${pct(W / 2, "x")}%`, top: `${pct(H + 0.32, "y")}%` }}
        >
          {metres(W)}
        </span>
        <span
          aria-hidden
          className="tabular absolute -translate-x-1/2 -translate-y-1/2 -rotate-90 bg-background px-1.5 text-[0.75rem] text-muted"
          style={{ left: `${pct(-0.32, "x")}%`, top: `${pct(H / 2, "y")}%` }}
        >
          {metres(H)}
        </span>

        {boxes
          .filter((b) => b.r.room.kind === "kitchen-living")
          .map((b) => {
            const zw = Math.min(b.w * 0.6, kitchenZoneArea(b.r.room.area) / b.h);
            return (
              <span
                key={`${b.r.room.id}-zone-label`}
                aria-hidden
                className="absolute px-[clamp(4px,1.2cqw,10px)] text-[clamp(0.625rem,1.8cqw,0.8125rem)] text-accent-strong"
                style={{ left: `${pct(b.x + b.w - zw, "x")}%`, top: `${pct(b.y + b.h / 2, "y")}%` }}
              >
                кухонна зона
              </span>
            );
          })}
        {/* Room annotations: name, area, cost. Real text, so it stays legible at any size. */}
        {[...boxes, ...balconyBoxes].map((b, i) => {
          const narrow = b.w / W < 0.2;
          const shallow = b.h < 1.3; // balconies and thin strips: one line
          const big = b.w / W >= 0.35 && b.h / H >= 0.5;
          // Doors sit at the bottom-left of the first band and the top-left of the second: keep labels clear of them.
          const anchor = b.y === 0 && boxes.length > 1 && boxes.some((o) => o.y > 0) ? "justify-start" : "justify-end";
          return (
            <div
              key={b.r.room.id}
              aria-hidden
              className={cn(
                "absolute flex overflow-hidden p-[clamp(5px,1.6cqw,14px)] leading-tight",
                shallow ? "flex-row flex-wrap items-baseline gap-x-1.5" : cn("flex-col gap-0.5", anchor),
                animate && "motion-safe:animate-fade",
              )}
              style={{
                left: `${pct(b.x, "x")}%`,
                top: `${pct(b.y, "y")}%`,
                width: `${(b.w / vb.w) * 100}%`,
                height: `${(b.h / vb.h) * 100}%`,
                animationDelay: animate ? `${900 + i * 90}ms` : undefined,
              }}
            >
              <span
                className={cn(
                  "line-clamp-2 break-words text-ink/80",
                  big ? "text-[clamp(0.75rem,2.6cqw,1rem)]" : "text-[clamp(0.6875rem,2.1cqw,0.875rem)]",
                  narrow && !shallow && "hidden @min-[420px]:block",
                )}
              >
                {roomName(b.r.room)}
              </span>
              {!shallow && (
                <span className="tabular truncate text-[clamp(0.625rem,1.9cqw,0.8125rem)] text-muted">{formatArea(b.r.room.area)}</span>
              )}
              {b.r.amount !== undefined && (
                <span
                  className={cn(
                    "figure truncate leading-none text-ink",
                    big ? "mt-1 text-[clamp(1.125rem,5.4cqw,2.375rem)]" : "text-[clamp(0.8125rem,2.9cqw,1.25rem)]",
                  )}
                >
                  {/* Narrow rooms drop the unit on small screens; the caption says the sums are in thousands. */}
                  {narrow || shallow ? (
                    <>
                      {Math.round(b.r.amount / 1000)}
                      <span className="hidden @min-[420px]:inline"> тис.</span>
                    </>
                  ) : (
                    formatUAHShort(b.r.amount).replace(/\s₴$/, "")
                  )}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </figure>
  );
}
