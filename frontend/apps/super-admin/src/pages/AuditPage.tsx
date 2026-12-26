import { useMemo, useState } from 'react';
import { Card, PageHeader } from '@sombill/shared-ui/ui/Feedback';
import { useDashboardLang } from '@sombill/shared-hooks/useDashboardLang';
import { ExportMenu } from '@sombill/shared-ui/ui/ExportMenu';
import { AuditTable } from '../components/AuditTable';
import { useHq } from '../features/HqContext';
import { useAudit } from '../hooks/hq';
import type { Risk } from '../features/types';

export default function AuditPage() {
  const { branches } = useHq();
  const { t } = useDashboardLang();
  const [days, setDays] = useState(7);
  const [risk, setRisk] = useState<'all' | Risk>('all');
  const [state, setState] = useState<'open' | 'all' | 'cleared'>('open');
  const audit = useAudit(days);
  const items = useMemo(
    () =>
      audit.items
        .filter((i) => risk === 'all' || i.risk === risk)
        .filter((i) =>
          state === 'all'
            ? true
            : state === 'cleared'
              ? i.review?.status === 'cleared'
              : i.review?.status !== 'cleared',
        ),
    [audit.items, risk, state],
  );
  const name = (id: string) => branches.find((b) => b.id === id)?.name ?? '';

  return (
    <div>
      <PageHeader
        eyebrow="Security & Infra · Governance"
        title="Audit & Anti-Fraud"
        description="Cancellations, refunds, large discounts, deletions and cash-drawer differences from every branch, with your review of each."
        actions={
          <>
            <select
              className="input h-10"
              aria-label="Period"
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
            >
              <option value={1}>{t('Last 24 hours')}</option>
              <option value={7}>{t('Last 7 days')}</option>
              <option value={30}>{t('Last 30 days')}</option>
              <option value={90}>{t('Last 90 days')}</option>
            </select>
            <select
              className="input h-10"
              aria-label="Risk"
              value={risk}
              onChange={(e) => setRisk(e.target.value as 'all' | Risk)}
            >
              <option value="all">{t('All risks')}</option>
              <option value="high">{t('High')}</option>
              <option value="medium">{t('Medium')}</option>
              <option value="low">{t('Low')}</option>
            </select>
            <select
              className="input h-10"
              aria-label="Review state"
              value={state}
              onChange={(e) => setState(e.target.value as 'open' | 'all' | 'cleared')}
            >
              <option value="open">{t('Not cleared')}</option>
              <option value="cleared">{t('Cleared')}</option>
              <option value="all">{t('Everything')}</option>
            </select>
            <ExportMenu
              filename={`audit-${days}d`}
              title="Audit & Anti-Fraud Report"
              subtitle={`Last ${days} days · Risk: ${risk} · Status: ${state}`}
              headers={['Time', 'Branch', 'Employee', 'Event', 'Detail', 'Risk', 'Review', 'Note']}
              rows={() =>
                items.map((i) => [
                  i.at,
                  name(i.restaurantId),
                  i.actorName,
                  i.title,
                  i.detail,
                  i.risk,
                  i.review?.status ?? 'open',
                  i.review?.note,
                ])
              }
            />
          </>
        }
      />
      <Card bodyClassName="p-0" className="mb-4">
        <AuditTable
          items={items}
          loading={audit.loading}
          error={audit.error}
          onRetry={audit.reload}
          onReview={audit.review}
        />
      </Card>
      <Card title="How events are flagged">
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
          <li>
            <b>High:</b> a record was deleted; a cash drawer closed with a difference of 5% or more of expected cash; a
            refund of 100 or more; a discount of 30% or more.
          </li>
          <li>
            <b>Medium:</b> an order was cancelled; a refund; a drawer difference under 5%; a discount of 15% to 30%.
          </li>
          <li>
            <b>Low:</b> a rejected mobile payment, a reprinted receipt, a menu price change.
          </li>
          <li>
            Approving or investigating an event saves your decision and note. It never changes the original record.
          </li>
        </ul>
      </Card>
    </div>
  );
}
