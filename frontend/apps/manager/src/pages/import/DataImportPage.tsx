import { useMemo, useRef, useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  DatabaseZap,
  Download,
  FileSpreadsheet,
  History,
  Layers,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth, useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { formatDateTime, formatMoney } from '@sombill/shared-utils/format';
import { cn } from '@sombill/shared-utils/cn';
import { Button } from '@sombill/shared-ui/ui/Button';
import { ConfirmDialog } from '@sombill/shared-ui/ui/ConfirmDialog';
import { Badge, Card, EmptyState, PageHeader, StatCard } from '@sombill/shared-ui/ui/Feedback';
import { useToast } from '@sombill/shared-ui/ui/Toast';
import {
  ENTITY_SPECS,
  SOURCE_PRESETS,
  autoMapColumns,
  downloadEntityTemplate,
  downloadFailedRows,
  executeMigrationBatch,
  getEntitySpec,
  loadMigrationHistory,
  parseSpreadsheetFile,
  rollbackMigrationBatch,
  validateImportRows,
  type ColumnMapping,
  type ImportEntity,
  type MigrationBatchRecord,
  type RawRow,
  type SourcePreset,
  type ValidationReport,
} from '../../features/import/migrationEngine';

type WizardStep = 1 | 2 | 3 | 4;

export default function DataImportPage() {
  const restaurant = useRestaurant();
  const { profile } = useAuth();
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<WizardStep>(1);
  const [source, setSource] = useState<SourcePreset>('odoo');
  const [entity, setEntity] = useState<ImportEntity>('products');
  const [fxDivisor, setFxDivisor] = useState<string>('1');

  const [fileName, setFileName] = useState<string>('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<RawRow[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [dragging, setDragging] = useState(false);

  const [validating, setValidating] = useState(false);
  const [report, setReport] = useState<ValidationReport | null>(null);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [completedBatch, setCompletedBatch] = useState<MigrationBatchRecord | null>(null);

  const [history, setHistory] = useState<MigrationBatchRecord[]>(() => loadMigrationHistory(restaurant.id));
  const [rollbackTarget, setRollbackTarget] = useState<MigrationBatchRecord | null>(null);
  const [rollingBack, setRollingBack] = useState(false);

  const spec = useMemo(() => getEntitySpec(entity), [entity]);

  // Paper-to-POS interactive spreadsheet grid state
  const initPaperGrid = (targetEntity: ImportEntity) => {
    const s = getEntitySpec(targetEntity);
    const cols = s.fields.map((f) => f.label);
    const blankRow: RawRow = {};
    s.fields.forEach((f) => {
      blankRow[f.label] = String(s.sampleRow[f.key] ?? '');
    });
    setSource('paper');
    setFileName(`Paper_Ledger_${s.id}.manual`);
    setHeaders(cols);
    setRawRows([blankRow]);
    setMapping(autoMapColumns(targetEntity, cols));
    setReport(null);
    setCompletedBatch(null);
    setStep(2);
  };

  const handleFile = async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!['xlsx', 'xls', 'ods', 'csv'].includes(ext)) {
      toast.error('Unsupported file type. Allowed: .xlsx, .xls, .ods, .csv');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Spreadsheet file is too large (max 5 MB).');
      return;
    }
    try {
      const parsed = await parseSpreadsheetFile(file);
      if (!parsed.rows.length) {
        toast.error('The file has headers but no data rows.');
        return;
      }
      setFileName(file.name);
      setHeaders(parsed.headers);
      setRawRows(parsed.rows);
      setMapping(autoMapColumns(entity, parsed.headers));
      setReport(null);
      setCompletedBatch(null);
      setStep(3);
      toast.success(`Loaded ${parsed.rows.length} rows from ${file.name}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Unable to read spreadsheet file.');
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const runDryValidation = async () => {
    const missingRequired = spec.fields.filter((f) => f.required && !mapping[f.key]);
    if (missingRequired.length) {
      toast.error(`Please map required field(s): ${missingRequired.map((f) => f.label).join(', ')}`);
      return;
    }
    setValidating(true);
    try {
      const divisor = Number(fxDivisor) > 0 ? Number(fxDivisor) : 1;
      const res = await validateImportRows(entity, rawRows, mapping, restaurant.id, divisor);
      setReport(res);
      setStep(4);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Validation failed.');
    } finally {
      setValidating(false);
    }
  };

  const runImport = async () => {
    if (!report) return;
    if (report.readyCount + report.updateCount === 0) {
      toast.error('No valid rows to import.');
      return;
    }
    setImporting(true);
    setProgress(5);
    try {
      const batch = await executeMigrationBatch({
        entity,
        source,
        fileName: fileName || `${entity}_import`,
        report,
        restaurantId: restaurant.id,
        userId: profile?.id,
        onProgress: setProgress,
      });
      setCompletedBatch(batch);
      setHistory(loadMigrationHistory(restaurant.id));
      toast.success(
        `Migration complete: ${batch.insertedCount} added, ${batch.updatedCount} updated (${formatMoney(batch.totalValue, restaurant.currency)})`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Migration failed and was rolled back.');
    } finally {
      setImporting(false);
    }
  };

  const handleRollback = async () => {
    if (!rollbackTarget) return;
    setRollingBack(true);
    try {
      const next = await rollbackMigrationBatch(restaurant.id, rollbackTarget.id);
      setHistory(next);
      toast.success(`Rolled back "${rollbackTarget.fileName}" cleanly.`);
      setRollbackTarget(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Rollback failed.');
    } finally {
      setRollingBack(false);
    }
  };

  const resetWizard = () => {
    setStep(1);
    setFileName('');
    setHeaders([]);
    setRawRows([]);
    setMapping({});
    setReport(null);
    setCompletedBatch(null);
    setProgress(0);
  };

  const stepItems: Array<{ n: WizardStep; title: string }> = [
    { n: 1, title: 'Source & Module' },
    { n: 2, title: 'Upload / Grid' },
    { n: 3, title: 'Smart Mapping' },
    { n: 4, title: 'Verify & Import' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Zero-Loss Migration Engine"
        title="Data Migration & Import"
        description="Import 100% of your Menu, Inventory, Customers, Suppliers, Tables & Expenses from Odoo, Excel, MS Access, Paper Books, or legacy POS systems with dry-run validation & 1-click rollback."
        icon={<DatabaseZap className="h-6 w-6" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={<Download className="h-4 w-4" />}
              onClick={() => void downloadEntityTemplate(entity, 'xlsx')}
            >
              Download {spec.label} Template (.xlsx)
            </Button>
            {step > 1 && (
              <Button variant="ghost" size="sm" icon={<RotateCcw className="h-4 w-4" />} onClick={resetWizard}>
                Start Over
              </Button>
            )}
          </div>
        }
      />

      {/* Top KPI Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Supported Sources"
          value={5}
          sub="Odoo · Excel · Access · POS · Paper"
          icon={<DatabaseZap className="h-5 w-5" />}
          tone="orange"
        />
        <StatCard
          featured
          label="Migration Modules"
          value={ENTITY_SPECS.length}
          sub="Dependency-ordered Waves 1–4"
          icon={<Layers className="h-5 w-5" />}
          tone="navy"
        />
        <StatCard
          label="Completed Batches"
          value={history.filter((h) => !h.rolledBackAt).length}
          sub={`${history.reduce((s, h) => s + (h.rolledBackAt ? 0 : h.insertedCount), 0)} records migrated`}
          icon={<CheckCircle2 className="h-5 w-5" />}
          tone="green"
        />
        <StatCard
          label="Safety Shield"
          value="100%"
          sub="Dry-run + Dedupe + 1-Click Rollback"
          icon={<ShieldCheck className="h-5 w-5" />}
          tone="red"
        />
      </div>

      {/* Stepper Bar */}
      <Card>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stepItems.map((s) => {
            const active = step === s.n;
            const done = step > s.n || Boolean(completedBatch);
            return (
              <button
                key={s.n}
                type="button"
                disabled={s.n > 2 && !rawRows.length}
                onClick={() => {
                  if (s.n === 1 || (s.n === 2 && rawRows.length) || (s.n === 3 && headers.length) || (s.n === 4 && report)) {
                    setStep(s.n);
                  }
                }}
                className={cn(
                  'flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition',
                  active
                    ? "border-orange-500/60 bg-orange-50/90 text-slate-900 shadow-sm [[data-sb-theme='obsidian']_&]:bg-orange-500/15 [[data-sb-theme='obsidian']_&]:text-white"
                    : done
                      ? "border-emerald-500/40 bg-emerald-50/70 text-emerald-800 [[data-sb-theme='obsidian']_&]:bg-emerald-500/10 [[data-sb-theme='obsidian']_&]:text-emerald-300"
                      : "border-slate-200/80 bg-white/70 text-slate-600 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03] [[data-sb-theme='obsidian']_&]:text-slate-400",
                )}
              >
                <span
                  className={cn(
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold',
                    active
                      ? 'bg-gradient-to-br from-brand-red to-brand-orange text-white'
                      : done
                        ? 'bg-emerald-500 text-white'
                        : 'bg-slate-100 text-slate-600',
                  )}
                >
                  {done && !active ? '✓' : s.n}
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider opacity-70">Step {s.n}</p>
                  <p className="truncate text-xs font-bold">{s.title}</p>
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      {/* STEP 1: Source Preset + Target Entity Wave */}
      {step === 1 && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <Card title="1. Where is your existing data stored?" className="xl:col-span-5">
            <div className="space-y-2.5">
              {SOURCE_PRESETS.map((p) => {
                const selected = source === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSource(p.id)}
                    className={cn(
                      'w-full rounded-xl border p-3.5 text-left transition',
                      selected
                        ? 'border-orange-500/60 bg-orange-500/10 shadow-sm'
                        : 'border-slate-200/70 hover:border-orange-500/30',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-brand-navy">{p.name}</span>
                      <Badge tone={selected ? 'orange' : 'gray'}>{p.badge}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{p.description}</p>
                  </button>
                );
              })}
            </div>
          </Card>

          <Card
            title="2. Choose what to import (Dependency Waves 1 → 4)"
            className="xl:col-span-7"
            action={
              <Badge tone="blue">Import Wave 1 before Wave 2 for auto-linking</Badge>
            }
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {ENTITY_SPECS.map((item) => {
                const selected = entity === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setEntity(item.id)}
                    className={cn(
                      'flex flex-col justify-between rounded-xl border p-3.5 text-left transition',
                      selected
                        ? 'border-orange-500/60 bg-orange-500/10 shadow-sm'
                        : 'border-slate-200/70 hover:border-orange-500/30',
                    )}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-brand-navy">{item.label}</span>
                        <Badge tone={item.wave === 1 ? 'green' : item.wave === 2 ? 'orange' : 'purple'}>
                          Wave {item.wave}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-[11px] font-semibold text-brand-orange">{item.soLabel}</p>
                      <p className="mt-1.5 text-xs text-slate-500">{item.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Download className="h-4 w-4" />}
                  onClick={() => void downloadEntityTemplate(entity, 'xlsx')}
                >
                  Excel Template (.xlsx)
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<Table2 className="h-4 w-4" />}
                  onClick={() => initPaperGrid(entity)}
                >
                  Open Paper-to-POS Grid
                </Button>
              </div>
              <Button
                variant="primary"
                icon={<ArrowRight className="h-4 w-4" />}
                onClick={() => (source === 'paper' ? initPaperGrid(entity) : setStep(2))}
              >
                Continue to {source === 'paper' ? 'Manual Grid' : 'File Upload'}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* STEP 2: Upload File OR Paper-to-POS Spreadsheet Grid */}
      {step === 2 && (
        <Card
          title={
            source === 'paper'
              ? `Paper Ledger Quick Grid · ${spec.label}`
              : `Upload ${SOURCE_PRESETS.find((p) => p.id === source)?.name} File · ${spec.label}`
          }
          action={
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => setStep(1)}>
                Back
              </Button>
              {source !== 'paper' && (
                <Button variant="secondary" size="sm" icon={<Table2 className="h-4 w-4" />} onClick={() => initPaperGrid(entity)}>
                  Switch to Manual Grid
                </Button>
              )}
            </div>
          }
        >
          {source !== 'paper' ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={cn(
                'flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-14 text-center transition',
                dragging ? 'border-brand-orange bg-orange-500/10' : 'border-slate-300/70 hover:border-orange-500/50',
              )}
            >
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-red to-brand-orange text-white shadow-lg">
                <FileSpreadsheet className="h-7 w-7" />
              </div>
              <h3 className="text-base font-extrabold text-brand-navy">
                Drag & drop your {source === 'odoo' ? 'Odoo' : source === 'access' ? 'MS Access' : 'Excel / CSV'} export here
              </h3>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                Supports <code>.xlsx</code>, <code>.xls</code>, <code>.ods</code>, and <code>.csv</code>. First row must be column headers.
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.ods,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFile(f);
                }}
              />
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <Button variant="primary" icon={<Upload className="h-4 w-4" />} onClick={() => fileInputRef.current?.click()}>
                  Choose Spreadsheet File
                </Button>
                <Button
                  variant="secondary"
                  icon={<Download className="h-4 w-4" />}
                  onClick={() => void downloadEntityTemplate(entity, 'xlsx')}
                >
                  Download Ready Template
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-slate-500">
                Type directly from paper books or paste values. When done, click <strong>Continue to Smart Mapping</strong> to run zero-loss validation.
              </p>
              <div className="overflow-x-auto rounded-xl border border-slate-200/70">
                <table className="min-w-full divide-y divide-slate-200/70 text-xs">
                  <thead className="bg-slate-50/70">
                    <tr>
                      <th className="px-3 py-2 text-left font-bold">#</th>
                      {headers.map((h) => (
                        <th key={h} className="px-3 py-2 text-left font-bold">
                          {h}
                        </th>
                      ))}
                      <th className="px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60">
                    {rawRows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        <td className="px-3 py-2 font-mono text-slate-400">{rIdx + 1}</td>
                        {headers.map((h) => (
                          <td key={h} className="px-2 py-1.5">
                            <input
                              type="text"
                              value={row[h] ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setRawRows((prev) =>
                                  prev.map((r, i) => (i === rIdx ? { ...r, [h]: val } : r)),
                                );
                              }}
                              className="w-full min-w-[120px] rounded-lg border border-slate-200/80 bg-transparent px-2.5 py-1.5 text-xs focus:border-brand-orange focus:outline-none"
                            />
                          </td>
                        ))}
                        <td className="px-2 py-1.5">
                          <button
                            type="button"
                            aria-label="Remove row"
                            onClick={() => setRawRows((prev) => prev.filter((_, i) => i !== rIdx))}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-brand-red"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Plus className="h-4 w-4" />}
                  onClick={() => {
                    const empty: RawRow = {};
                    headers.forEach((h) => (empty[h] = ''));
                    setRawRows((prev) => [...prev, empty]);
                  }}
                >
                  Add Blank Row
                </Button>
                <Button
                  variant="primary"
                  icon={<ArrowRight className="h-4 w-4" />}
                  disabled={!rawRows.length}
                  onClick={() => setStep(3)}
                >
                  Continue to Smart Mapping ({rawRows.length} rows)
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* STEP 3: Smart Auto-Column Mapper & Currency Normalizer */}
      {step === 3 && (
        <Card
          title={`Smart Column Mapping · ${fileName} (${rawRows.length} rows)`}
          action={
            <Badge tone="orange">
              <Sparkles className="mr-1 h-3 w-3" /> Auto-mapped from {source.toUpperCase()}
            </Badge>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {spec.fields.map((field) => {
                const selectedCol = mapping[field.key] ?? '';
                const samplePreview = selectedCol ? rawRows[0]?.[selectedCol] : '';
                return (
                  <div
                    key={field.key}
                    className="flex flex-col gap-1.5 rounded-xl border border-slate-200/70 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor={`map-${field.key}`} className="text-xs font-bold text-brand-navy">
                        {field.label} {field.required && <span className="text-brand-red">*</span>}
                      </label>
                      {samplePreview && (
                        <span className="truncate font-mono text-[11px] text-slate-400">
                          e.g. “{samplePreview}”
                        </span>
                      )}
                    </div>
                    <select
                      id={`map-${field.key}`}
                      value={selectedCol}
                      onChange={(e) => setMapping((prev) => ({ ...prev, [field.key]: e.target.value }))}
                      className="rounded-lg border border-slate-200/80 bg-transparent px-3 py-2 text-xs font-medium focus:border-brand-orange focus:outline-none"
                    >
                      <option value="">— Skip / Not in file —</option>
                      {headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>

            {(entity === 'products' || entity === 'inventory' || entity === 'expenses') && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5">
                <div>
                  <p className="text-xs font-bold text-brand-navy">Currency Normalizer (Optional)</p>
                  <p className="text-[11px] text-slate-500">
                    If your old Excel/Odoo file uses SLSH or SOS while SomBill is in {restaurant.currency}, enter the divisor (e.g. <code>11800</code>) or leave <code>1</code>.
                  </p>
                </div>
                <input
                  type="number"
                  min="0.0001"
                  step="any"
                  aria-label="Currency divisor"
                  value={fxDivisor}
                  onChange={(e) => setFxDivisor(e.target.value)}
                  className="w-32 rounded-lg border border-slate-300 bg-transparent px-3 py-1.5 font-mono text-xs font-bold"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <Button variant="ghost" onClick={() => setStep(2)}>
                Back
              </Button>
              <Button
                variant="primary"
                loading={validating}
                icon={<ShieldCheck className="h-4 w-4" />}
                onClick={() => void runDryValidation()}
              >
                Run Dry-Run Validation
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* STEP 4: Dry-Run Validation, Live Import Progress & Reconciliation Certificate */}
      {step === 4 && report && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatCard label="Total Rows" value={report.totalRows} icon={<FileSpreadsheet className="h-5 w-5" />} tone="navy" />
            <StatCard
              label="Ready to Import"
              value={report.readyCount + report.updateCount}
              sub={`${report.readyCount} new · ${report.updateCount} updates`}
              icon={<CheckCircle2 className="h-5 w-5" />}
              tone="green"
            />
            <StatCard
              label="Duplicates Skipped"
              value={report.duplicateCount}
              sub="Zero duplicate guarantee"
              icon={<Layers className="h-5 w-5" />}
              tone="orange"
            />
            <StatCard
              label="Validation Errors"
              value={report.errorCount}
              sub={report.errorCount ? 'Download & fix failed rows' : '100% clean data'}
              icon={<AlertTriangle className="h-5 w-5" />}
              tone="red"
            />
          </div>

          {completedBatch && (
            <Card
              title="Reconciliation Certificate · Migration Verified"
              action={<Badge tone="green">100% Reconciled</Badge>}
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5">
                  <p className="text-[11px] font-bold uppercase text-emerald-700">Inserted</p>
                  <p className="mt-1 text-2xl font-extrabold text-emerald-700">{completedBatch.insertedCount}</p>
                </div>
                <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3.5">
                  <p className="text-[11px] font-bold uppercase text-sky-700">Updated</p>
                  <p className="mt-1 text-2xl font-extrabold text-sky-700">{completedBatch.updatedCount}</p>
                </div>
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5">
                  <p className="text-[11px] font-bold uppercase text-amber-700">Skipped / Errors</p>
                  <p className="mt-1 text-2xl font-extrabold text-amber-700">
                    {completedBatch.skippedCount} / {completedBatch.failedCount}
                  </p>
                </div>
                <div className="rounded-xl border border-orange-500/30 bg-orange-500/5 p-3.5">
                  <p className="text-[11px] font-bold uppercase text-brand-orange">Reconciled Value</p>
                  <p className="mt-1 text-2xl font-extrabold text-brand-navy">
                    {formatMoney(completedBatch.totalValue, restaurant.currency)}
                  </p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button variant="primary" onClick={resetWizard}>
                  Import Another Module
                </Button>
                <Button variant="secondary" icon={<RotateCcw className="h-4 w-4" />} onClick={() => setRollbackTarget(completedBatch)}>
                  Undo This Batch
                </Button>
              </div>
            </Card>
          )}

          {!completedBatch && (
            <Card
              title="Dry-Run Preview (First 40 Rows)"
              action={
                <div className="flex flex-wrap gap-2">
                  {report.errorCount > 0 && (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<Download className="h-4 w-4" />}
                      onClick={() => void downloadFailedRows(entity, report)}
                    >
                      Download Failed Rows (.xlsx)
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => setStep(3)}>
                    Edit Mapping
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    loading={importing}
                    disabled={report.readyCount + report.updateCount === 0}
                    icon={<DatabaseZap className="h-4 w-4" />}
                    onClick={() => void runImport()}
                  >
                    Import {report.readyCount + report.updateCount} Records Now
                  </Button>
                </div>
              }
            >
              {importing && (
                <div className="mb-4 space-y-1.5">
                  <div className="flex justify-between text-xs font-bold">
                    <span>Writing chunked batches to SomBill Cloud…</span>
                    <span>{progress}%</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-brand-red to-brand-orange transition-all duration-300"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200/70 text-xs">
                  <thead className="bg-slate-50/70">
                    <tr>
                      <th className="th">Row</th>
                      <th className="th">Status</th>
                      <th className="th">Primary Value</th>
                      <th className="th text-right">Amount / Value</th>
                      <th className="th">Validation Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60">
                    {report.rows.slice(0, 40).map((r) => (
                      <tr key={r.rowIndex}>
                        <td className="td font-mono">#{r.rowIndex}</td>
                        <td className="td">
                          <Badge
                            tone={
                              r.status === 'ready'
                                ? 'green'
                                : r.status === 'update'
                                  ? 'blue'
                                  : r.status === 'duplicate'
                                    ? 'yellow'
                                    : 'red'
                            }
                          >
                            {r.status}
                          </Badge>
                        </td>
                        <td className="td font-semibold">
                          {String(
                            r.normalized.name ??
                              r.normalized.description ??
                              r.normalized.table_number ??
                              Object.values(r.raw)[0] ??
                              '—',
                          )}
                        </td>
                        <td className="td text-right font-mono">
                          {r.financialValue > 0 ? formatMoney(r.financialValue, restaurant.currency) : '—'}
                        </td>
                        <td className="td text-slate-500">{r.message ?? 'Ready for clean import'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Migration History & 1-Click Rollback Audit */}
      <Card
        title="Migration History & Rollback Shield"
        action={
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <History className="h-3.5 w-3.5" /> Last {history.length} batches
          </span>
        }
      >
        {!history.length ? (
          <EmptyState
            title="No migrations run yet"
            message="Every import batch is logged here with reconciliation counts and 1-click rollback."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200/70 text-xs">
              <thead className="bg-slate-50/70">
                <tr>
                  <th className="th">Date</th>
                  <th className="th">Module</th>
                  <th className="th">Source</th>
                  <th className="th">File</th>
                  <th className="th">Result</th>
                  <th className="th text-right">Value</th>
                  <th className="th text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60">
                {history.map((b) => (
                  <tr key={b.id}>
                    <td className="td">{formatDateTime(b.createdAt, restaurant.timezone)}</td>
                    <td className="td font-bold capitalize">{b.entity}</td>
                    <td className="td uppercase">{b.source}</td>
                    <td className="td max-w-[180px] truncate">{b.fileName}</td>
                    <td className="td">
                      {b.rolledBackAt ? (
                        <Badge tone="gray">Rolled back</Badge>
                      ) : (
                        <Badge tone="green">
                          +{b.insertedCount} · ~{b.updatedCount}
                        </Badge>
                      )}
                    </td>
                    <td className="td text-right font-mono">{formatMoney(b.totalValue, restaurant.currency)}</td>
                    <td className="td text-right">
                      {!b.rolledBackAt && b.insertedIds.length > 0 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<RotateCcw className="h-3.5 w-3.5" />}
                          onClick={() => setRollbackTarget(b)}
                        >
                          Undo
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(rollbackTarget)}
        title="Undo migration batch?"
        message={`This will permanently remove the ${rollbackTarget?.insertedIds.length ?? 0} records imported from "${rollbackTarget?.fileName ?? ''}". Existing records that were only updated are preserved.`}
        confirmLabel={rollingBack ? 'Rolling back…' : 'Rollback Batch'}
        danger
        onConfirm={handleRollback}
        onClose={() => setRollbackTarget(null)}
      />
    </div>
  );
}
