import type { CSSProperties } from 'react';

export interface RailTicket {
  id: string;
  orderNumber: number;
  where: string;
  status: string;
  minutes: number;
  items: number;
}

/**
 * Ember skin signature for the Kitchen dashboard hero: the "pass rail". The oldest real tickets hang
 * from a steel rail like paper chits; each one heats up (cool → warm → hot) against the kitchen SLA.
 */
export function EmberTicketRail({
  tickets,
  counts,
  sla,
}: {
  tickets: RailTicket[];
  counts: { new: number; cooking: number; ready: number };
  sla: { warnMinutes: number; urgentMinutes: number };
}) {
  return (
    <div className="eg-rail-card" data-testid="ticket-rail">
      <div className="eg-rail" aria-hidden>
        <span className="eg-rail-bar" />
        <span className="eg-rail-lamp" />
      </div>
      {tickets.length ? (
        <ul className="eg-rail-chits" aria-label="Oldest open tickets">
          {tickets.map((t, i) => {
            const heat = t.minutes >= sla.urgentMinutes ? 'hot' : t.minutes >= sla.warnMinutes ? 'warm' : 'cool';
            const pct = Math.min(100, Math.round((t.minutes / Math.max(1, sla.urgentMinutes)) * 100));
            return (
              <li
                key={t.id}
                className="eg-chit"
                data-heat={heat}
                style={{ '--tilt': `${(i % 2 ? 1 : -1) * (1.5 + i)}deg`, '--heat': `${pct}%` } as CSSProperties}
              >
                <span className="eg-chit-clip" aria-hidden />
                <b className="eg-chit-no">#{t.orderNumber}</b>
                <span className="eg-chit-where">{t.where}</span>
                <span className="eg-chit-time">{t.minutes}m</span>
                <span className="eg-chit-meta">
                  {t.items} item{t.items === 1 ? '' : 's'} · {t.status}
                </span>
                <span className="eg-chit-heat" aria-hidden>
                  <i />
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="eg-rail-empty">All clear — the rail is empty.</p>
      )}
      <div className="eg-rail-stats">
        <div data-tone="new">
          <b>{counts.new}</b>
          <span>New</span>
        </div>
        <div data-tone="cook">
          <b>{counts.cooking}</b>
          <span>Cooking</span>
        </div>
        <div data-tone="ready">
          <b>{counts.ready}</b>
          <span>Ready</span>
        </div>
        <div data-tone="sla">
          <b>
            {sla.warnMinutes}/{sla.urgentMinutes}
          </b>
          <span>SLA min</span>
        </div>
      </div>
    </div>
  );
}
