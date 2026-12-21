import type { CSSProperties } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

export interface ReceiptTapeProps {
  venue: string;
  cashier: string;
  shiftOpen: boolean;
  collectPct: number;
  lines: { label: string; value: string; strong?: boolean; tone?: 'ok' | 'warn' | 'muted' }[];
  total: { label: string; value: string };
  stamp: string;
}

/** Deterministic barcode bars so the tape looks printed without random re-renders. */
function bars(seed: string) {
  const out: number[] = [];
  let h = 7;
  for (let i = 0; i < 46; i++) {
    h = (h * 31 + seed.charCodeAt(i % Math.max(1, seed.length))) % 9973;
    out.push(1 + (h % 3));
  }
  return out;
}

/**
 * Ember skin signature for the Cashier dashboard hero: a live thermal "receipt tape" that
 * slides out of a glowing printer slot and carries the shift's real figures.
 */
export function EmberReceiptTape({ venue, cashier, shiftOpen, collectPct, lines, total, stamp }: ReceiptTapeProps) {
  const reduce = useReducedMotion();
  return (
    <div className="eg-tape-wrap" data-testid="receipt-tape">
      <div className="eg-tape-slot" aria-hidden>
        <span className="eg-tape-slot-led" data-on={shiftOpen ? 'true' : 'false'} />
        <span className="eg-tape-slot-mouth" />
        <span className="eg-tape-slot-label">{shiftOpen ? 'SHIFT LIVE' : 'NO SHIFT'}</span>
      </div>
      <motion.div
        className="eg-tape"
        initial={reduce ? false : { clipPath: 'inset(0 0 100% 0)', y: -14 }}
        animate={{ clipPath: 'inset(0 0 0% 0)', y: 0 }}
        transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1], delay: 0.25 }}
        role="group"
        aria-label="Live shift receipt"
      >
        <div className="eg-tape-head">
          <p className="eg-tape-venue">{venue}</p>
          <p className="eg-tape-meta">
            {cashier} · {stamp}
          </p>
        </div>
        <div className="eg-tape-rule" aria-hidden />
        <div className="eg-tape-meter">
          <div className="eg-tape-meter-row">
            <span>COLLECTED</span>
            <b>{collectPct}%</b>
          </div>
          <div className="eg-tape-meter-track">
            <div className="eg-tape-meter-fill" style={{ '--w': `${collectPct}%` } as CSSProperties} />
          </div>
        </div>
        <dl className="eg-tape-lines">
          {lines.map((l) => (
            <div key={l.label} className="eg-tape-line" data-tone={l.tone} data-strong={l.strong ? 'true' : undefined}>
              <dt>{l.label}</dt>
              <span className="eg-tape-dots" aria-hidden />
              <dd>{l.value}</dd>
            </div>
          ))}
        </dl>
        <div className="eg-tape-rule" aria-hidden />
        <div className="eg-tape-total">
          <span>{total.label}</span>
          <b>{total.value}</b>
        </div>
        <div className="eg-tape-barcode" aria-hidden>
          {bars(venue + stamp).map((w, i) => (
            <i key={i} style={{ width: w }} />
          ))}
        </div>
        <p className="eg-tape-thanks" aria-hidden>
          *** MAHADSANID · THANK YOU ***
        </p>
      </motion.div>
    </div>
  );
}
