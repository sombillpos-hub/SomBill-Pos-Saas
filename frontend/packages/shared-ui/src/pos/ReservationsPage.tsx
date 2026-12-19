import { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  MessageCircle,
  Plus,
  Trash2,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { fetchTables } from '@sombill/api-client/queries';
import { openWhatsApp } from '@sombill/shared-utils/whatsapp';
import { Badge, Card, EmptyState, PageHeader, StatCard, type Tone } from '../ui/Feedback';
import { Button } from '../ui/Button';
import { Input, Select, Textarea } from '../ui/Field';
import { Modal } from '../ui/Modal';
import { useToast } from '../ui/Toast';

type ReservationStatus = 'pending' | 'confirmed' | 'seated' | 'waitlist' | 'cancelled';

interface ReservationItem {
  id: string;
  guestName: string;
  phone: string;
  partySize: number;
  dateTime: string;
  tableNumber: number | null;
  status: ReservationStatus;
  notes: string;
  createdAt: string;
}

const STATUS_META: Record<ReservationStatus, { label: string; tone: Tone }> = {
  pending: { label: 'Pending', tone: 'yellow' },
  confirmed: { label: 'Confirmed', tone: 'blue' },
  seated: { label: 'Seated', tone: 'green' },
  waitlist: { label: 'Waitlist', tone: 'orange' },
  cancelled: { label: 'Cancelled', tone: 'red' },
};

function storageKey(restaurantId: string) {
  return `sombill.reservations.${restaurantId}`;
}

function loadReservations(restaurantId: string): ReservationItem[] {
  try {
    const raw = localStorage.getItem(storageKey(restaurantId));
    return raw ? (JSON.parse(raw) as ReservationItem[]) : [];
  } catch {
    return [];
  }
}

export default function ReservationsPage() {
  const r = useRestaurant();
  const toast = useToast();
  const tablesQ = useQuery(() => fetchTables(r.id), [r.id]);
  const tables = (tablesQ.data ?? []).filter((t) => !t.archived_at);

  const [items, setItems] = useState<ReservationItem[]>(() => loadReservations(r.id));
  const [filter, setFilter] = useState<'all' | ReservationStatus>('all');
  const [creating, setCreating] = useState(false);

  const [guestName, setGuestName] = useState('');
  const [phone, setPhone] = useState('');
  const [partySize, setPartySize] = useState('4');
  const [dateTime, setDateTime] = useState(() => new Date(Date.now() + 3600000).toISOString().slice(0, 16));
  const [tableNumber, setTableNumber] = useState('');
  const [initialStatus, setInitialStatus] = useState<'confirmed' | 'waitlist'>('confirmed');
  const [notes, setNotes] = useState('');

  const persist = (next: ReservationItem[]) => {
    setItems(next);
    try {
      localStorage.setItem(storageKey(r.id), JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };

  const handleCreate = () => {
    if (!guestName.trim()) {
      toast.error('Enter the guest name.');
      return;
    }
    const entry: ReservationItem = {
      id: typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `res-${Date.now()}`,
      guestName: guestName.trim(),
      phone: phone.trim(),
      partySize: Math.max(1, Number(partySize) || 2),
      dateTime,
      tableNumber: tableNumber ? Number(tableNumber) : null,
      status: initialStatus,
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    };
    persist([entry, ...items]);
    toast.success(
      initialStatus === 'waitlist'
        ? `Added ${entry.guestName} to the Waitlist.`
        : `Booked table for ${entry.guestName} (${entry.partySize} guests).`,
    );
    setGuestName('');
    setPhone('');
    setNotes('');
    setCreating(false);
  };

  const setStatus = (id: string, status: ReservationStatus) => {
    persist(items.map((x) => (x.id === id ? { ...x, status } : x)));
    toast.success(`Reservation marked ${STATUS_META[status].label}.`);
  };

  const remove = (id: string) => {
    persist(items.filter((x) => x.id !== id));
    toast.success('Reservation removed.');
  };

  const sendWhatsAppConfirm = (item: ReservationItem) => {
    const when = item.dateTime ? new Date(item.dateTime).toLocaleString() : 'Soon';
    const msg = [
      `*${r.name} — Table Reservation*`,
      `Hello *${item.guestName}*,`,
      item.status === 'waitlist'
        ? `You are on our priority Waitlist for *${item.partySize} guests*. We will notify you as soon as your table is ready!`
        : `Your table reservation is *${STATUS_META[item.status].label}*!`,
      `• Guests: ${item.partySize}`,
      `• Time: ${when}`,
      item.tableNumber ? `• Table: #${item.tableNumber}` : null,
      item.notes ? `• Notes: ${item.notes}` : null,
      'We look forward to welcoming you! · SomBill POS',
    ]
      .filter(Boolean)
      .join('\n');
    openWhatsApp(item.phone, msg);
  };

  const filtered = useMemo(
    () => items.filter((i) => filter === 'all' || i.status === filter),
    [items, filter],
  );

  const confirmedCount = items.filter((i) => i.status === 'confirmed').length;
  const waitlistCount = items.filter((i) => i.status === 'waitlist').length;
  const totalGuests = items
    .filter((i) => i.status === 'confirmed' || i.status === 'pending' || i.status === 'waitlist')
    .reduce((s, i) => s + i.partySize, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Floor Operations · Bookings"
        title="Table Reservations & Waitlist"
        description="Manage VIP table bookings, busy-night waitlists, and send instant WhatsApp confirmations to guests."
        icon={<CalendarClock className="h-6 w-6" />}
        actions={
          <Button variant="orange" icon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)}>
            New Booking / Waitlist
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Total Bookings" value={items.length} icon={<CalendarClock className="h-5 w-5" />} tone="navy" />
        <StatCard label="Confirmed" value={confirmedCount} icon={<CheckCircle2 className="h-5 w-5" />} tone="green" />
        <StatCard label="On Waitlist" value={waitlistCount} icon={<Clock className="h-5 w-5" />} tone="orange" />
        <StatCard label="Upcoming Guests" value={totalGuests} icon={<Users className="h-5 w-5" />} tone="navy" />
      </div>

      <div className="flex flex-wrap gap-2">
        {(['all', 'confirmed', 'waitlist', 'seated', 'cancelled'] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={
              filter === k
                ? 'rounded-xl bg-brand-orange px-3.5 py-1.5 text-xs font-bold text-white shadow-xs'
                : 'rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-600 hover:border-orange-300 [[data-sb-theme="obsidian"]_&]:border-white/10 [[data-sb-theme="obsidian"]_&]:bg-white/[0.04] [[data-sb-theme="obsidian"]_&]:text-slate-300'
            }
          >
            {k === 'all' ? 'All' : STATUS_META[k].label}
          </button>
        ))}
      </div>

      <Card title={`Bookings & Waitlist (${filtered.length})`}>
        {filtered.length === 0 ? (
          <EmptyState
            icon={<CalendarClock className="h-6 w-6" />}
            title="No reservations yet"
            message="Book VIP tables for families or add walk-in guests to the waitlist during rush hours."
          />
        ) : (
          <div className="divide-y divide-slate-200/70 [[data-sb-theme='obsidian']_&]:divide-white/10">
            {filtered.map((item) => (
              <div key={item.id} className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-brand-navy [[data-sb-theme='obsidian']_&]:text-white">
                      {item.guestName}
                    </span>
                    <Badge tone={STATUS_META[item.status].tone}>{STATUS_META[item.status].label}</Badge>
                    <Badge tone="gray">{item.partySize} guests</Badge>
                    {item.tableNumber && <Badge tone="orange">Table #{item.tableNumber}</Badge>}
                  </div>
                  <p className="text-xs text-slate-500">
                    {item.dateTime ? new Date(item.dateTime).toLocaleString() : 'Walk-in'}
                    {item.phone && ` · ${item.phone}`}
                    {item.notes && ` · ${item.notes}`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<MessageCircle className="h-3.5 w-3.5 text-emerald-600" />}
                    onClick={() => sendWhatsAppConfirm(item)}
                  >
                    WhatsApp
                  </Button>
                  {item.status !== 'seated' && item.status !== 'cancelled' && (
                    <Button
                      size="sm"
                      variant="orange"
                      icon={<UserCheck className="h-3.5 w-3.5" />}
                      onClick={() => setStatus(item.id, 'seated')}
                    >
                      Seat
                    </Button>
                  )}
                  {item.status !== 'cancelled' && item.status !== 'seated' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<XCircle className="h-4 w-4 text-red-500" />}
                      onClick={() => setStatus(item.id, 'cancelled')}
                    >
                      Cancel
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" icon={<Trash2 className="h-4 w-4 text-slate-400" />} onClick={() => remove(item.id)} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="New Reservation / Waitlist"
        description="Reserve a table or add a party to the waitlist and confirm via WhatsApp."
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreating(false)}>
              Cancel
            </Button>
            <Button variant="orange" icon={<Plus className="h-4 w-4" />} onClick={handleCreate}>
              Save Booking
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Guest name"
              placeholder="e.g. Abdirahman Farah"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
            />
            <Input
              label="WhatsApp / Phone"
              placeholder="+252 63 ..."
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Party size"
              type="number"
              min={1}
              max={50}
              value={partySize}
              onChange={(e) => setPartySize(e.target.value)}
            />
            <Select
              label="Type"
              value={initialStatus}
              onChange={(e) => setInitialStatus(e.target.value as 'confirmed' | 'waitlist')}
            >
              <option value="confirmed">Confirmed Booking</option>
              <option value="waitlist">Waitlist Queue</option>
            </Select>
            <Select label="Assign table (optional)" value={tableNumber} onChange={(e) => setTableNumber(e.target.value)}>
              <option value="">Any available table</option>
              {tables.map((t) => (
                <option key={t.id} value={String(t.table_number)}>
                  Table #{t.table_number} ({t.capacity} seats)
                </option>
              ))}
            </Select>
          </div>
          <Input
            label="Reservation date & time"
            type="datetime-local"
            value={dateTime}
            onChange={(e) => setDateTime(e.target.value)}
          />
          <Textarea
            label="Special requests / notes (optional)"
            placeholder="Birthday setup, family booth, outdoor seating…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </Modal>
    </div>
  );
}
