import { useEffect, useRef, useState, type ReactNode } from 'react';

interface ParsedNumber {
  prefix: string;
  target: number;
  decimals: number;
  useGrouping: boolean;
  suffix: string;
}

const NUMBER_RE = /^([^\d-]*)(-?[\d,]+(?:\.\d+)?)(.*)$/;

function parseNumericValue(val: ReactNode): ParsedNumber | null {
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return null;
    const str = String(val);
    const dot = str.indexOf('.');
    return {
      prefix: '',
      target: val,
      decimals: dot >= 0 ? str.length - dot - 1 : 0,
      useGrouping: false,
      suffix: '',
    };
  }
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  const match = trimmed.match(NUMBER_RE);
  if (!match) return null;
  const prefix = match[1] ?? '';
  const rawNum = match[2] ?? '';
  const suffix = match[3] ?? '';
  if (!rawNum) return null;
  // Avoid animating date-like strings or multi-number strings (e.g. "12 / 24", "2026-12-03")
  if (/\d/.test(suffix)) return null;
  const cleaned = rawNum.replace(/,/g, '');
  const target = Number(cleaned);
  if (!Number.isFinite(target)) return null;
  const dot = cleaned.indexOf('.');
  return {
    prefix,
    target,
    decimals: dot >= 0 ? cleaned.length - dot - 1 : 0,
    useGrouping: rawNum.includes(','),
    suffix,
  };
}

function formatAnimated(n: number, parsed: ParsedNumber): string {
  const fixed = n.toFixed(parsed.decimals);
  if (!parsed.useGrouping) return `${parsed.prefix}${fixed}${parsed.suffix}`;
  const [intPart, decPart] = fixed.split('.');
  const grouped = Number(intPart).toLocaleString('en-US');
  return `${parsed.prefix}${decPart !== undefined ? `${grouped}.${decPart}` : grouped}${parsed.suffix}`;
}

function shouldSkipMotion(): boolean {
  if (typeof window === 'undefined') return true;
  if (import.meta.env?.MODE === 'test') return true;
  if (document.documentElement.dataset.sbNet === 'slow') return true;
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/**
 * Smoothly counts up numeric KPI values (numbers, currencies like "$1,245.50",
 * percentages like "94.5%") on mount and when the target changes.
 * Automatically renders immediately in Vitest, reduced-motion, or slow-network modes.
 */
export function AnimatedValue({ value, duration = 640 }: { value: ReactNode; duration?: number }) {
  const parsed = parseNumericValue(value);
  const skip = shouldSkipMotion();
  const prevTargetRef = useRef<number>(0);
  const [display, setDisplay] = useState<string | null>(() =>
    parsed && !skip ? formatAnimated(0, parsed) : null,
  );

  useEffect(() => {
    if (!parsed || skip) {
      setDisplay(null);
      if (parsed) prevTargetRef.current = parsed.target;
      return;
    }

    const from = prevTargetRef.current;
    const to = parsed.target;
    prevTargetRef.current = to;

    if (from === to) {
      setDisplay(formatAnimated(to, parsed));
      return;
    }

    let rafId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      // Cubic ease-out for a silky deceleration
      const eased = 1 - Math.pow(1 - t, 3);
      const current = from + (to - from) * eased;
      setDisplay(formatAnimated(t >= 1 ? to : current, parsed));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, duration, skip]);

  if (!parsed || skip || display === null) {
    return <span className="sb-num-reveal">{value}</span>;
  }

  return <span className="sb-num-reveal tabular-nums">{display}</span>;
}
