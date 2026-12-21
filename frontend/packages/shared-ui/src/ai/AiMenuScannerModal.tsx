import { useState } from 'react';
import { Camera, CheckCircle2, Sparkles, Trash2, Upload } from 'lucide-react';
import { supabase, friendlyError } from '@sombill/api-client/supabase';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import { scanMenuPhoto, SOMBILL_AI_PLAN, type ScannedMenuItem } from './aiService';

interface EditableScannedItem extends ScannedMenuItem {
  key: string;
  selected: boolean;
}

export function AiMenuScannerModal({
  open,
  onClose,
  restaurantId,
  existingCategories,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  restaurantId: string;
  existingCategories: Array<{ id: string; name: string }>;
  onImported: () => Promise<void> | void;
}) {
  const toast = useToast();
  const [preview, setPreview] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<EditableScannedItem[]>([]);

  const handleFile = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please upload a JPG, PNG, or WebP photo of your menu.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Image must be under 8 MB.');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result ?? '');
      setPreview(dataUrl);
      setScanning(true);
      setItems([]);
      try {
        const extracted = await scanMenuPhoto({
          restaurantId,
          imageBase64: dataUrl,
          mimeType: file.type,
        });
        if (!extracted.length) {
          setError('No menu items were detected in this photo. Try a clearer, well-lit image.');
        } else {
          setItems(
            extracted.map((it, idx) => ({
              ...it,
              key: `${Date.now()}-${idx}`,
              selected: true,
            })),
          );
          toast.success(`SomBill AI extracted ${extracted.length} menu item${extracted.length === 1 ? '' : 's'}!`);
        }
      } catch (e) {
        setError(friendlyError(e));
      } finally {
        setScanning(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const selectedItems = items.filter((i) => i.selected && i.name.trim().length >= 2);

  const importSelected = async () => {
    if (!selectedItems.length || importing) return;
    setImporting(true);
    setError(null);
    try {
      const catMap = new Map<string, string>();
      for (const c of existingCategories) catMap.set(c.name.trim().toLowerCase(), c.id);

      // 1. Create any missing categories first
      const uniqueCats = [...new Set(selectedItems.map((i) => i.category.trim() || 'General'))];
      for (const catName of uniqueCats) {
        const lower = catName.toLowerCase();
        if (catMap.has(lower)) continue;
        const { data: created, error: catErr } = await supabase
          .from('categories')
          .insert({ restaurant_id: restaurantId, name: catName, is_active: true })
          .select('id, name')
          .single();
        if (!catErr && created) {
          catMap.set(lower, created.id as string);
        }
      }

      // 2. Insert selected products
      const payload = selectedItems.map((it) => ({
        restaurant_id: restaurantId,
        category_id: catMap.get((it.category.trim() || 'General').toLowerCase()) ?? null,
        name: it.name.trim(),
        description: it.description.trim() || null,
        price: Math.max(0, Number(it.price) || 0),
        is_available: true,
        preparation_station: 'kitchen' as const,
      }));

      const { error: prodErr } = await supabase.from('products').insert(payload);
      if (prodErr) throw prodErr;

      toast.success(`Imported ${payload.length} product${payload.length === 1 ? '' : 's'} into your live POS menu!`);
      setItems([]);
      setPreview(null);
      await onImported();
      onClose();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={`SomBill AI · Menu Scanner (${SOMBILL_AI_PLAN.badge})`}
      description="Upload or snap a photo of your paper menu — SomBill AI extracts every category, dish name, and price in seconds."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          {items.length > 0 && (
            <Button
              variant="orange"
              loading={importing}
              disabled={!selectedItems.length}
              icon={<CheckCircle2 className="h-4 w-4" />}
              onClick={() => void importSelected()}
            >
              Import {selectedItems.length} Item{selectedItems.length === 1 ? '' : 's'} to Menu
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-orange-500/40 bg-orange-500/[0.06] p-5 text-center transition hover:border-orange-500 hover:bg-orange-500/10">
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
          />
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#dc2626] to-[#f97316] text-white shadow-md">
            {scanning ? <Sparkles className="h-6 w-6 animate-spin" /> : <Camera className="h-6 w-6" />}
          </span>
          <p className="text-sm font-bold">
            {scanning ? 'SomBill AI is reading your menu photo…' : 'Tap to upload or snap a menu photo'}
          </p>
          <p className="inline-flex items-center gap-1 text-xs text-slate-500">
            <Upload className="h-3.5 w-3.5" /> JPG, PNG, or WebP · up to 8 MB
          </p>
        </label>

        {preview && (
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-2 [[data-sb-theme='obsidian']_&]:border-white/10">
            <img src={preview} alt="Uploaded menu preview" className="h-14 w-14 rounded-lg object-cover" />
            <div className="min-w-0 flex-1 text-xs">
              <p className="font-semibold">Menu photo loaded</p>
              <p className="text-slate-500">
                {scanning
                  ? 'Extracting categories, item names, and prices…'
                  : `${items.length} item${items.length === 1 ? '' : 's'} extracted — review and edit below before importing.`}
              </p>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-xs font-semibold text-red-500">
            {error}
          </p>
        )}

        {items.length > 0 && (
          <div className="max-h-[42vh] space-y-2 overflow-y-auto pr-1">
            {items.map((it) => (
              <div
                key={it.key}
                className="grid grid-cols-[24px_1fr_1fr_88px_32px] items-center gap-2 rounded-xl border border-slate-200 p-2 text-xs [[data-sb-theme='obsidian']_&]:border-white/10"
              >
                <input
                  type="checkbox"
                  checked={it.selected}
                  aria-label={`Select ${it.name}`}
                  onChange={(e) =>
                    setItems((prev) => prev.map((x) => (x.key === it.key ? { ...x, selected: e.target.checked } : x)))
                  }
                />
                <input
                  className="input h-8 text-xs font-semibold"
                  value={it.name}
                  placeholder="Item name"
                  onChange={(e) =>
                    setItems((prev) => prev.map((x) => (x.key === it.key ? { ...x, name: e.target.value } : x)))
                  }
                />
                <input
                  className="input h-8 text-xs"
                  value={it.category}
                  placeholder="Category"
                  onChange={(e) =>
                    setItems((prev) => prev.map((x) => (x.key === it.key ? { ...x, category: e.target.value } : x)))
                  }
                />
                <input
                  className="input h-8 text-right font-mono text-xs tabular-nums"
                  type="number"
                  step="0.01"
                  value={it.price}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((x) => (x.key === it.key ? { ...x, price: Number(e.target.value) || 0 } : x)),
                    )
                  }
                />
                <button
                  type="button"
                  aria-label={`Remove ${it.name}`}
                  onClick={() => setItems((prev) => prev.filter((x) => x.key !== it.key))}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-red-500 hover:bg-red-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
