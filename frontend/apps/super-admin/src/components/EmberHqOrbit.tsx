import { formatMoney } from '@sombill/shared-utils/format';
import { convert, secondary, type Fx } from '../features/lib/money';
import type { BranchSummary } from '../features/types';

/**
 * Ember skin signature for the Super Admin hero: "HQ Orbit". The group's core shows today's gross
 * revenue; every real branch orbits it as a planet sized by its share of today's sales, with its open
 * registers. Values only come from org_branch_summary rows.
 */
export function EmberHqOrbit({
  rows,
  revenue,
  occupancyPct,
  branches,
  registers,
  onDuty,
  fx,
  loading,
}: {
  rows: BranchSummary[];
  revenue: number;
  occupancyPct: number | null;
  branches: number;
  registers: number;
  onDuty: number;
  fx: Fx;
  loading: boolean;
}) {
  const conv = rows.map((r) => ({ r, v: convert(Number(r.gross) || 0, r.currency, fx.reporting, fx) ?? 0 }));
  const max = Math.max(1, ...conv.map((c) => c.v));
  const total = conv.reduce((s, c) => s + c.v, 0);
  const sec = secondary(revenue, fx);
  return (
    <div className="eg-orbit-card" data-testid="hq-orbit">
      <div className="eg-orbit" role="img" aria-label={`HQ orbit: ${rows.length} branches around the group core`}>
        <span className="eg-orbit-ring eg-orbit-ring--outer" aria-hidden />
        <span className="eg-orbit-ring eg-orbit-ring--inner" aria-hidden />
        <span className="eg-orbit-comet" aria-hidden />
        <div className="eg-orbit-core">
          <small>Gross today</small>
          <b>{loading ? '—' : formatMoney(revenue, fx.reporting)}</b>
          {sec && !loading && <em>{sec}</em>}
        </div>
        {conv.map(({ r, v }, i) => {
          const a = (i / Math.max(1, conv.length)) * Math.PI * 2 - Math.PI / 2;
          const size = 34 + Math.round((v / max) * 22);
          const share = total > 0 ? Math.round((v / total) * 100) : 0;
          return (
            <div
              key={r.restaurant_id}
              className="eg-orbit-planet"
              data-live={r.open_cashier_shifts > 0 ? 'true' : 'false'}
              style={{ left: `${50 + Math.cos(a) * 42}%`, top: `${48 + Math.sin(a) * 36}%` }}
              title={`${r.name}: ${formatMoney(Number(r.gross) || 0, r.currency)}`}
            >
              <span className="eg-orbit-ball" style={{ width: size, height: size }} aria-hidden>
                {share}%
              </span>
              <span className="eg-orbit-name">{r.name}</span>
              <span className="eg-orbit-meta">
                {r.open_cashier_shifts} reg · {r.tables_occupied}/{r.tables_total} tbl
              </span>
            </div>
          );
        })}
      </div>
      <div className="eg-orbit-stats">
        <div>
          <p>Branches</p>
          <b>{branches}</b>
        </div>
        <div>
          <p>Registers</p>
          <b data-tone="ok">{registers}</b>
        </div>
        <div>
          <p>On duty</p>
          <b data-tone="warm">{onDuty}</b>
        </div>
        <div>
          <p>Occupancy</p>
          <b>{occupancyPct === null ? '—' : `${occupancyPct}%`}</b>
        </div>
      </div>
    </div>
  );
}
