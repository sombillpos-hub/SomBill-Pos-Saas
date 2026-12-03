import { useEffect, useState } from 'react';

/**
 * 2026 Flagship GPU-accelerated atmospheric canvas:
 * Architectural micro-grid, 3 soft drifting aurora orbs, glowing ember/ruby/gold particles,
 * and a shimmering top scroll progress bar. Pure CSS animations (respects prefers-reduced-motion).
 */
const PARTICLES = [
  { left: '6%', top: '16%', size: 6, delay: '0s', dur: '14s', tone: 'orange' },
  { left: '14%', top: '46%', size: 5, delay: '5.1s', dur: '19s', tone: 'amber' },
  { left: '22%', top: '74%', size: 4, delay: '2.2s', dur: '17s', tone: 'red' },
  { left: '30%', top: '12%', size: 4, delay: '4.8s', dur: '16s', tone: 'amber' },
  { left: '36%', top: '34%', size: 5, delay: '4.5s', dur: '15s', tone: 'amber' },
  { left: '44%', top: '62%', size: 6, delay: '1.6s', dur: '18s', tone: 'orange' },
  { left: '48%', top: '84%', size: 7, delay: '1.1s', dur: '19s', tone: 'orange' },
  { left: '56%', top: '20%', size: 4, delay: '2.7s', dur: '15s', tone: 'red' },
  { left: '62%', top: '48%', size: 5, delay: '3.4s', dur: '14s', tone: 'amber' },
  { left: '70%', top: '76%', size: 5, delay: '0.5s', dur: '17s', tone: 'orange' },
  { left: '75%', top: '28%', size: 6, delay: '5.2s', dur: '16s', tone: 'amber' },
  { left: '82%', top: '54%', size: 6, delay: '3.9s', dur: '17s', tone: 'red' },
  { left: '88%', top: '16%', size: 5, delay: '0.8s', dur: '18s', tone: 'orange' },
  { left: '93%', top: '78%', size: 4, delay: '2.9s', dur: '15s', tone: 'red' },
] as const;

export function AmbientBackdrop() {
  const [scrollPct, setScrollPct] = useState(0);

  useEffect(() => {
    const update = () => {
      const top = window.scrollY || document.documentElement.scrollTop;
      const height = document.documentElement.scrollHeight - document.documentElement.clientHeight;
      if (height <= 20) {
        setScrollPct(0);
        return;
      }
      setScrollPct(Math.min(100, Math.max(0, (top / height) * 100)));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return (
    <>
      {scrollPct > 0.5 && (
        <div className="sb-scroll-progress no-print" style={{ width: `${scrollPct}%` }} aria-hidden="true" />
      )}
      <div className="sb-ambient no-print" aria-hidden="true">
        <div className="sb-ambient-grid" />
        <span className="sb-orb sb-orb--1" />
        <span className="sb-orb sb-orb--2" />
        <span className="sb-orb sb-orb--3" />
        {PARTICLES.map((p, i) => (
          <span
            key={i}
            className={`sb-particle sb-particle--${p.tone}`}
            style={{
              left: p.left,
              top: p.top,
              width: `${p.size}px`,
              height: `${p.size}px`,
              animationDelay: p.delay,
              animationDuration: p.dur,
            }}
          />
        ))}
      </div>
    </>
  );
}
