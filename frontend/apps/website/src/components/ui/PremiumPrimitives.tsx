import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Particles, { ParticlesProvider } from '@tsparticles/react';
import { loadSlim } from '@tsparticles/slim';
import { Card3DSurface } from './Card3DSurface';
import {
  Activity,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  Clock,
  Coins,
  Cpu,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Flame,
  Globe,
  Handshake,
  HelpCircle,
  Layers,
  LayoutGrid,
  LifeBuoy,
  Lock,
  MessageSquare,
  Monitor,
  Package,
  PhoneCall,
  PlayCircle,
  Printer,
  QrCode,
  Receipt,
  Rocket,
  Search,
  Server,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Store,
  Tablet,
  TrendingUp,
  Users,
  Utensils,
  Video,
  Wallet,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';

export const SOMBILL_ACCENTS = [
  '#ef4444', // Crimson
  '#f97316', // Orange
  '#f59e0b', // Amber
  '#f43f5e', // Rose
  '#10b981', // Emerald
] as const;

export function getAccentByIndex(idx: number): string {
  return SOMBILL_ACCENTS[Math.abs(idx) % SOMBILL_ACCENTS.length];
}

/**
 * Top Fixed 3px Shimmering Scroll Progress Bar with Glowing Tip
 */
export const ScrollProgressBar: React.FC = () => {
  const [progress, setProgress] = useState(8);

  useEffect(() => {
    const updateScroll = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const docHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight;
      if (docHeight <= 0) {
        setProgress(12);
        return;
      }
      const pct = Math.min(100, Math.max(4, (scrollTop / docHeight) * 100));
      setProgress(pct);
    };
    updateScroll();
    window.addEventListener('scroll', updateScroll, { passive: true });
    return () => window.removeEventListener('scroll', updateScroll);
  }, []);

  return <div className="top-scroll-progress-bar" style={{ width: `${progress}%` }} aria-hidden="true" />;
};

/**
 * Pillar 1: Custom Typewriter Effect in Hero Title
 */
export interface TypewriterProps {
  words?: string[];
  typingSpeed?: number;
  deletingSpeed?: number;
  pauseDelay?: number;
}

export const Typewriter: React.FC<TypewriterProps> = ({
  words = ['Hospitality', 'Billing & POS', 'Hotel Operations', 'Restaurant Tech', 'Guest Experience', 'Smart Payments'],
  typingSpeed = 70,
  deletingSpeed = 40,
  pauseDelay = 2000,
}) => {
  const [wordIndex, setWordIndex] = useState(0);
  const [subText, setSubText] = useState(words[0] || 'Hospitality');
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const currentFullWord = words[wordIndex % words.length] || 'Hospitality';

    let timer: ReturnType<typeof setTimeout>;
    if (!isDeleting && subText === currentFullWord) {
      timer = setTimeout(() => setIsDeleting(true), pauseDelay);
    } else if (isDeleting && subText === '') {
      setIsDeleting(false);
      setWordIndex((prev) => (prev + 1) % words.length);
    } else {
      timer = setTimeout(
        () => {
          const nextLength = isDeleting ? subText.length - 1 : subText.length + 1;
          setSubText(currentFullWord.slice(0, nextLength));
        },
        isDeleting ? deletingSpeed : typingSpeed,
      );
    }

    return () => clearTimeout(timer);
  }, [subText, isDeleting, wordIndex, words, typingSpeed, deletingSpeed, pauseDelay]);

  return (
    <span className="hero-typewriter-wrap">
      <span className="gradient-text">{subText || '\u00A0'}</span>
      <span className="typewriter-cursor" aria-hidden="true">
        |
      </span>
    </span>
  );
};

/**
 * Pillar 2 (Layer C): Interactive Hero Particles (@tsparticles/react + @tsparticles/slim)
 */
export const PremiumParticles: React.FC<{ id?: string }> = ({ id = 'sombill-hero-particles' }) => {
  return (
    <ParticlesProvider
      init={async (engine) => {
        await loadSlim(engine);
      }}
    >
      <Particles
        id={id}
        className="absolute inset-0 pointer-events-auto z-0"
        options={{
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
                distance: 155,
                links: {
                  opacity: 0.42,
                  color: '#f97316',
                },
              },
            },
          },
          particles: {
            number: {
              value: 75,
              density: {
                enable: true,
                width: 1200,
                height: 800,
              },
            },
            color: {
              value: ['#dc2626', '#f97316', '#fbbf24', '#ffffff'],
            },
            links: {
              enable: true,
              distance: 135,
              color: '#f97316',
              opacity: 0.18,
              width: 1,
            },
            move: {
              enable: true,
              speed: 0.85,
              direction: 'none',
              random: true,
              straight: false,
              outModes: {
                default: 'bounce',
              },
            },
            opacity: {
              value: { min: 0.2, max: 0.65 },
            },
            size: {
              value: { min: 1.2, max: 3.2 },
            },
          },
        }}
      />
    </ParticlesProvider>
  );
};

/**
 * Pillar 2 (Layer D): ScrollReveal Component with IntersectionObserver (threshold: 0.12)
 */
export const ScrollReveal: React.FC<{
  children: React.ReactNode;
  delayMs?: number;
  className?: string;
}> = ({ children, delayMs = 0, className = '' }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
          }
        });
      },
      { threshold: 0.12 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0px)' : 'translateY(32px)',
        transition: `opacity 0.7s cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms, transform 0.7s cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms`,
      }}
    >
      {children}
    </div>
  );
};

/**
 * Pillar 2 (Layer D): Smooth AnimatedCounter using requestAnimationFrame & cubic ease-out
 */
export const AnimatedCounter: React.FC<{
  end: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  durationMs?: number;
  className?: string;
}> = ({ end, decimals = 0, prefix = '', suffix = '', durationMs = 1500, className = '' }) => {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [val, setVal] = useState<number>(end);
  const hasAnimatedRef = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && !hasAnimatedRef.current) {
            hasAnimatedRef.current = true;
            const startTime = performance.now();
            const step = (now: number) => {
              const prog = Math.min(1, (now - startTime) / durationMs);
              const eased = 1 - Math.pow(1 - prog, 3);
              setVal(end * eased);
              if (prog < 1) {
                requestAnimationFrame(step);
              } else {
                setVal(end);
              }
            };
            requestAnimationFrame(step);
            observer.disconnect();
          }
        });
      },
      { threshold: 0.12 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [end, durationMs]);

  const formatted = decimals > 0 ? val.toFixed(decimals) : Math.round(val).toLocaleString('en-US');

  return (
    <span ref={ref} className={`font-mono tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};

/**
 * Maps legacy material icon strings or semantic names to crisp Lucide React icons
 */
export function renderMappedLucideIcon(name: string, sizeClass = 'w-5 h-5'): React.ReactNode {
  const key = (name || '').trim().toLowerCase();
  switch (key) {
    case 'point_of_sale':
    case 'pos':
    case 'terminal':
      return <Monitor className={sizeClass} />;
    case 'contactless':
    case 'nfc':
    case 'sensors':
    case 'tap_and_play':
      return <Smartphone className={sizeClass} />;
    case 'qr_code_2':
    case 'qr_code_scanner':
    case 'qr':
      return <QrCode className={sizeClass} />;
    case 'kitchen':
    case 'skillet':
    case 'restaurant_menu':
    case 'dining':
    case 'restaurant':
      return <ChefHat className={sizeClass} />;
    case 'table_restaurant':
    case 'table_bar':
    case 'deck':
      return <LayoutGrid className={sizeClass} />;
    case 'menu_book':
    case 'book':
      return <BookOpen className={sizeClass} />;
    case 'receipt_long':
    case 'receipt':
      return <Receipt className={sizeClass} />;
    case 'inventory_2':
    case 'inventory':
    case 'warehouse':
      return <Package className={sizeClass} />;
    case 'payments':
    case 'credit_card':
    case 'account_balance_wallet':
      return <Wallet className={sizeClass} />;
    case 'account_balance':
    case 'request_quote':
    case 'calculate':
      return <FileSpreadsheet className={sizeClass} />;
    case 'badge':
    case 'groups':
    case 'people':
    case 'engineering':
      return <Users className={sizeClass} />;
    case 'hub':
    case 'domain':
    case 'apartment':
    case 'hotel':
    case 'storefront':
      return <Building2 className={sizeClass} />;
    case 'insights':
    case 'querystats':
    case 'analytics':
    case 'monitoring':
    case 'trending_up':
      return <BarChart3 className={sizeClass} />;
    case 'phonelink_ring':
    case 'smartphone':
    case 'phone_iphone':
      return <Smartphone className={sizeClass} />;
    case 'currency_exchange':
    case 'paid':
    case 'attach_money':
      return <Coins className={sizeClass} />;
    case 'wifi_off':
      return <WifiOff className={sizeClass} />;
    case 'wifi':
    case 'router':
    case 'lan':
      return <Wifi className={sizeClass} />;
    case 'print':
      return <Printer className={sizeClass} />;
    case 'tablet_mac':
    case 'tablet_android':
      return <Tablet className={sizeClass} />;
    case 'article':
    case 'description':
      return <FileText className={sizeClass} />;
    case 'support_agent':
    case 'help':
      return <LifeBuoy className={sizeClass} />;
    case 'smart_display':
    case 'play_circle':
      return <Video className={sizeClass} />;
    case 'quiz':
      return <HelpCircle className={sizeClass} />;
    case 'new_releases':
    case 'bolt':
      return <Zap className={sizeClass} />;
    case 'verified':
    case 'verified_user':
    case 'admin_panel_settings':
    case 'security':
      return <ShieldCheck className={sizeClass} />;
    case 'call':
      return <PhoneCall className={sizeClass} />;
    case 'handshake':
      return <Handshake className={sizeClass} />;
    case 'work':
      return <Briefcase className={sizeClass} />;
    case 'rocket_launch':
      return <Rocket className={sizeClass} />;
    case 'local_cafe':
    case 'coffee':
      return <Flame className={sizeClass} />;
    case 'fastfood':
    case 'lunch_dining':
    case 'bakery_dining':
      return <Utensils className={sizeClass} />;
    case 'schedule':
    case 'timer':
    case 'speed':
      return <Clock className={sizeClass} />;
    case 'memory':
      return <Cpu className={sizeClass} />;
    case 'dns':
      return <Server className={sizeClass} />;
    case 'lock':
      return <Lock className={sizeClass} />;
    case 'public':
      return <Globe className={sizeClass} />;
    case 'award':
      return <Award className={sizeClass} />;
    case 'layers':
      return <Layers className={sizeClass} />;
    case 'store':
      return <Store className={sizeClass} />;
    case 'creditcard':
      return <CreditCard className={sizeClass} />;
    case 'activity':
      return <Activity className={sizeClass} />;
    case 'trendingup':
      return <TrendingUp className={sizeClass} />;
    case 'play':
      return <PlayCircle className={sizeClass} />;
    case 'check':
      return <CheckCircle2 className={sizeClass} />;
    default:
      return <Sparkles className={sizeClass} />;
  }
}

/**
 * Pillar 4: 3D Sculpted Glossy Icon Cube Container
 */
export const TintedIcon: React.FC<{
  icon: string | React.ReactNode;
  accentColor?: string;
  index?: number;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ icon, accentColor, index = 0, size = 'md', className = '' }) => {
  const color = accentColor || getAccentByIndex(index);
  const dims =
    size === 'sm'
      ? 'w-10 h-10 rounded-[13px]'
      : size === 'lg'
        ? 'w-14 h-14 rounded-[18px]'
        : 'w-12 h-12 rounded-[15px]';
  const iconSize = size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-6 h-6' : 'w-5 h-5';

  return (
    <div
      className={`icon-cube-3d inline-flex items-center justify-center shrink-0 ${dims} ${className}`}
      style={{
        color: '#ffffff',
        background: `linear-gradient(145deg, ${color} 0%, ${color}cc 55%, #0f070a 165%)`,
        border: `1px solid ${color}88`,
        boxShadow: `0 12px 26px -8px ${color}66, 0 2px 0 rgba(255,255,255,0.35) inset`,
      }}
    >
      <span className="inline-flex items-center justify-center drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]">
        {typeof icon === 'string' ? renderMappedLucideIcon(icon, iconSize) : icon}
      </span>
    </div>
  );
};

/**
 * Pillar 5: 2026 God-Level Section Header with Animated Laser Wings, 3D Eyebrow Badge,
 * Continuous Moving Color Gradient Headline, Laser Comet Bar & Breathing Aura
 */
export const SectionHeader: React.FC<{
  eyebrow: string;
  titleBefore: string;
  titleGradient: string;
  titleAfter?: string;
  subtitle?: string;
  align?: 'center' | 'left';
}> = ({ eyebrow, titleBefore, titleGradient, titleAfter = '', subtitle, align = 'center' }) => {
  const isCenter = align === 'center';
  return (
    <div
      className={`god-section-header-wrap ${
        isCenter ? 'text-center max-w-4xl mx-auto space-y-5' : 'text-left max-w-3xl space-y-4'
      }`}
    >
      {isCenter && <div className="god-section-aura" aria-hidden="true" />}

      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.96 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className={isCenter ? 'horn-eyebrow-wrap' : 'inline-flex items-center gap-3 flex-wrap'}
      >
        {isCenter && <span className="horn-laser-wing wing-left hidden sm:inline-block" aria-hidden="true" />}
        <div className="horn-eyebrow-badge">
          <Sparkles className="w-4 h-4 text-[#fbbf24] shrink-0" />
          <span className="horn-eyebrow-text">{eyebrow}</span>
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
        </div>
        <span className="horn-laser-wing wing-right hidden sm:inline-block" aria-hidden="true" />
      </motion.div>

      <motion.h2
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
        className={`horn-god-headline text-white [.light-theme_&]:text-slate-900 ${isCenter ? 'mx-auto' : 'mx-0'}`}
      >
        {titleBefore} <span className="horn-moving-gradient-text">{titleGradient}</span>
        {titleAfter ? (
          <>
            {' '}
            <span className="horn-moving-gradient-alt">{titleAfter}</span>
          </>
        ) : null}
      </motion.h2>

      <div className={isCenter ? 'flex justify-center' : 'flex justify-start'}>
        <div className="god-headline-laser-bar" aria-hidden="true" />
      </div>

      {subtitle && (
        <motion.p
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.55, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
          className={`section-subtitle-md text-slate-300 [.light-theme_&]:text-slate-600 leading-relaxed font-medium ${
            isCenter ? 'max-w-3xl mx-auto' : 'max-w-2xl'
          }`}
        >
          {subtitle}
        </motion.p>
      )}
    </div>
  );
};

/* ============================================================================
   THE 8 SIGNATURE 2026 CARD ARCHETYPE COMPONENTS
   ============================================================================ */

/**
 * ARCHETYPE 1: 3D HERO & KPI STAT CARD
 */
export const HeroStatCard: React.FC<{
  icon: string;
  valueNode: React.ReactNode;
  label: string;
  sub?: string;
  index?: number;
  accentColor?: string;
  className?: string;
}> = ({ icon, valueNode, label, sub, index = 0, accentColor, className = '' }) => {
  const color = accentColor || getAccentByIndex(index);
  return (
    <Card3DSurface accentColor={color} tiltMax={5} className={`p-4 sm:p-5 rounded-2xl ${className}`}>
      <div className="flex items-center gap-3.5">
        <TintedIcon icon={icon} accentColor={color} size="md" />
        <div className="min-w-0">
          <div className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-white [.light-theme_&]:text-stone-950 leading-tight">
            {valueNode}
          </div>
          <div className="text-xs font-bold text-slate-200 [.light-theme_&]:text-stone-800 truncate mt-0.5">{label}</div>
          {sub && <div className="text-[11px] text-slate-400 [.light-theme_&]:text-stone-500 truncate">{sub}</div>}
        </div>
      </div>
    </Card3DSurface>
  );
};

/**
 * ARCHETYPE 2: 3D SERVICE / SOLUTION / FLAGSHIP CARD
 */
export const DeptSolutionCard: React.FC<{
  icon: string;
  badge?: string;
  title: string;
  desc: string;
  topics: string[];
  actionLabel: string;
  onClick: () => void;
  index?: number;
  accentColor?: string;
}> = ({ icon, badge, title, desc, topics, actionLabel, onClick, index = 0, accentColor }) => {
  const color = accentColor || getAccentByIndex(index);
  return (
    <Card3DSurface accentColor={color} onClick={onClick} tiltMax={6} className="p-6 sm:p-7 rounded-[24px]">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <TintedIcon icon={icon} accentColor={color} size="lg" />
          {badge && (
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-mono font-extrabold uppercase tracking-wider shadow-sm"
              style={{
                color,
                backgroundColor: `${color}16`,
                border: `1px solid ${color}42`,
              }}
            >
              <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ backgroundColor: color }} />
              {badge}
            </span>
          )}
        </div>

        <div>
          <h3 className="text-lg sm:text-[1.2rem] font-extrabold text-white [.light-theme_&]:text-stone-950 leading-snug tracking-tight group-hover:text-[#f97316] transition-colors">
            {title}
          </h3>
          <p className="text-xs sm:text-[13.5px] text-slate-300 [.light-theme_&]:text-stone-600 mt-2 leading-relaxed">
            {desc}
          </p>
        </div>

        {topics.length > 0 && (
          <div className="space-y-2 pt-1">
            {topics.map((topic, i) => (
              <div
                key={i}
                className="card-3d-topic-pill flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-200 [.light-theme_&]:text-stone-700"
              >
                <span
                  className="w-5 h-5 rounded-md flex items-center justify-center shrink-0 text-[11px] font-black"
                  style={{ backgroundColor: `${color}1f`, color }}
                >
                  ›
                </span>
                <span className="truncate">{topic}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="pt-6 mt-2">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClick();
          }}
          className="card-3d-action-btn w-full py-3 px-4 rounded-xl text-xs font-extrabold flex items-center justify-between gap-2 cursor-pointer transition-all"
          style={{
            border: `1px solid ${color}48`,
            color,
            background: `linear-gradient(135deg, ${color}16 0%, ${color}08 100%)`,
          }}
        >
          <span className="truncate">{actionLabel}</span>
          <ArrowRight size={15} className="shrink-0 transition-transform duration-300 group-hover:translate-x-1.5" />
        </button>
      </div>
    </Card3DSurface>
  );
};

/**
 * ARCHETYPE 3: 3D PLATFORM FEATURE / BENEFIT / PILLAR CARD
 */
export const FeatureCardPremium: React.FC<{
  icon: string;
  badge?: string;
  title: string;
  desc: string;
  bullets?: string[];
  actionLabel?: string;
  onClick?: () => void;
  index?: number;
  accentColor?: string;
  className?: string;
}> = ({ icon, badge, title, desc, bullets, actionLabel, onClick, index = 0, accentColor, className = '' }) => {
  const color = accentColor || getAccentByIndex(index);
  return (
    <Card3DSurface accentColor={color} onClick={onClick} tiltMax={6} className={`p-6 rounded-[24px] ${className}`}>
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <TintedIcon icon={icon} accentColor={color} size="md" />
          {badge && (
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-extrabold uppercase tracking-wider"
              style={{
                color,
                backgroundColor: `${color}15`,
                border: `1px solid ${color}38`,
              }}
            >
              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: color }} />
              {badge}
            </span>
          )}
        </div>

        <h3 className="text-base sm:text-[17px] font-extrabold text-white [.light-theme_&]:text-stone-950 tracking-tight leading-snug group-hover:text-[#f97316] transition-colors">
          {title}
        </h3>
        <p className="text-xs sm:text-[13.5px] text-slate-300 [.light-theme_&]:text-stone-600 leading-relaxed">{desc}</p>

        {bullets && bullets.length > 0 && (
          <div className="pt-3 border-t border-white/10 [.light-theme_&]:border-stone-200/80 space-y-1.5 text-xs text-slate-200 [.light-theme_&]:text-stone-700">
            {bullets.map((b, i) => (
              <div key={i} className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>{b}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {actionLabel && (
        <div className="pt-5">
          <span
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all group-hover:gap-2.5"
            style={{
              color,
              backgroundColor: `${color}12`,
              border: `1px solid ${color}30`,
            }}
          >
            <span>{actionLabel}</span>
            <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
          </span>
        </div>
      )}
    </Card3DSurface>
  );
};

/**
 * ARCHETYPE 4: 3D HOLOGRAPHIC COMPACT MODULE SHOWCASE CARD (10 Modules & Blueprints)
 */
export const CourseShowcaseCard: React.FC<{
  categoryChip: string;
  icon: string;
  title: string;
  desc: string;
  tags: string[];
  metricBadge?: string;
  actionLabel?: string;
  onClick?: () => void;
  index?: number;
}> = ({ categoryChip, icon, title, desc, tags, metricBadge, actionLabel = 'Explore →', onClick, index = 0 }) => {
  const color = getAccentByIndex(index);

  return (
    <Card3DSurface accentColor={color} onClick={onClick} tiltMax={7} className="rounded-[22px] p-0">
      {/* Top 3D Holographic Stage */}
      <div
        className="relative h-[164px] overflow-hidden flex flex-col items-center justify-center p-4"
        style={{
          background: `radial-gradient(circle at 72% 20%, ${color}42 0%, #160a0e 58%, #090407 100%)`,
        }}
      >
        {/* Perspective HUD Dot Grid */}
        <div
          className="absolute inset-0 opacity-35"
          style={{
            backgroundImage: `radial-gradient(${color}88 1px, transparent 1px)`,
            backgroundSize: '16px 16px',
          }}
          aria-hidden="true"
        />

        {/* Animated Orbital Ring Behind 3D Icon */}
        <div
          className="pointer-events-none absolute w-28 h-28 rounded-full border border-dashed opacity-25 group-hover:opacity-60 group-hover:scale-110 transition-all duration-500"
          style={{ borderColor: color }}
          aria-hidden="true"
        />

        {/* Category Pill */}
        <span
          className="absolute top-3 left-3 z-10 px-2.5 py-0.5 rounded-full text-[9px] font-mono font-extrabold uppercase tracking-wider text-white backdrop-blur-md"
          style={{
            backgroundColor: `${color}38`,
            border: `1px solid ${color}66`,
          }}
        >
          {categoryChip}
        </span>

        {/* Floating 3D Glossy Icon Cube */}
        <div
          className="icon-cube-3d relative z-10 w-14 h-14 rounded-2xl flex items-center justify-center mt-2 group-hover:-translate-y-1.5 group-hover:scale-110 transition-all duration-300"
          style={{
            color: '#ffffff',
            background: `linear-gradient(145deg, ${color} 0%, ${color}cc 55%, #0c0609 160%)`,
            border: `1px solid ${color}99`,
            boxShadow: `0 16px 34px -6px ${color}80, 0 2px 0 rgba(255,255,255,0.4) inset`,
          }}
        >
          {renderMappedLucideIcon(icon, 'w-7 h-7')}
        </div>

        {/* Crisp Single-Line Metric Pill */}
        {metricBadge && (
          <div className="relative z-10 mt-3 max-w-full px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-md border border-white/12 text-[9.5px] font-mono font-bold text-slate-100 truncate">
            {metricBadge}
          </div>
        )}
      </div>

      {/* Elevated 3D Card Body */}
      <div className="p-4 flex-1 flex flex-col justify-between gap-3.5">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-0.5 text-amber-400" aria-label="5 out of 5 stars">
              <Star className="w-3 h-3 fill-amber-400" />
              <Star className="w-3 h-3 fill-amber-400" />
              <Star className="w-3 h-3 fill-amber-400" />
              <Star className="w-3 h-3 fill-amber-400" />
              <Star className="w-3 h-3 fill-amber-400" />
              <span className="ml-1 text-[10px] font-mono font-bold text-slate-400 [.light-theme_&]:text-stone-500">
                5.0
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-[9.5px] font-mono font-bold text-emerald-500">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Verified OS
            </span>
          </div>

          <h3 className="font-extrabold text-[15px] text-white [.light-theme_&]:text-stone-950 group-hover:text-[#f97316] transition-colors leading-snug">
            {title}
          </h3>
          <p className="text-[11.5px] text-slate-300 [.light-theme_&]:text-stone-600 line-clamp-2 leading-relaxed">
            {desc}
          </p>
        </div>

        <div className="pt-3 border-t border-white/10 [.light-theme_&]:border-stone-200/80 flex items-center justify-between gap-2">
          <span
            className="px-2 py-1 rounded-md text-[9.5px] font-mono font-bold truncate max-w-[118px]"
            style={{
              color,
              backgroundColor: `${color}14`,
              border: `1px solid ${color}30`,
            }}
          >
            {tags[1] || tags[0] || 'Real-Time'}
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#f97316] shrink-0 group-hover:translate-x-1 transition-transform">
            {actionLabel}
          </span>
        </div>
      </div>
    </Card3DSurface>
  );
};

/**
 * ARCHETYPE 5: PRICING & TIER COMPARISON CARD (.pricing-card)
 */
export const PricingTierCard: React.FC<{
  tierBadge: string;
  name: string;
  desc: string;
  priceDisplay: string;
  periodSub: string;
  secondaryCurrencySub: string;
  included: string[];
  excluded?: string[];
  ctaLabel: string;
  popular?: boolean;
  icon?: string;
  onCtaClick: () => void;
  index?: number;
}> = ({
  tierBadge,
  name,
  desc,
  priceDisplay,
  periodSub,
  secondaryCurrencySub,
  included,
  excluded = [],
  ctaLabel,
  popular = false,
  icon = 'storefront',
  onCtaClick,
  index = 0,
}) => {
  const color = popular ? '#f97316' : getAccentByIndex(index);
  return (
    <Card3DSurface
      accentColor={color}
      featured={popular}
      tiltMax={5}
      className="p-6 sm:p-7 rounded-[26px]"
    >
      {popular && (
        <div className="absolute top-3.5 right-4 z-20 px-3 py-1 rounded-full bg-gradient-to-r from-[#dc2626] to-[#f97316] text-white text-[10px] font-mono font-extrabold uppercase tracking-wider shadow-[0_8px_20px_rgba(234,88,12,0.45)]">
          MOST POPULAR
        </div>
      )}

      <div className="space-y-4">
        {/* Top 3D Sculpted Icon Cube + Pill Badge */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <TintedIcon icon={icon} accentColor={color} size="md" />
          <span
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-mono font-extrabold uppercase tracking-wider"
            style={{
              color,
              backgroundColor: `${color}15`,
              border: `1px solid ${color}38`,
            }}
          >
            <Lock size={10} />
            <span>{tierBadge}</span>
          </span>
        </div>

        <div>
          <h3 className="text-2xl font-extrabold text-white [.light-theme_&]:text-stone-950 tracking-tight">{name}</h3>
          <p className="text-xs text-slate-300 [.light-theme_&]:text-stone-600 mt-1 leading-relaxed">{desc}</p>
        </div>

        <div className="h-[1px] w-full bg-white/10 [.light-theme_&]:bg-stone-200" />

        {/* Price Display with Gradient Text on Numbers */}
        <div>
          <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
            <span className="text-4xl font-extrabold flagship-gradient-word">{priceDisplay}</span>
            <span className="text-xs text-slate-400 [.light-theme_&]:text-stone-500">{periodSub}</span>
          </div>
          <div className="text-[11px] font-mono font-bold text-[#f97316] mt-1">{secondaryCurrencySub}</div>
        </div>

        <div className="h-[1px] w-full bg-white/10 [.light-theme_&]:bg-stone-200" />

        {/* Feature Checklist */}
        <ul className="space-y-2.5 text-xs text-slate-200 [.light-theme_&]:text-stone-700 pt-1">
          {included.map((item, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <span>{item}</span>
            </li>
          ))}
          {excluded.map((exc, i) => (
            <li key={`ex-${i}`} className="flex items-start gap-2.5 text-slate-500 line-through">
              <span>—</span>
              <span>{exc}</span>
            </li>
          ))}
        </ul>
      </div>

      <button
        type="button"
        onClick={onCtaClick}
        className={`mt-6 w-full py-3.5 px-4 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
          popular ? 'flagship-primary-btn text-white' : 'flagship-secondary-btn'
        }`}
      >
        {ctaLabel}
      </button>
    </Card3DSurface>
  );
};

/**
 * ARCHETYPE 6: 3D TEAM / PARTNER / PROFILE CARD
 */
export const ProfilePartnerCard: React.FC<{
  iconOrInitials: string;
  name: string;
  role: string;
  bio: string;
  tags: string[];
  statLeft: string;
  statRight: string;
  isInitials?: boolean;
}> = ({ iconOrInitials, name, role, bio, tags, statLeft, statRight, isInitials = false }) => {
  return (
    <Card3DSurface accentColor="#f97316" tiltMax={6} className="p-6 rounded-[24px]">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          {isInitials ? (
            <div className="icon-cube-3d w-14 h-14 rounded-2xl bg-gradient-to-br from-[#dc2626] via-[#f97316] to-[#120609] border border-[#f97316]/60 shadow-[0_12px_26px_-8px_rgba(249,115,22,0.6)] flex items-center justify-center text-white font-mono font-extrabold text-lg">
              {iconOrInitials}
            </div>
          ) : (
            <TintedIcon icon={iconOrInitials} accentColor="#f97316" size="lg" />
          )}
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/12 border border-emerald-500/35 text-[10px] font-mono font-bold text-emerald-500">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Verified Hub
          </span>
        </div>

        <div>
          <h3 className="text-lg font-extrabold text-white [.light-theme_&]:text-stone-950 group-hover:text-[#f97316] transition-colors">
            {name}
          </h3>
          <div className="text-xs font-mono font-bold text-[#f97316] mt-0.5">{role}</div>
          <p className="text-xs text-slate-300 [.light-theme_&]:text-stone-600 mt-2 leading-relaxed">{bio}</p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {tags.map((t, i) => (
            <span
              key={i}
              className="px-2.5 py-1 rounded-lg bg-white/[0.05] [.light-theme_&]:bg-stone-100 border border-white/10 [.light-theme_&]:border-stone-200 text-[10px] font-mono font-semibold text-slate-200 [.light-theme_&]:text-stone-700"
            >
              {t}
            </span>
          ))}
        </div>
      </div>

      <div className="pt-4 mt-4 border-t border-white/10 [.light-theme_&]:border-stone-200 flex items-center justify-between text-[11px] font-mono">
        <span className="text-slate-300 [.light-theme_&]:text-stone-700 font-bold">{statLeft}</span>
        <span className="text-[#f97316] font-extrabold">{statRight}</span>
      </div>
    </Card3DSurface>
  );
};

/**
 * ARCHETYPE 7A: 3D TESTIMONIAL CARD
 */
export const TestimonialCardPremium: React.FC<{
  quote: string;
  authorName: string;
  authorRole: string;
  initials: string;
  companyBadge: string;
}> = ({ quote, authorName, authorRole, initials, companyBadge }) => {
  return (
    <Card3DSurface accentColor="#f59e0b" tiltMax={5} className="p-6 sm:p-7 rounded-[24px]">
      <div className="testimonial-watermark-quote pointer-events-none" aria-hidden="true">
        “
      </div>

      <div className="space-y-4">
        <div className="flex items-center gap-1 text-amber-400">
          <Star className="w-4 h-4 fill-amber-400" />
          <Star className="w-4 h-4 fill-amber-400" />
          <Star className="w-4 h-4 fill-amber-400" />
          <Star className="w-4 h-4 fill-amber-400" />
          <Star className="w-4 h-4 fill-amber-400" />
        </div>

        <p className="text-sm sm:text-[15px] italic text-slate-200 [.light-theme_&]:text-stone-700 leading-relaxed">
          “{quote}”
        </p>
      </div>

      <div className="pt-5 mt-5 border-t border-white/10 [.light-theme_&]:border-stone-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="icon-cube-3d w-10 h-10 rounded-full bg-gradient-to-tr from-[#dc2626] to-[#f97316] text-white font-mono font-extrabold text-xs flex items-center justify-center shadow-[0_8px_20px_-4px_rgba(234,88,12,0.55)]">
            {initials}
          </div>
          <div>
            <div className="text-sm font-extrabold text-white [.light-theme_&]:text-stone-950">{authorName}</div>
            <div className="text-[11px] text-slate-400 [.light-theme_&]:text-stone-500">{authorRole}</div>
          </div>
        </div>

        <span className="px-3 py-1 rounded-full bg-[#f97316]/15 border border-[#f97316]/35 text-[11px] font-mono font-bold text-[#f97316]">
          {companyBadge}
        </span>
      </div>
    </Card3DSurface>
  );
};

/**
 * ARCHETYPE 7B: 3D LIVE ACTIVITY FEED CARD
 */
export const LiveActivityItem: React.FC<{
  icon: string;
  venue: string;
  actionHighlight: string;
  detail: string;
  timeAgo: string;
  index?: number;
}> = ({ icon, venue, actionHighlight, detail, timeAgo, index = 0 }) => {
  const color = getAccentByIndex(index);
  return (
    <Card3DSurface accentColor={color} tiltMax={4} className="p-3.5 sm:p-4 rounded-2xl">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <TintedIcon icon={icon} accentColor={color} size="sm" />
          <div className="text-xs sm:text-[13px] min-w-0 leading-snug">
            <span className="font-extrabold text-white [.light-theme_&]:text-stone-950">{venue}</span>{' '}
            <span className="font-bold text-[#f97316]">{actionHighlight}</span>{' '}
            <span className="text-slate-300 [.light-theme_&]:text-stone-600">{detail}</span>
          </div>
        </div>
        <span className="text-[10.5px] font-mono font-semibold text-emerald-500 shrink-0">{timeAgo}</span>
      </div>
    </Card3DSurface>
  );
};

/**
 * ARCHETYPE 8: 3D WIDE STATS GLASS BANNER
 */
export const StatsGlassBanner: React.FC<{
  items: {
    icon: string;
    valueNode: React.ReactNode;
    label: string;
    sub?: string;
  }[];
}> = ({ items }) => {
  return (
    <Card3DSurface accentColor="#f97316" tiltMax={2.5} className="p-6 sm:p-8 rounded-[26px]">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
        {items.map((item, idx) => (
          <div
            key={idx}
            className={`flex flex-col items-center text-center space-y-2.5 ${
              idx < items.length - 1
                ? 'lg:border-r lg:border-white/10 [.light-theme_&]:lg:border-stone-200 lg:pr-6'
                : ''
            }`}
          >
            <TintedIcon icon={item.icon} index={idx} size="md" />
            <div className="text-3xl sm:text-4xl font-extrabold font-mono tabular-nums flagship-gradient-word">
              {item.valueNode}
            </div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-white [.light-theme_&]:text-stone-950">
              {item.label}
            </div>
            {item.sub && <div className="text-[11px] text-slate-400 [.light-theme_&]:text-stone-500">{item.sub}</div>}
          </div>
        ))}
      </div>
    </Card3DSurface>
  );
};

/* ============================================================================
   2026 PREMIUM GLASS ACCORDION FAQ SECTION (SOMBILL POS EDITION)
   ============================================================================ */

export type FaqCategory =
  | 'All Questions'
  | 'POS & Restaurant'
  | 'Hotel & Rooms'
  | 'Payments (Zaad/EVC)'
  | 'Offline & Hardware'
  | 'Pricing & Setup';

export const FAQ_CATEGORIES: FaqCategory[] = [
  'All Questions',
  'POS & Restaurant',
  'Hotel & Rooms',
  'Payments (Zaad/EVC)',
  'Offline & Hardware',
  'Pricing & Setup',
];

export interface SomBillFaqItem {
  q: string;
  a: string;
  category: Exclude<FaqCategory, 'All Questions'>;
}

export const SOMBILL_MASTER_FAQS: SomBillFaqItem[] = [
  {
    q: 'Does SomBill POS work offline when the internet goes down?',
    a: 'Yes! SomBill features a hybrid Local-First Offline Engine. Your cashiers and waiters can continue taking orders, printing kitchen tickets (KOT), and generating bills without interruption. Everything automatically syncs to the cloud the moment your internet reconnects.',
    category: 'Offline & Hardware',
  },
  {
    q: 'Which local mobile money and payment methods are supported?',
    a: 'SomBill natively supports EVC Plus, Zaad Service, eDahab, Sahal, Premier Wallet, Cash (USD & Somali Shilling dual-currency), and Visa/Mastercard — complete with instant split-bill and shift reconciliation.',
    category: 'Payments (Zaad/EVC)',
  },
  {
    q: 'Can I manage both my Hotel Rooms and Restaurant from one SomBill account?',
    a: 'Absolutely. SomBill connects your Front Desk PMS and Restaurant POS seamlessly. Guests can order food or drinks and charge the bill directly to their Room Folio for one unified checkout invoice.',
    category: 'Hotel & Rooms',
  },
  {
    q: 'What hardware do I need to run SomBill POS?',
    a: 'SomBill runs on any touchscreen POS terminal, Windows/Mac PC, iPad, Android tablet, or smartphone. It connects plug-and-play with standard 80mm/58mm thermal receipt printers, kitchen printers, barcode scanners, and cash drawers.',
    category: 'Offline & Hardware',
  },
  {
    q: 'How long does setup and staff training take?',
    a: 'Most restaurants, cafes, and hotels go live within 24 hours. Our onboarding team imports your menu, configures your tables/rooms, and trains your cashiers and waiters in under 45 minutes.',
    category: 'Pricing & Setup',
  },
  {
    q: 'How do the NFC & QR Smart Table stands accelerate floor service?',
    a: 'Each handcrafted SomBill table stand encodes a unique NTAG215 NFC chip and high-contrast QR code. Guests tap their smartphone or scan with their camera to open your bilingual menu in 0.6 seconds with zero app install, customize dishes, and fire orders straight to your Kitchen Display System (KDS).',
    category: 'POS & Restaurant',
  },
  {
    q: 'How does SomBill handle dual-currency USD and Somaliland Shilling (SLSH) accounting?',
    a: 'Managers set the daily branch exchange rate in one click. Every POS screen, customer display, and thermal receipt shows both USD and SLSH simultaneously, calculates mixed-currency change automatically, and produces Somaliland Ministry of Finance 4.8% VAT Z-Reports.',
    category: 'Payments (Zaad/EVC)',
  },
  {
    q: 'Can our kitchen stations separate Grill, Mandi Oven, Bakery, and Barista tickets?',
    a: 'Yes. SomBill routes each item on a waiter order to its dedicated Kitchen Display Screen (KDS) or thermal printer over your local 14ms LAN mesh, complete with prep-time SLA color coding and instant waiter bump notifications.',
    category: 'POS & Restaurant',
  },
  {
    q: 'Does the Hotel PMS support group bookings, housekeeping status, and corporate folios?',
    a: 'Yes. Your reception desk gets a live visual room rack showing Checked-In, Dirty, Inspected, and Reserved rooms, along with bedside NFC room-service ordering and monthly corporate house accounts.',
    category: 'Hotel & Rooms',
  },
  {
    q: 'Is there a free trial before we commit to a monthly or annual plan?',
    a: 'Yes! Every restaurant, cafe, and hotel receives a full-featured 14-day pilot trial including menu digitization, local payment gateway binding, and on-site staff walkthrough in Hargeisa, Berbera, Burao, Borama, or Mogadishu.',
    category: 'Pricing & Setup',
  },
];

export const PremiumFaqSection: React.FC<{
  initialCategory?: FaqCategory;
  onContactClick?: () => void;
  onAskAiClick?: () => void;
}> = ({ initialCategory = 'All Questions', onContactClick, onAskAiClick }) => {
  const [selectedCategory, setSelectedCategory] = useState<FaqCategory>(initialCategory);
  const [searchQuery, setSearchQuery] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const filteredFaqs = SOMBILL_MASTER_FAQS.filter((item) => {
    const matchesCategory = selectedCategory === 'All Questions' || item.category === selectedCategory;
    const qTrim = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !qTrim ||
      item.q.toLowerCase().includes(qTrim) ||
      item.a.toLowerCase().includes(qTrim) ||
      item.category.toLowerCase().includes(qTrim);
    return matchesCategory && matchesSearch;
  });

  const handleAskAi = () => {
    if (typeof onAskAiClick === 'function') {
      onAskAiClick();
      return;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sombill-ai-open'));
    }
  };

  const handleContactSupport = () => {
    if (typeof onContactClick === 'function') {
      onContactClick();
      return;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sombill-ai-navigate', { detail: { path: '/contact' } }));
    }
  };

  return (
    <section className="px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto">
      {/* 1. God-Level Section Header & Eyebrow */}
      <div className="god-section-header-wrap text-center max-w-4xl mx-auto space-y-5 mb-10">
        <div className="god-section-aura" aria-hidden="true" />

        <motion.div
          initial={{ opacity: 0, y: 12, scale: 0.96 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="horn-eyebrow-wrap"
        >
          <span className="horn-laser-wing wing-left hidden sm:inline-block" aria-hidden="true" />
          <div className="horn-eyebrow-badge">
            <Sparkles className="w-4 h-4 text-[#fbbf24] shrink-0" />
            <span className="horn-eyebrow-text">SUPPORT &amp; CLARITY</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          </div>
          <span className="horn-laser-wing wing-right hidden sm:inline-block" aria-hidden="true" />
        </motion.div>

        <motion.h2
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
          className="horn-god-headline text-white [.light-theme_&]:text-slate-900 mx-auto"
        >
          Frequently Asked <span className="horn-moving-gradient-text">Questions</span>
        </motion.h2>

        <div className="flex justify-center">
          <div className="god-headline-laser-bar" aria-hidden="true" />
        </div>

        <motion.p
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.55, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
          className="section-subtitle-md text-slate-300 [.light-theme_&]:text-slate-600 leading-relaxed font-medium max-w-3xl mx-auto"
        >
          Everything you need to know about SomBill POS, Hotel PMS, Mobile Money integration, and 24/7 support.
        </motion.p>
      </div>

      {/* 2. Interactive Category Filter Pills & Instant Frosted Search Bar */}
      <div className="faq-controls-wrap">
        <div className="faq-filter-pills" role="tablist" aria-label="FAQ Categories">
          {FAQ_CATEGORIES.map((cat) => {
            const isActive = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setSelectedCategory(cat);
                  setOpenFaq(0);
                }}
                className={`faq-filter-pill ${isActive ? 'active' : ''}`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="faq-search-bar">
          <Search size={17} className="faq-search-icon" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setOpenFaq(0);
            }}
            placeholder="Search questions (e.g., offline mode, Zaad, EVC Plus, hotel folio, printers)..."
            className="faq-search-input"
            aria-label="Search frequently asked questions"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-xs font-mono font-bold text-[#fb923c] hover:underline cursor-pointer shrink-0"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* 3. Glassmorphic Accordion Cards */}
      <div className="faq-list">
        {filteredFaqs.length === 0 ? (
          <div className="faq-item-premium p-8 text-center space-y-3">
            <div className="text-base font-bold text-white [.light-theme_&]:text-slate-900">
              No matching questions found for “{searchQuery}”
            </div>
            <p className="text-xs text-slate-400">
              Try clearing your search filter or ask SomBill AI directly for an instant answer.
            </p>
            <div className="pt-1 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('All Questions');
                }}
                className="faq-filter-pill"
              >
                Reset Filters
              </button>
              <button type="button" onClick={handleAskAi} className="faq-callout-btn-primary">
                Ask SomBill AI →
              </button>
            </div>
          </div>
        ) : (
          filteredFaqs.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={faq.q} className={`faq-item-premium ${isOpen ? 'open' : ''}`}>
                <button
                  type="button"
                  data-no-gradient
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="faq-question-btn"
                  aria-expanded={isOpen}
                >
                  <div className="faq-question-left">
                    <span className="faq-num-badge">{String(idx + 1).padStart(2, '0')}</span>
                    <span className="faq-question-text">{faq.q}</span>
                  </div>
                  <div className="faq-chevron-box">
                    <ChevronDown size={17} className="faq-chevron" />
                  </div>
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.28, ease: [0.4, 0, 0.2, 1] }}
                      style={{ overflow: 'hidden' }}
                    >
                      <div className="faq-answer-wrap">
                        <p className="faq-answer-text">{faq.a}</p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })
        )}
      </div>

      {/* 5. Bottom "Still have questions?" Support Callout Card */}
      <div className="faq-support-callout">
        <div className="flex items-center gap-4">
          <div className="faq-avatar-stack">
            <span className="faq-avatar-circle" style={{ background: 'linear-gradient(135deg, #dc2626, #f97316)' }}>
              SB
            </span>
            <span className="faq-avatar-circle" style={{ background: 'linear-gradient(135deg, #f97316, #fbbf24)' }}>
              AI
            </span>
            <span className="faq-avatar-circle" style={{ background: 'linear-gradient(135deg, #b91c1c, #dc2626)' }}>
              24
            </span>
            <span className="faq-online-dot" aria-hidden="true" />
          </div>

          <div>
            <div className="text-base font-extrabold text-white [.light-theme_&]:text-slate-900">
              Still have questions?
            </div>
            <div className="text-xs sm:text-sm text-slate-400 [.light-theme_&]:text-slate-600">
              Our 24/7 Hospitality Support team responds in under 2 hours.
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={handleAskAi} className="faq-callout-btn-ghost">
            <MessageSquare size={15} className="text-[#fb923c]" />
            <span>Ask SomBill AI</span>
          </button>

          <button type="button" onClick={handleContactSupport} className="faq-callout-btn-primary">
            <span>Contact Support →</span>
          </button>
        </div>
      </div>
    </section>
  );
};
