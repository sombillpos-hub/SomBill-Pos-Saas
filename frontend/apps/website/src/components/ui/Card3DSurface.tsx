import React, { useRef } from 'react';
import { motion, useMotionTemplate, useMotionValue, useSpring, useTransform } from 'framer-motion';

export interface Card3DSurfaceProps {
  children: React.ReactNode;
  accentColor?: string;
  className?: string;
  onClick?: () => void;
  tiltMax?: number;
  featured?: boolean;
  style?: React.CSSProperties;
}

/**
 * 2026 Spatial 3D Card Engine:
 * Provides smooth spring-damped 3D perspective tilt, cursor-following specular glass glare,
 * top luminous bevel rim, and multi-layer physical 3D shadow elevation in both Light & Dark themes.
 */
export const Card3DSurface: React.FC<Card3DSurfaceProps> = ({
  children,
  accentColor = '#f97316',
  className = '',
  onClick,
  tiltMax = 6,
  featured = false,
  style,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);

  const mouseX = useMotionValue(0.5);
  const mouseY = useMotionValue(0.5);
  const px = useMotionValue(180);
  const py = useMotionValue(120);

  const smoothX = useSpring(mouseX, { stiffness: 220, damping: 24, mass: 0.45 });
  const smoothY = useSpring(mouseY, { stiffness: 220, damping: 24, mass: 0.45 });

  const rotateX = useTransform(smoothY, [0, 1], [tiltMax, -tiltMax]);
  const rotateY = useTransform(smoothX, [0, 1], [-tiltMax, tiltMax]);

  const glareBg = useMotionTemplate`radial-gradient(280px circle at ${px}px ${py}px, ${accentColor}26, rgba(255,255,255,0.12) 35%, transparent 72%)`;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;
    px.set(localX);
    py.set(localY);
    mouseX.set(Math.min(1, Math.max(0, localX / rect.width)));
    mouseY.set(Math.min(1, Math.max(0, localY / rect.height)));
  };

  const handleMouseLeave = () => {
    mouseX.set(0.5);
    mouseY.set(0.5);
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      className={`card-3d-perspective h-full ${onClick ? 'cursor-pointer' : ''}`}
      style={{ perspective: '1100px' }}
    >
      <motion.div
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
          ['--card-accent' as string]: accentColor,
          ...style,
        }}
        whileHover={{ y: -6 }}
        transition={{ type: 'spring', stiffness: 280, damping: 24 }}
        className={`card-3d-shell group relative h-full overflow-hidden ${featured ? 'card-3d-featured' : ''} ${className}`}
      >
        {/* Top 3D Luminous Accent Bevel Bar */}
        <div
          className="card-3d-top-rim pointer-events-none absolute inset-x-0 top-0 h-[2.5px] z-20 opacity-85 group-hover:opacity-100 transition-opacity"
          style={{
            background: `linear-gradient(90deg, transparent 5%, ${accentColor} 50%, transparent 95%)`,
          }}
          aria-hidden="true"
        />

        {/* Ambient Corner Volumetric Glow */}
        <div
          className="pointer-events-none absolute -top-16 -right-16 w-44 h-44 rounded-full blur-[54px] opacity-25 group-hover:opacity-50 transition-opacity duration-500 z-0"
          style={{ background: accentColor }}
          aria-hidden="true"
        />

        {/* Cursor-Tracking Specular Glass Glare */}
        <motion.div
          className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-10"
          style={{ background: glareBg }}
          aria-hidden="true"
        />

        {/* Inner Content Elevated in 3D Space */}
        <div className="relative z-10 h-full flex flex-col justify-between">{children}</div>
      </motion.div>
    </div>
  );
};
