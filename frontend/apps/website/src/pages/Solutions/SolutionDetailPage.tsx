import React from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { Language } from '../../utils/currency';
import { PRODUCT_PAGES, SOLUTION_PAGES, SolutionSlug, WebsitePageRoute } from '../../services/websiteData';
import { LivePosKdsDualSimulator } from '../../sections/WebsiteInteractiveSimulators';
import { PageFlagshipHero } from '../../sections/PageFlagshipHero';
import { DeptSolutionCard, FeatureCardPremium, SectionHeader, TintedIcon } from '../../components/ui/PremiumPrimitives';

interface SharedPageProps {
  lang: Language;
  exchangeRate: number;
  onNavigate: (route: WebsitePageRoute) => void;
  onOpenDemoModal: () => void;
  onLaunchLiveApp: (mode: 'cashier' | 'waiter' | 'manager' | 'admin') => void;
  onToast: (msg: string) => void;
}

/**
 * C. INDIVIDUAL SOLUTIONS LANDING PAGE (ALL 7 SOLUTIONS — 8 CARD ARCHETYPES)
 */
export const WebsiteSolutionDetailPage: React.FC<SharedPageProps & { slug: SolutionSlug }> = ({
  slug,
  lang,
  exchangeRate,
  onNavigate,
  onOpenDemoModal,
  onLaunchLiveApp,
  onToast,
}) => {
  const solution = SOLUTION_PAGES[slug] || SOLUTION_PAGES.restaurants;

  return (
    <div className="space-y-20 pb-16">
      {/* Solution Flagship Hero */}
      <PageFlagshipHero
        eyebrow={solution.badge}
        title={lang === 'so' ? solution.titleSo : solution.title}
        subtitle={solution.subtitle}
        actions={
          <>
            <button
              type="button"
              onClick={onOpenDemoModal}
              className="flagship-primary-btn px-6 py-3.5 rounded-2xl text-white font-bold text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <span>Schedule a Tailored {solution.badge.split(' ')[0]} Demo</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onLaunchLiveApp('cashier')}
              className="flagship-secondary-btn px-5 py-3.5 rounded-2xl font-bold text-xs sm:text-sm cursor-pointer"
            >
              Open Live POS Workspace →
            </button>
          </>
        }
        rightSlot={
          <div className="spatial-terminal p-6 sm:p-7 text-center space-y-3.5 relative overflow-hidden">
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent"
              aria-hidden="true"
            />
            <div className="flex justify-center">
              <TintedIcon icon={solution.iconName} index={1} size="lg" />
            </div>
            <div className="text-4xl sm:text-5xl font-extrabold font-mono flagship-gradient-word">
              {solution.heroStat}
            </div>
            <div className="text-xs sm:text-sm text-slate-300 font-medium">{solution.heroStatLabel}</div>
            <div className="pt-3.5 border-t border-white/10 text-[11px] font-mono font-bold text-emerald-400">
              Recommended Tier: {solution.recommendedPlan}
            </div>
          </div>
        }
      />

      {/* Operational Challenges Solved — Archetype 3 (.feature-card-premium) */}
      <section className="px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-8">
        <SectionHeader
          eyebrow="Operational Bottlenecks Eliminated"
          titleBefore="How SomBill Solves Your Daily"
          titleGradient="Floor & Kitchen Challenges"
        />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {solution.challenges.map((ch, idx) => (
            <FeatureCardPremium
              key={idx}
              icon="bolt"
              badge={`0${idx + 1}. Solved`}
              title={ch.problem}
              desc={ch.solution}
              bullets={['Verified SomBill Architecture']}
              index={idx}
            />
          ))}
        </div>
      </section>

      {/* Tailored Workflow & Modules — Archetype 2 (.dept-card-premium) */}
      <section className="px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-10">
        <div className="premium-waali-card rounded-3xl p-6 sm:p-10 space-y-8">
          <h2 className="text-2xl font-extrabold text-white [.light-theme_&]:text-slate-900">
            {solution.workflowTitle}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {solution.workflowStages.map((ws, i) => (
              <FeatureCardPremium
                key={i}
                icon={solution.iconName}
                badge={`Stage 0${i + 1}`}
                title={ws.title}
                desc={ws.detail}
                index={i}
              />
            ))}
          </div>

          <div className="pt-4 border-t border-white/10">
            <h3 className="text-xs font-mono font-bold text-[#f97316] uppercase mb-4">
              Core Modules Included for This Venue Type
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {solution.tailoredModules.map((tm, idx) => (
                <DeptSolutionCard
                  key={tm.slug}
                  icon={PRODUCT_PAGES[tm.slug]?.iconName || 'point_of_sale'}
                  badge="Included Module"
                  title={tm.title}
                  desc={tm.desc}
                  topics={['Offline LAN Ready', 'Dual-Currency USD/SLSH']}
                  actionLabel="Explore Module"
                  onClick={() => onNavigate({ type: 'product', slug: tm.slug })}
                  index={idx}
                />
              ))}
            </div>
          </div>
        </div>

        <LivePosKdsDualSimulator
          lang={lang}
          exchangeRate={exchangeRate}
          onToast={onToast}
          onLaunchLiveApp={onLaunchLiveApp}
        />
      </section>
    </div>
  );
};
