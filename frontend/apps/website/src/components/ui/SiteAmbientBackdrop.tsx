import React, { useMemo } from 'react';
import Particles, { ParticlesProvider } from '@tsparticles/react';
import { loadSlim } from '@tsparticles/slim';

export interface SiteAmbientBackdropProps {
  darkMode: boolean;
}

/**
 * Site-wide 2026 Atmospheric Canvas:
 * Renders behind EVERY section of Home, Products, Solutions, Pricing, Resources, and Company.
 * Combines theme-aware interactive constellation particles, drifting sculptural aurora orbs,
 * subtle architectural grid depth, and tactile grain — optimized at 60fps.
 */
export const SiteAmbientBackdrop: React.FC<SiteAmbientBackdropProps> = ({ darkMode }) => {
  const particleOptions = useMemo(
    () => ({
      fullScreen: { enable: false },
      fpsLimit: 60,
      detectRetina: true,
      interactivity: {
        events: {
          onHover: {
            enable: true,
            mode: 'grab',
          },
        },
        modes: {
          grab: {
            distance: 165,
            links: {
              opacity: darkMode ? 0.52 : 0.42,
              color: darkMode ? '#fb923c' : '#ea580c',
            },
          },
        },
      },
      particles: {
        number: {
          value: 68,
          density: {
            enable: true,
            width: 1360,
            height: 900,
          },
        },
        color: {
          value: darkMode
            ? ['#ef4444', '#f97316', '#fbbf24', '#f8fafc']
            : ['#dc2626', '#ea580c', '#d97706', '#475569'],
        },
        links: {
          enable: true,
          distance: 145,
          color: darkMode ? '#f97316' : '#ea580c',
          opacity: darkMode ? 0.24 : 0.22,
          width: 1.1,
        },
        move: {
          enable: true,
          speed: 0.72,
          direction: 'none' as const,
          random: true,
          straight: false,
          outModes: {
            default: 'bounce' as const,
          },
        },
        opacity: {
          value: darkMode ? { min: 0.28, max: 0.75 } : { min: 0.32, max: 0.72 },
          animation: {
            enable: true,
            speed: 0.6,
            sync: false,
          },
        },
        size: {
          value: { min: 1.5, max: 3.4 },
        },
      },
    }),
    [darkMode],
  );

  return (
    <div className="site-ambient-backdrop fixed inset-0 pointer-events-none z-0 overflow-hidden" aria-hidden="true">
      {/* Subtle Full-Site Architectural Micro-Grid */}
      <div className="site-ambient-grid absolute inset-0" />

      {/* 3 Slow-Drifting Sculptural Aurora Clouds Across Viewport */}
      <div className="site-ambient-orb site-ambient-orb-1" />
      <div className="site-ambient-orb site-ambient-orb-2" />
      <div className="site-ambient-orb site-ambient-orb-3" />

      {/* Interactive Constellation Particles Layer */}
      <div className="absolute inset-0">
        <ParticlesProvider
          init={async (engine) => {
            await loadSlim(engine);
          }}
        >
          <Particles
            key={darkMode ? 'particles-dark' : 'particles-light'}
            id="sombill-global-particles"
            className="w-full h-full"
            options={particleOptions}
          />
        </ParticlesProvider>
      </div>

      {/* Subtle Edge Vignette for Cinematic Depth */}
      <div className="site-ambient-vignette absolute inset-0" />
    </div>
  );
};
