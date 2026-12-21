import type { ReactNode } from 'react';
import type { TableStatus } from '@sombill/shared-types/types';

export interface RadarTable {
  id: string;
  table_number: number;
  status: TableStatus;
}

const LABEL: Record<TableStatus, string> = {
  available: 'Free',
  occupied: 'Seated',
  bill_requested: 'Bill',
  payment_pending: 'Paying',
  cleaning: 'Cleaning',
};

/**
 * Ember skin signature for the Waiter dashboard hero: a live "floor radar". Every real table is a
 * blip on the rings (by table number), coloured by its status, with a sweep that keeps turning.
 */
export function EmberFloorRadar({
  tables,
  occupancyPct,
  ready,
  inKitchen,
  shiftSlot,
}: {
  tables: RadarTable[];
  occupancyPct: number;
  ready: number;
  inKitchen: number;
  /** The real shift line and start/end button, kept from the classic hero. */
  shiftSlot: ReactNode;
}) {
  const sorted = [...tables].sort((a, b) => a.table_number - b.table_number);
  const rings = [0.42, 0.66, 0.9];
  const perRing = Math.max(1, Math.ceil(sorted.length / rings.length));
  const counts = sorted.reduce<Record<string, number>>((acc, t) => {
    acc[t.status] = (acc[t.status] ?? 0) + 1;
    return acc;
  }, {});
  return (
    <div className="eg-radar-card" data-testid="floor-radar">
      <div className="eg-radar-shift">{shiftSlot}</div>
      <div className="eg-radar-body">
        <div className="eg-radar" role="img" aria-label={`Floor radar: ${occupancyPct}% of tables in use`}>
          <span className="eg-radar-sweep" aria-hidden />
          {rings.map((r) => (
            <span key={r} className="eg-radar-ring" style={{ inset: `${(1 - r) * 50}%` }} aria-hidden />
          ))}
          <span className="eg-radar-cross" aria-hidden />
          {sorted.map((t, i) => {
            const ring = Math.min(rings.length - 1, Math.floor(i / perRing));
            const idx = i - ring * perRing;
            const inRing = Math.min(perRing, sorted.length - ring * perRing);
            const a = (idx / inRing) * Math.PI * 2 - Math.PI / 2 + ring * 0.5;
            const rad = (rings[ring] ?? 0.9) * 50;
            return (
              <span
                key={t.id}
                className="eg-radar-blip"
                data-status={t.status}
                style={{ left: `${50 + Math.cos(a) * rad}%`, top: `${50 + Math.sin(a) * rad}%` }}
                title={`T${t.table_number} · ${LABEL[t.status]}`}
                aria-hidden
              >
                {t.table_number}
              </span>
            );
          })}
          <span className="eg-radar-core" aria-hidden>
            <b>{occupancyPct}%</b>
            <small>in use</small>
          </span>
        </div>
        <ul className="eg-radar-legend">
          {(['available', 'occupied', 'bill_requested', 'payment_pending', 'cleaning'] as TableStatus[]).map((s) => (
            <li key={s} data-status={s}>
              <i aria-hidden />
              {LABEL[s]}
              <b>{counts[s] ?? 0}</b>
            </li>
          ))}
          <li data-status="ready">
            <i aria-hidden />
            Pickup ready
            <b>{ready}</b>
          </li>
          <li data-status="kitchen">
            <i aria-hidden />
            In kitchen
            <b>{inKitchen}</b>
          </li>
        </ul>
      </div>
    </div>
  );
}
