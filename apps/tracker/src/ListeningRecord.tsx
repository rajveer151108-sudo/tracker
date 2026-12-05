import { useMemo, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import { hourLabel } from "./listening";
import type { ListeningFacts } from "./listening";

// The month as a record: one groove per day (today on the outside edge, like the start of a side),
// one arc per hour around it (midnight at the top, clockwise). Brighter arcs are busier hours.
const C = 340;
const LABEL_R = 98;
const GROOVE_FROM = 114;
const GROOVE_TO = 282;
const GAP_DEG = 1.3;

function polar(r: number, deg: number): [number, number] {
  const a = ((deg - 90) * Math.PI) / 180;
  return [C + r * Math.cos(a), C + r * Math.sin(a)];
}

function arc(r: number, fromDeg: number, toDeg: number): string {
  const [x0, y0] = polar(r, fromDeg);
  const [x1, y1] = polar(r, toDeg);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

interface Hover { dayIndex: number; hour: number; x: number; y: number }

export default function ListeningRecord({
  facts,
  cover,
  decorative = false,
}: {
  facts: ListeningFacts;
  cover: string | null;
  decorative?: boolean;
}) {
  const [hover, setHover] = useState<Hover | null>(null);
  const figure = useRef<HTMLDivElement>(null);
  const span = facts.days.length;
  const pitch = (GROOVE_TO - GROOVE_FROM) / span;
  const width = Math.min(4.4, pitch - 1.4);

  const cells = useMemo(() => {
    const out: { key: string; d: string; t: number; i: number; h: number; dayIndex: number }[] = [];
    facts.days.forEach((day, dayIndex) => {
      // Newest day on the outside.
      const ring = span - 1 - dayIndex;
      const r = GROOVE_TO - pitch * ring - pitch / 2;
      day.hours.forEach((n, h) => {
        if (!n) return;
        const t = Math.sqrt(n / Math.max(1, facts.maxCell));
        out.push({ key: `${dayIndex}-${h}`, d: arc(r, h * 15 + GAP_DEG, (h + 1) * 15 - GAP_DEG), t, i: ring, h, dayIndex });
      });
    });
    return out;
  }, [facts, span, pitch]);

  const grooves = useMemo(
    () => Array.from({ length: span }, (_, ring) => GROOVE_TO - pitch * ring - pitch / 2),
    [span, pitch],
  );

  function onMove(event: ReactPointerEvent<SVGSVGElement>) {
    if (decorative || !figure.current) return;
    const box = event.currentTarget.getBoundingClientRect();
    const scale = 680 / box.width;
    const px = (event.clientX - box.left) * scale - C;
    const py = (event.clientY - box.top) * scale - C;
    const radius = Math.hypot(px, py);
    if (radius < GROOVE_FROM - pitch / 2 || radius > GROOVE_TO + pitch / 2) return setHover(null);
    const ring = Math.min(span - 1, Math.max(0, Math.floor((GROOVE_TO - radius) / pitch)));
    const angle = (Math.atan2(py, px) * 180) / Math.PI + 90;
    const hour = Math.floor((((angle % 360) + 360) % 360) / 15);
    const dayIndex = span - 1 - ring;
    const rect = figure.current.getBoundingClientRect();
    setHover({ dayIndex, hour, x: event.clientX - rect.left, y: event.clientY - rect.top });
  }

  const day = hover ? facts.days[hover.dayIndex] : null;
  const plays = day && hover ? day.hours[hover.hour] : 0;
  const ariaLabel = decorative
    ? undefined
    : `Your last ${span} days as a record. ${facts.total} plays across ${facts.activeDays} days${
        facts.peakHour !== null ? `, most often around ${hourLabel(facts.peakHour)}` : ""
      }.`;

  return (
    <div className="record" ref={figure} aria-hidden={decorative || undefined}>
      <svg
        viewBox="0 0 680 680"
        role={decorative ? undefined : "img"}
        aria-label={ariaLabel}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <radialGradient id="rec-body" cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#1b1522" />
            <stop offset="0.62" stopColor="#0d0a12" />
            <stop offset="1" stopColor="#07050a" />
          </radialGradient>
          <clipPath id="rec-label"><circle cx={C} cy={C} r={LABEL_R} /></clipPath>
          <filter id="rec-bloom" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>

        <circle cx={C} cy={C} r={GROOVE_TO + 14} fill="url(#rec-body)" />
        <circle cx={C} cy={C} r={GROOVE_TO + 14} fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="1.2" />

        <g className="rec-grooves">
          {grooves.map((r, i) => (
            <circle key={i} cx={C} cy={C} r={r} fill="none" stroke="rgba(255,255,255,.05)" strokeWidth={width} />
          ))}
        </g>

        <use href="#rec-cells" filter="url(#rec-bloom)" className="rec-bloom" />
        <g id="rec-cells">
          {cells.map((cell) => (
            <path
              key={cell.key}
              d={cell.d}
              pathLength={1}
              className={`rec-cell${hover && hover.dayIndex === cell.dayIndex && hover.hour === cell.h ? " is-hover" : ""}`}
              fill="none"
              strokeWidth={width}
              strokeLinecap="round"
              style={
                {
                  "--i": cell.i,
                  "--h": cell.h,
                  stroke: `color-mix(in srgb, var(--tint-a) ${Math.round(28 + cell.t * 72)}%, var(--tint-b))`,
                  opacity: 0.32 + cell.t * 0.68,
                } as CSSProperties
              }
            />
          ))}
        </g>

        {cover ? (
          <image href={cover} x={C - LABEL_R} y={C - LABEL_R} width={LABEL_R * 2} height={LABEL_R * 2} clipPath="url(#rec-label)" preserveAspectRatio="xMidYMid slice" />
        ) : (
          <circle cx={C} cy={C} r={LABEL_R} fill="url(#rec-body)" />
        )}
        <circle cx={C} cy={C} r={LABEL_R} fill="none" stroke="rgba(0,0,0,.55)" strokeWidth="3" />
        <circle cx={C} cy={C} r={LABEL_R - 1.5} fill="none" stroke="rgba(255,255,255,.22)" strokeWidth="1" />
        <circle cx={C} cy={C} r="7" fill="#0a070d" stroke="rgba(255,255,255,.35)" strokeWidth="1" />

        {!decorative && (
          <g className="rec-hours" aria-hidden="true">
            <text x={C} y="22" textAnchor="middle">12 am</text>
            <text x="676" y={C + 4} textAnchor="end">6 am</text>
            <text x={C} y="666" textAnchor="middle">12 pm</text>
            <text x="4" y={C + 4} textAnchor="start">6 pm</text>
          </g>
        )}
      </svg>
      <div className="record-sheen" aria-hidden="true" />
      {hover && day && (
        <div className="record-tip" style={{ left: hover.x, top: hover.y }} role="status">
          <b>{plays} {plays === 1 ? "play" : "plays"}</b>
          <span>{day.date.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}, {hourLabel(hover.hour)}</span>
        </div>
      )}
    </div>
  );
}
