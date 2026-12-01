import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../shared/api-client';
import { BooomSheet } from '../app/BooomSheet';
import { useConfirm } from '../app/ConfirmProvider';
import { useToast } from '../app/ToastProvider';

const KIND_COLORS: Record<string, string> = {
  EVENT: '#6C5CE7',
  MEETING: '#A29BFE',
  DATE: '#FD79A8',
  HOLIDAY: '#FDCB6E',
};

const KIND_LABELS: Record<string, string> = {
  EVENT: 'Событие',
  MEETING: 'Встреча',
  DATE: 'Свидание',
  HOLIDAY: 'Праздник',
};

// Day-cell chip tints (mockup): MEETING/EVENT — purple, DATE — pink, HOLIDAY — yellow
const KIND_CHIP_CLASS: Record<string, string> = {
  EVENT: 'chip-meeting',
  MEETING: 'chip-meeting',
  DATE: 'chip-date',
  HOLIDAY: 'chip-holiday',
};

function KindSelect({ value, onChange }: { value: string; onChange: (kind: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        className="input w-full flex items-center gap-2"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="flex items-center gap-2">
          <span
            className="w-2.5 h-2.5 rounded-full flex-shrink-0"
            style={{ backgroundColor: KIND_COLORS[value] ?? '#6C5CE7' }}
          />
          {KIND_LABELS[value] ?? value}
        </span>
        <span className="theme-muted text-xs ml-auto pr-1.5 leading-none">▾</span>
      </button>
      {open && (
        <div className="absolute z-20 mt-1 w-full theme-surface border theme-border rounded-btn shadow-lg overflow-hidden" role="listbox">
          {Object.entries(KIND_LABELS).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="option"
              aria-selected={value === k}
              onClick={() => {
                onChange(k);
                setOpen(false);
              }}
              className={`w-full flex items-center gap-2 px-3 py-2 text-sm text-left theme-hover ${
                value === k ? 'bg-primary/10 font-medium' : ''
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                style={{ backgroundColor: KIND_COLORS[k] }}
              />
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function toLocalInput(iso: string) {
  const d = new Date(iso);
  return localDateTimeValue(d);
}

function localDateTimeValue(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function eventTimesForDate(date: Date) {
  const start = new Date(date);
  start.setHours(19, 0, 0, 0);
  const end = new Date(date);
  end.setHours(21, 0, 0, 0);
  return { start: localDateTimeValue(start), end: localDateTimeValue(end) };
}

function isPastEvent(e: { endsAt: string }, now: Date) {
  return new Date(e.endsAt).getTime() < now.getTime();
}

function isMultiDayEvent(e: { startsAt: string; endsAt: string }) {
  const s = new Date(e.startsAt);
  const t = new Date(e.endsAt);
  return (
    s.getFullYear() !== t.getFullYear() ||
    s.getMonth() !== t.getMonth() ||
    s.getDate() !== t.getDate()
  );
}

function eventTouchesDay(e: { startsAt: string; endsAt: string }, y: number, m: number, d: number) {
  const dayStart = new Date(y, m, d).getTime();
  const dayEnd = new Date(y, m, d + 1).getTime();
  return new Date(e.startsAt).getTime() < dayEnd && new Date(e.endsAt).getTime() > dayStart;
}

function chipClassFor(e: any, now: Date, opts?: { fullWidth?: boolean }) {
  const past = isPastEvent(e, now);
  return [
    'chip-day',
    e.color ? 'chip-solid' : KIND_CHIP_CLASS[e.kind] ?? 'chip-meeting',
    // Multi-day bars are grid items — w-full would overflow their grid area + margins
    opts?.fullWidth === false ? '' : 'w-full',
    past ? 'opacity-45 line-through' : '',
  ]
    .filter(Boolean)
    .join(' ');
}

function chipStyleFor(e: any): React.CSSProperties | undefined {
  return e.color ? { backgroundColor: e.color } : undefined;
}

function kindDotStyle(e: any): React.CSSProperties {
  if (e.color) return { backgroundColor: e.color };
  const vars: Record<string, string> = {
    EVENT: 'var(--k-meeting-dot)',
    MEETING: 'var(--k-meeting-dot)',
    DATE: 'var(--k-date-dot)',
    HOLIDAY: 'var(--k-holiday-dot)',
  };
  return { backgroundColor: vars[e.kind] ?? 'var(--k-meeting-dot)' };
}

type LaneItem = {
  key: string;
  isTask: boolean;
  data: any;
  colStart: number;
  colSpan: number;
  lane: number;
};

/** First-fit lane packing over column intervals (process in column order). */
function packLanes(items: LaneItem[]): LaneItem[] {
  const ordered = [...items].sort((a, b) => a.colStart - b.colStart || b.colSpan - a.colSpan);
  const laneEnds: number[] = [];
  return ordered.map((item) => {
    const colEnd = item.colStart + item.colSpan - 1;
    let lane = 0;
    while (lane < laneEnds.length && laneEnds[lane] >= item.colStart) lane += 1;
    laneEnds[lane] = colEnd;
    return { ...item, lane };
  });
}

function formatCountdown(target: Date, now: Date): string {
  const diff = target.getTime() - now.getTime();
  if (diff <= 0) return 'уже идёт';
  const mins = Math.floor(diff / 60000);
  const days = Math.floor(mins / (60 * 24));
  const hours = Math.floor((mins % (60 * 24)) / 60);
  const m = mins % 60;
  if (days > 0) return `через ${days} д ${hours} ч`;
  if (hours > 0) return `через ${hours} ч ${m} мин`;
  return `через ${m} мин`;
}

function formatFileSize(size: number) {
  if (size < 1024) return `${size} Б`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} КБ`;
  return `${(size / (1024 * 1024)).toFixed(1)} МБ`;
}

function localDayKey(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// Day keys covered by an event — mirrors eventTouchesDay: an event ending
// exactly at midnight does not spill into that day.
function eventDaySpan(startsAt: string | Date, endsAt: string | Date) {
  const s = new Date(startsAt);
  const e = new Date(endsAt);
  const last = new Date(e.getFullYear(), e.getMonth(), e.getDate());
  if (e.getTime() <= last.getTime()) last.setDate(last.getDate() - 1);
  if (last.getTime() < new Date(s.getFullYear(), s.getMonth(), s.getDate()).getTime()) {
    last.setTime(new Date(s.getFullYear(), s.getMonth(), s.getDate()).getTime());
  }
  const startKey = localDayKey(s.getFullYear(), s.getMonth(), s.getDate());
  const endKey = localDayKey(last.getFullYear(), last.getMonth(), last.getDate());
  const next = new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1);
  const first = new Date(s.getFullYear(), s.getMonth(), s.getDate());
  const days = Math.round((last.getTime() - first.getTime()) / 86_400_000) + 1;
  return {
    startKey,
    endKey,
    toKey: localDayKey(next.getFullYear(), next.getMonth(), next.getDate()),
    days,
  };
}

function dayBgHint(days: number) {
  return `PNG, JPEG или WebP · до 10 МБ${days > 1 ? ` · на все дни (${days})` : ''}`;
}

const DAY_BG_MAX_SIZE = 10 * 1024 * 1024;
const DAY_BG_ACCEPT = 'image/png,image/jpeg,image/webp';

const ATTACHMENT_MAX_SIZE = 25 * 1024 * 1024;

export function Calendar() {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const toast = useToast();
  const [view, setView] = useState<'month' | 'week' | 'list'>('month');
  const [scope, setScope] = useState<'all' | 'personal' | 'shared'>('all');
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [showEventForm, setShowEventForm] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventStart, setEventStart] = useState(() => eventTimesForDate(new Date()).start);
  const [eventEnd, setEventEnd] = useState(() => eventTimesForDate(new Date()).end);
  const [eventLocation, setEventLocation] = useState('');
  const [eventKind, setEventKind] = useState('EVENT');
  const [eventShared, setEventShared] = useState(true);
  const [eventShowCountdown, setEventShowCountdown] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [dayBgFile, setDayBgFile] = useState<File | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<{
    title: string;
    description: string;
    location: string;
    startsAt: string;
    endsAt: string;
    allDay: boolean;
    kind: string;
    showCountdown: boolean;
  } | null>(null);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const monthStart = new Date(year, month, 1);
  const monthEnd = new Date(year, month + 1, 1);

  // Monday-based week containing currentDate (week view)
  const weekStart = (() => {
    const d = new Date(currentDate);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    d.setHours(0, 0, 0, 0);
    return d;
  })();
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    return d;
  });

  const { data: events } = useQuery({
    queryKey: ['events', scope, year, month],
    queryFn: () =>
      api.get<any[]>(
        `/calendar/events?from=${monthStart.toISOString()}&to=${monthEnd.toISOString()}&scope=${scope}`,
      ),
  });

  const { data: tasks } = useQuery({
    queryKey: ['cal-tasks', year, month],
    queryFn: () =>
      api.get<any[]>(`/calendar/tasks?from=${monthStart.toISOString()}&to=${monthEnd.toISOString()}`),
  });

  const weekEndExcl = new Date(weekStart);
  weekEndExcl.setDate(weekEndExcl.getDate() + 7);

  const { data: weekEvents } = useQuery({
    enabled: view === 'week',
    queryKey: ['events', 'week', scope, weekStart.toISOString()],
    queryFn: () =>
      api.get<any[]>(
        `/calendar/events?from=${weekStart.toISOString()}&to=${weekEndExcl.toISOString()}&scope=${scope}`,
      ),
  });

  const { data: weekTasks } = useQuery({
    enabled: view === 'week',
    queryKey: ['cal-tasks', 'week', weekStart.toISOString()],
    queryFn: () =>
      api.get<any[]>(
        `/calendar/tasks?from=${weekStart.toISOString()}&to=${weekEndExcl.toISOString()}`,
      ),
  });

  // Month ∪ current week — multi-day events may spill across the month edge
  const bgFromKey = (() => {
    const monthKey = localDayKey(year, month, 1);
    const weekKey = localDayKey(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate());
    return weekKey < monthKey ? weekKey : monthKey;
  })();
  const bgToKey = (() => {
    const next = new Date(year, month + 1, 1);
    const monthKey = localDayKey(next.getFullYear(), next.getMonth(), next.getDate());
    const weekKey = localDayKey(
      weekEndExcl.getFullYear(),
      weekEndExcl.getMonth(),
      weekEndExcl.getDate(),
    );
    return weekKey > monthKey ? weekKey : monthKey;
  })();

  const { data: dayBackgrounds } = useQuery({
    queryKey: ['day-backgrounds', bgFromKey, bgToKey],
    queryFn: () =>
      api.get<any[]>(`/calendar/day-backgrounds?from=${bgFromKey}&to=${bgToKey}`),
  });

  // Day backgrounds of the edited event's span (replace/delete in the edit form)
  const editDaySpan = draft ? eventDaySpan(draft.startsAt, draft.endsAt) : null;

  const { data: editDayBgList } = useQuery({
    enabled: !!editDaySpan,
    queryKey: ['day-backgrounds', 'edit', editDaySpan?.startKey, editDaySpan?.toKey],
    queryFn: () =>
      api.get<any[]>(
        `/calendar/day-backgrounds?from=${editDaySpan!.startKey}&to=${editDaySpan!.toKey}`,
      ),
  });
  const editDayBg =
    editDayBgList?.find((b: any) => b.date === editDaySpan?.startKey) ?? editDayBgList?.[0] ?? null;

  const selected = selectedId
    ? events?.find((e: any) => e.id === selectedId) ?? null
    : null;

  const openEvent = (e: any) => {
    setSelectedId(e.id);
    setIsEditing(false);
    setDraft(null);
  };

  const startEdit = () => {
    if (!selected) return;
    setIsEditing(true);
    setDraft({
      title: selected.title,
      description: selected.description ?? '',
      location: selected.location ?? '',
      startsAt: toLocalInput(selected.startsAt),
      endsAt: toLocalInput(selected.endsAt),
      allDay: selected.allDay,
      kind: selected.kind,
      showCountdown: !!selected.showCountdown,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !draft) return;
    try {
      await api.patch(`/calendar/events/${selected.id}`, {
        title: draft.title,
        description: draft.description || null,
        location: draft.location || null,
        startsAt: new Date(draft.startsAt).toISOString(),
        endsAt: new Date(draft.endsAt).toISOString(),
        allDay: draft.allDay,
        kind: draft.kind,
        showCountdown: draft.showCountdown,
      });
      queryClient.invalidateQueries({ queryKey: ['events'] });
      setIsEditing(false);
      setDraft(null);
    } catch (err: any) {
      toast(err.message ?? 'Не удалось сохранить событие');
    }
  };

  const handleDelete = async () => {
    if (!selected) return;
    const ok = await confirm({
      title: 'Удалить событие?',
      message: 'Файлы и фон дня также будут удалены.',
      confirmLabel: 'Удалить',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/calendar/events/${selected.id}`);
      queryClient.invalidateQueries({ queryKey: ['events'] });
      queryClient.invalidateQueries({ queryKey: ['day-backgrounds'] });
      setSelectedId(null);
      setIsEditing(false);
      setDraft(null);
    } catch (err: any) {
      toast(err.message ?? 'Не удалось удалить событие');
    }
  };

  const closeModal = () => {
    setSelectedId(null);
    setIsEditing(false);
    setDraft(null);
  };

  const handleUploadAttachment = async (file: File) => {
    if (!selected) return;
    if (file.size > ATTACHMENT_MAX_SIZE) {
      toast('Файл больше 25 МБ');
      return;
    }
    try {
      await api.upload(`/calendar/events/${selected.id}/attachments`, file);
      await queryClient.invalidateQueries({ queryKey: ['events'] });
    } catch (err: any) {
      toast(err.message ?? 'Не удалось загрузить файл');
    }
  };

  const openAttachment = async (a: { id: string; url: string; originalName: string }) => {
    try {
      const token = api.getToken();
      const res = await fetch(a.url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (!res.ok) {
        toast('Не удалось открыть файл');
        return;
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      // Open in a new tab when browser can display it; otherwise download
      const type = res.headers.get('Content-Type') ?? blob.type ?? '';
      if (type.startsWith('image/') || type.startsWith('text/') || type === 'application/pdf') {
        window.open(objectUrl, '_blank', 'noopener,noreferrer');
      } else {
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = a.originalName;
        link.click();
      }
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch {
      toast('Не удалось открыть файл');
    }
  };

  const handleDeleteAttachment = async (attachmentId: string) => {
    if (!selected) return;
    const ok = await confirm({
      title: 'Удалить файл?',
      message: 'Файл будет удалён без возможности восстановления.',
      confirmLabel: 'Удалить',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/calendar/events/${selected.id}/attachments/${attachmentId}`);
      await queryClient.invalidateQueries({ queryKey: ['events'] });
    } catch (err: any) {
      toast(err.message ?? 'Не удалось удалить файл');
    }
  };

  const handleReplaceDayBg = async (file: File) => {
    if (!selected || !editDaySpan) return;
    if (file.size > DAY_BG_MAX_SIZE) {
      toast('Картинка больше 10 МБ');
      return;
    }
    try {
      await api.upload('/calendar/day-backgrounds', file, {
        date: editDaySpan.startKey,
        endDate: editDaySpan.endKey,
        eventId: selected.id,
      });
      queryClient.invalidateQueries({ queryKey: ['day-backgrounds'] });
    } catch (err: any) {
      toast(err.message ?? 'Не удалось установить фон дня');
    }
  };

  const handleDeleteDayBg = async () => {
    if (!editDayBg || !editDaySpan) return;
    const ok = await confirm({
      title: 'Удалить фон дня?',
      message: 'Картинка будет убрана со всех дней события.',
      confirmLabel: 'Удалить',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(
        `/calendar/day-backgrounds?from=${editDaySpan.startKey}&to=${editDaySpan.toKey}`,
      );
      queryClient.invalidateQueries({ queryKey: ['day-backgrounds'] });
    } catch (err: any) {
      toast(err.message ?? 'Не удалось удалить фон дня');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.post<any>('/calendar/events', {
        title: eventTitle,
        startsAt: new Date(eventStart).toISOString(),
        endsAt: new Date(eventEnd).toISOString(),
        location: eventLocation || undefined,
        kind: eventKind,
        shared: eventShared,
        showCountdown: eventShowCountdown,
      });
      for (const file of pendingFiles) {
        if (file.size > ATTACHMENT_MAX_SIZE) {
          toast(`Файл «${file.name}» больше 25 МБ — пропущен`);
          continue;
        }
        await api.upload(`/calendar/events/${created.id}/attachments`, file);
      }
      if (dayBgFile) {
        const span = eventDaySpan(eventStart, eventEnd);
        try {
          await api.upload('/calendar/day-backgrounds', dayBgFile, {
            date: span.startKey,
            endDate: span.endKey,
            eventId: created.id,
          });
        } catch (err: any) {
          toast(err.message ?? 'Не удалось установить фон дня');
        }
        queryClient.invalidateQueries({ queryKey: ['day-backgrounds'] });
      }
      queryClient.invalidateQueries({ queryKey: ['events'] });
      setShowEventForm(false);
      setEventTitle('');
      setPendingFiles([]);
      setDayBgFile(null);
    } catch (err: any) {
      toast(err.message ?? 'Не удалось создать событие');
    }
  };

  // Build month grid
  const firstDay = monthStart.getDay(); // 0=Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startDay = firstDay === 0 ? 6 : firstDay - 1; // Convert to Mon=0

  const days: (number | null)[] = [];
  for (let i = 0; i < startDay; i++) days.push(null);
  for (let d = 1; d <= daysInMonth; d++) days.push(d);
  while (days.length % 7 !== 0) days.push(null);

  const weeks: (number | null)[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));

  const eventsByDay = new Map<number, any[]>();
  events?.forEach((e: any) => {
    const d = new Date(e.startsAt).getDate();
    if (!eventsByDay.has(d)) eventsByDay.set(d, []);
    eventsByDay.get(d)!.push(e);
  });

  const tasksByDay = new Map<number, any[]>();
  tasks?.forEach((t: any) => {
    if (!t.dueDate) return;
    const d = new Date(t.dueDate).getDate();
    if (!tasksByDay.has(d)) tasksByDay.set(d, []);
    tasksByDay.get(d)!.push(t);
  });

  const bgByDay = new Map<string, any>();
  dayBackgrounds?.forEach((b: any) => {
    bgByDay.set(b.date, b);
  });

  const multiDayEvents = (events ?? []).filter(isMultiDayEvent);
  const singleDayEvents = (events ?? []).filter((e: any) => !isMultiDayEvent(e));

  const singleByDay = new Map<number, any[]>();
  singleDayEvents.forEach((e: any) => {
    const d = new Date(e.startsAt).getDate();
    if (!singleByDay.has(d)) singleByDay.set(d, []);
    singleByDay.get(d)!.push(e);
  });

  const monthName = `${currentDate.toLocaleDateString('ru-RU', { month: 'long' })} ${year}`;
  const now = new Date();

  const weekLabel = (() => {
    const ws = weekDays[0];
    const we = weekDays[6];
    const m1 = ws.toLocaleDateString('ru-RU', { month: 'long' });
    const m2 = we.toLocaleDateString('ru-RU', { month: 'long' });
    return m1 === m2
      ? `${ws.getDate()} – ${we.getDate()} ${m1} ${we.getFullYear()}`
      : `${ws.getDate()} ${m1} – ${we.getDate()} ${m2} ${we.getFullYear()}`;
  })();

  // Week lane items: multi-day events stretch across the days they cover
  const weekItems: LaneItem[] = [];
  (weekEvents ?? []).forEach((e: any) => {
    const covered: number[] = [];
    weekDays.forEach((d, j) => {
      if (eventTouchesDay(e, d.getFullYear(), d.getMonth(), d.getDate())) covered.push(j);
    });
    if (!covered.length) return;
    weekItems.push({
      key: `e-${e.id}`,
      isTask: false,
      data: e,
      colStart: covered[0],
      colSpan: covered[covered.length - 1] - covered[0] + 1,
      lane: 0,
    });
  });
  weekDays.forEach((d, j) => {
    const y = d.getFullYear();
    const m = d.getMonth();
    const day = d.getDate();
    (weekTasks ?? []).forEach((t: any) => {
      if (!t.dueDate) return;
      const dd = new Date(t.dueDate);
      if (dd.getFullYear() !== y || dd.getMonth() !== m || dd.getDate() !== day) return;
      weekItems.push({ key: `t-${t.id}`, isTask: true, data: t, colStart: j, colSpan: 1, lane: 0 });
    });
  });

  const openCreateForm = () => {
    const { start, end } = eventTimesForDate(selectedDate ?? now);
    setEventStart(start);
    setEventEnd(end);
    setEventTitle('');
    setEventLocation('');
    setEventKind('EVENT');
    setEventShared(true);
    setEventShowCountdown(false);
    setPendingFiles([]);
    setDayBgFile(null);
    setShowEventForm(true);
  };

  const changePeriod = (delta: number) => {
    if (view === 'week') {
      const d = new Date(currentDate);
      d.setDate(d.getDate() + delta * 7);
      setCurrentDate(d);
    } else {
      setCurrentDate(new Date(year, month + delta, 1));
    }
    setSelectedDate(null);
  };

  const selectDay = (day: number) => {
    setSelectedDate(new Date(year, month, day));
  };

  const eventBody = selected
    ? !isEditing || !draft ? (
        <>
          <div className="flex items-start justify-between mb-4">
            <div className="flex items-center gap-2">
              <div
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: selected.color ?? KIND_COLORS[selected.kind] ?? '#6C5CE7' }}
              />
              <h2 className="text-lg font-semibold">{selected.title}</h2>
            </div>
            <button onClick={closeModal} className="theme-muted text-xl leading-none px-1" aria-label="Закрыть">
              ×
            </button>
          </div>

          <div className="space-y-3 text-sm">
            <div>
              <div className="theme-muted text-xs mb-0.5">Когда</div>
              <div>
                {new Date(selected.startsAt).toLocaleDateString('ru-RU', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
                {!selected.allDay && (
                  <>
                    {' · '}
                    {new Date(selected.startsAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
                    {' — '}
                    {new Date(selected.endsAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
                  </>
                )}
                {selected.allDay && ' · Весь день'}
              </div>
            </div>

            {selected.location && (
              <div>
                <div className="theme-muted text-xs mb-0.5">Место</div>
                <div>{selected.location}</div>
              </div>
            )}

            {selected.description && (
              <div>
                <div className="theme-muted text-xs mb-0.5">Описание</div>
                <div className="whitespace-pre-wrap">{selected.description}</div>
              </div>
            )}

            <div>
              <div className="theme-muted text-xs mb-0.5">Тип</div>
              <div className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: KIND_COLORS[selected.kind] ?? '#6C5CE7' }}
                />
                <span>{KIND_LABELS[selected.kind] ?? selected.kind}</span>
              </div>
            </div>

            <div>
              <div className="theme-muted text-xs mb-0.5">Файлы</div>
              {(selected.attachments ?? []).length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {selected.attachments.map((a: any) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => openAttachment(a)}
                      title={`${a.originalName} (${formatFileSize(a.size)})`}
                      className="flex items-center gap-1.5 px-2 py-1 rounded-btn theme-bg theme-hover text-sm text-left"
                    >
                      <span aria-hidden>📎</span>
                      <span className="max-w-[140px] truncate">{a.originalName}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="theme-muted text-sm">Нет файлов</div>
              )}
            </div>
          </div>

          <div className="flex gap-3 mt-6">
            <button onClick={handleDelete} className="btn-secondary text-sm text-danger">
              Удалить
            </button>
            <button onClick={startEdit} className="btn-primary flex-1">
              Редактировать
            </button>
          </div>
        </>
      ) : (
        <>
          <h2 className="text-lg font-semibold mb-4">Редактировать событие</h2>
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Название</label>
              <input
                type="text"
                className="input"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Описание</label>
              <textarea
                className="input"
                rows={3}
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Место</label>
              <input
                type="text"
                className="input"
                value={draft.location}
                onChange={(e) => setDraft({ ...draft, location: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 min-w-0">
              <div className="min-w-0 w-full overflow-hidden">
                <label className="block text-sm font-medium mb-1">Начало</label>
                <input
                  type="datetime-local"
                  className="input min-w-0 w-full"
                  value={draft.startsAt}
                  onChange={(e) => setDraft({ ...draft, startsAt: e.target.value })}
                  required
                />
              </div>
              <div className="min-w-0 w-full overflow-hidden">
                <label className="block text-sm font-medium mb-1">Окончание</label>
                <input
                  type="datetime-local"
                  className="input min-w-0 w-full"
                  value={draft.endsAt}
                  onChange={(e) => setDraft({ ...draft, endsAt: e.target.value })}
                  required
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Тип</label>
              <KindSelect value={draft.kind} onChange={(kind) => setDraft({ ...draft, kind })} />
            </div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.allDay}
                onChange={(e) => setDraft({ ...draft, allDay: e.target.checked })}
              />
              <span className="text-sm">Весь день</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.showCountdown}
                onChange={(e) => setDraft({ ...draft, showCountdown: e.target.checked })}
              />
              <span className="text-sm">Отображать обратный отсчёт</span>
            </label>
            <div>
              <div className="text-sm font-medium mb-1">Фон дня</div>
              {editDayBg ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm theme-bg rounded-btn px-2 py-1.5">
                    <img
                      src={editDayBg.url}
                      alt=""
                      className="w-12 h-8 object-cover rounded flex-shrink-0"
                    />
                    <span className="flex-1 min-w-0 truncate">{editDayBg.originalName}</span>
                    <span className="text-xs theme-muted flex-shrink-0">{formatFileSize(editDayBg.size)}</span>
                  </div>
                  <div className="flex gap-2">
                    <label className="btn-secondary text-sm cursor-pointer inline-flex items-center">
                      Заменить
                      <input
                        type="file"
                        accept={DAY_BG_ACCEPT}
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleReplaceDayBg(f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <button type="button" onClick={handleDeleteDayBg} className="btn-secondary text-sm text-danger">
                      Удалить
                    </button>
                  </div>
                </div>
              ) : (
                <label className="btn-secondary text-sm cursor-pointer inline-flex items-center">
                  + Картинка на день
                  <input
                    type="file"
                    accept={DAY_BG_ACCEPT}
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleReplaceDayBg(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              )}
              <div className="text-xs theme-muted mt-1">{dayBgHint(editDaySpan?.days ?? 1)}</div>
            </div>
            <div>
              <div className="text-sm font-medium mb-1">Файлы</div>
              {(selected?.attachments ?? []).length > 0 && (
                <div className="space-y-1 mb-2">
                  {selected.attachments.map((a: any) => (
                    <div key={a.id} className="flex items-center gap-2 text-sm theme-bg rounded-btn px-2 py-1.5">
                      <button
                        type="button"
                        onClick={() => openAttachment(a)}
                        className="flex-1 min-w-0 truncate text-primary hover:underline text-left"
                      >
                        {a.originalName}
                      </button>
                      <span className="text-xs theme-muted flex-shrink-0">{formatFileSize(a.size)}</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteAttachment(a.id)}
                        className="text-danger text-xs flex-shrink-0"
                        aria-label="Удалить файл"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <label className="btn-secondary text-sm cursor-pointer inline-flex items-center">
                + Прикрепить файл
                <input
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadAttachment(f);
                    e.target.value = '';
                  }}
                />
              </label>
              <div className="text-xs theme-muted mt-1">до 25 МБ</div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setDraft(null);
                }}
                className="btn-secondary flex-1"
              >
                Отмена
              </button>
              <button type="submit" className="btn-primary flex-1">
                Сохранить
              </button>
            </div>
          </form>
        </>
      )
    : null;

  return (
    <div>
      {/* Sticky on mobile so +Событие stays reachable while scrolling days */}
      <div
        className="sticky z-40 -mx-4 px-4 pt-2 pb-2 sm:mx-0 sm:px-0 sm:pt-0 sm:pb-0 sm:static"
        style={{ top: 0, backgroundColor: 'var(--t-bg)' }}
      >
      <div className="flex items-center justify-between gap-2 mb-2 sm:mb-4 lg:mb-6">
        <h1 className="text-[22px] sm:text-[28px] font-semibold">Календарь</h1>
        <button onClick={openCreateForm} className="btn-primary text-sm shrink-0 sm:hidden">
          + Событие
        </button>
      </div>

      {/* Controls: period nav · view switcher · filters · primary action */}
      <div className="flex items-center gap-2 sm:gap-4 mb-0 sm:mb-4 flex-wrap">
        {/* Period nav: arrows at screen edges on mobile, centered group on desktop */}
        <div className="order-1 sm:order-2 w-full sm:w-auto sm:flex-1 flex items-center gap-2 sm:gap-6 justify-between sm:justify-center">
          <button
            type="button"
            onClick={() => changePeriod(-1)}
            className="btn-secondary w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center shrink-0 p-0"
            aria-label={view === 'week' ? 'Предыдущая неделя' : 'Предыдущий месяц'}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <span className="font-semibold text-base sm:text-lg capitalize text-center min-w-0 truncate px-1 sm:min-w-[170px]">
            {view === 'week' ? weekLabel : monthName}
          </span>
          <button
            type="button"
            onClick={() => changePeriod(1)}
            className="btn-secondary w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center shrink-0 p-0"
            aria-label={view === 'week' ? 'Следующая неделя' : 'Следующий месяц'}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M9 18l6-6-6-6" />
            </svg>
          </button>
        </div>

        {/* View switcher */}
        <div className="view-switch flex items-center order-2 sm:order-1 flex-1 sm:flex-none">
          {([
            ['month', 'Месяц'],
            ['week', 'Неделя'],
            ['list', 'Список'],
          ] as const).map(([v, label]) => (
            <button
              key={v}
              type="button"
              onClick={() => {
                setView(v);
                setSelectedDate(null);
              }}
              className={`${view === v ? 'active' : ''} flex-1 sm:flex-none`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Action (desktop) */}
        <button onClick={openCreateForm} className="btn-primary text-sm shrink-0 hidden sm:inline-flex order-4 sm:order-3">
          + Новое событие
        </button>

        {/* Filter pills + kind legend — shares the switcher line on mobile, own line on desktop */}
        <div className="order-3 sm:order-5 flex items-center gap-2 sm:gap-4 flex-1 sm:flex-none sm:basis-full">
          <div className="flex gap-1 sm:gap-2">
            {(['all', 'personal', 'shared'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setScope(s)}
                className={`filter-pill ${scope === s ? 'active' : 'idle'}`}
              >
                {s === 'all' ? 'Все' : s === 'personal' ? 'Личные' : 'Общие'}
              </button>
            ))}
          </div>

          <div className="hidden md:flex items-center gap-4 ml-auto text-xs theme-muted">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--k-meeting-dot)' }} />
              Встреча
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--k-date-dot)' }} />
              Свидание
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--k-holiday-dot)' }} />
              Праздник
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--k-task-dot)' }} />
              Задача
            </span>
          </div>
        </div>
      </div>
      </div>

      {/* Month grid */}
      {view === 'month' && (
        <div className="overflow-x-auto">
          <div className="min-w-[560px]">
            {/* Day headers */}
            <div className="grid grid-cols-7 theme-surface border theme-border rounded-[8px] mb-1">
              {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((d) => (
                <div key={d} className="py-2.5 text-center text-[13px] font-semibold theme-muted">
                  {d}
                </div>
              ))}
            </div>

            <div className="theme-surface border theme-border rounded-[8px] overflow-hidden">
            {/* Month weeks — unified chip lanes (single + multi-day), fixed row height */}
            {weeks.map((week, wi) => {
              const rowItems: LaneItem[] = [];
              multiDayEvents.forEach((e: any) => {
                const covered: number[] = [];
                week.forEach((d, j) => {
                  if (d && eventTouchesDay(e, year, month, d)) covered.push(j);
                });
                if (!covered.length) return;
                rowItems.push({
                  key: `m-${e.id}`,
                  isTask: false,
                  data: e,
                  colStart: covered[0],
                  colSpan: covered[covered.length - 1] - covered[0] + 1,
                  lane: 0,
                });
              });
              week.forEach((day, j) => {
                if (!day) return;
                (singleByDay.get(day) ?? []).forEach((e: any) =>
                  rowItems.push({ key: `e-${e.id}`, isTask: false, data: e, colStart: j, colSpan: 1, lane: 0 }),
                );
                (tasksByDay.get(day) ?? []).forEach((t: any) =>
                  rowItems.push({ key: `t-${t.id}`, isTask: true, data: t, colStart: j, colSpan: 1, lane: 0 }),
                );
              });

              const packed = packLanes(rowItems);

              const MAX_LANES = 2;
              const visibleItems = packed.filter((p) => p.lane < MAX_LANES);
              const hiddenCount = week.map((_, j) =>
                packed.filter((p) => p.lane >= MAX_LANES && j >= p.colStart && j < p.colStart + p.colSpan)
                  .length,
              );

              return (
                <div
                  key={wi}
                  className="relative border-b theme-border grid grid-cols-7 h-[124px] overflow-hidden"
                >
                  {week.map((day, i) => {
                    const dayTasks = day ? tasksByDay.get(day) ?? [] : [];
                    const dayBg = day ? bgByDay.get(localDayKey(year, month, day)) : undefined;
                    const isToday =
                      day === now.getDate() &&
                      month === now.getMonth() &&
                      year === now.getFullYear();
                    const isSelectedDay =
                      !!day &&
                      !!selectedDate &&
                      day === selectedDate.getDate() &&
                      month === selectedDate.getMonth() &&
                      year === selectedDate.getFullYear();

                    return (
                      <div
                        key={i}
                        onClick={day ? () => selectDay(day) : undefined}
                        className={`relative border-r theme-border p-2 ${
                          day ? 'cursor-pointer' : 'theme-hover'
                        }`}
                      >
                        {dayBg && (
                          <>
                            <div
                              className="absolute inset-0 bg-cover bg-center"
                              style={{ backgroundImage: `url(${dayBg.url})` }}
                            />
                            <div className="absolute inset-0 bg-black/30" />
                          </>
                        )}
                        {day && (
                          <div className="relative flex items-center gap-1.5 h-7">
                            <div
                              className={`day-num ${
                                isToday
                                  ? 'day-num-today'
                                  : isSelectedDay
                                    ? 'day-num-selected'
                                    : ''
                              } ${
                                !isToday && !isSelectedDay && dayBg
                                  ? 'bg-white/85 text-neutral-900 font-medium'
                                  : ''
                              }`}
                            >
                              {day}
                            </div>
                            {dayTasks.length > 0 && (
                              <div className="flex gap-1">
                                {dayTasks.slice(0, 3).map((task: any) => (
                                  <div
                                    key={task.id}
                                    className="w-1.5 h-1.5 rounded-full"
                                    style={{ backgroundColor: 'var(--k-task-dot)' }}
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Unified chip lanes: identical height and gaps for single-day and multi-day */}
                  <div
                    className="absolute inset-x-0 top-[2.75rem] bottom-0 grid grid-cols-7 z-20 pointer-events-none"
                    style={{ gridAutoRows: '1.5rem', rowGap: '0.25rem' }}
                  >
                    {visibleItems.map((item) =>
                      item.isTask ? (
                        <div
                          key={item.key}
                          className="chip-day chip-task pointer-events-auto"
                          style={{
                            gridColumn: `${item.colStart + 1} / span ${item.colSpan}`,
                            gridRow: item.lane + 1,
                            marginLeft: '0.5rem',
                            marginRight: '0.5rem',
                          }}
                          title={item.data.title}
                        >
                          <span className="chip-dot" />
                          <span className="truncate min-w-0">{item.data.title}</span>
                        </div>
                      ) : (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => openEvent(item.data)}
                          className={`${chipClassFor(item.data, now, { fullWidth: false })} pointer-events-auto`}
                          style={{
                            gridColumn: `${item.colStart + 1} / span ${item.colSpan}`,
                            gridRow: item.lane + 1,
                            marginLeft: '0.5rem',
                            marginRight: '0.5rem',
                            ...chipStyleFor(item.data),
                          }}
                          title={item.data.title}
                        >
                          {!item.data.color && <span className="chip-dot" />}
                          <span className="truncate min-w-0">{item.data.title}</span>
                          {item.data.showCountdown && !isPastEvent(item.data, now) && (
                            <span className="opacity-70 flex-shrink-0">
                              {formatCountdown(new Date(item.data.startsAt), now)}
                            </span>
                          )}
                        </button>
                      ),
                    )}
                    {hiddenCount.map((count, j) =>
                      count > 0 && week[j] ? (
                        <button
                          key={`more-${j}`}
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            setCurrentDate(new Date(year, month, week[j]!));
                            setView('week');
                            setSelectedDate(null);
                          }}
                          className="pointer-events-auto text-[11px] theme-muted text-left truncate px-2 hover:underline"
                          style={{ gridColumn: j + 1, gridRow: MAX_LANES + 1 }}
                        >
                          +{count} ещё
                        </button>
                      ) : null,
                    )}
                  </div>
                </div>
              );
            })}
            </div>
          </div>
        </div>
      )}

      {/* Week view */}
      {view === 'week' && (
        <div className="overflow-x-auto">
          <div className="min-w-[560px]">
            <div className="grid grid-cols-7 theme-surface border theme-border rounded-[8px] mb-1">
              {weekDays.map((d) => {
                const isToday =
                  d.getFullYear() === now.getFullYear() &&
                  d.getMonth() === now.getMonth() &&
                  d.getDate() === now.getDate();
                return (
                  <div key={d.toISOString()} className="py-2 text-center">
                    <div className="text-[13px] font-semibold theme-muted capitalize">
                      {d.toLocaleDateString('ru-RU', { weekday: 'short' })}
                    </div>
                    <div className={`day-num mx-auto mt-1 ${isToday ? 'day-num-today' : ''}`}>
                      {d.getDate()}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="theme-surface border theme-border rounded-[8px] overflow-hidden">
              <div className="relative">
                {/* Day columns: backgrounds + click targets */}
                <div className="absolute inset-0 grid grid-cols-7">
                  {weekDays.map((d, i) => {
                    const y = d.getFullYear();
                    const m = d.getMonth();
                    const day = d.getDate();
                    const bg = bgByDay.get(localDayKey(y, m, day));
                    return (
                      <div
                        key={d.toISOString()}
                        onClick={() => setSelectedDate(new Date(y, m, day))}
                        className={`relative border-r theme-border cursor-pointer ${
                          i === 6 ? 'border-r-0' : ''
                        }`}
                      >
                        {bg && (
                          <>
                            <div
                              className="absolute inset-0 bg-cover bg-center"
                              style={{ backgroundImage: `url(${bg.url})` }}
                            />
                            <div className="absolute inset-0 bg-black/30" />
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Unified chip lanes: multi-day spans stretch across days */}
                <div
                  className="relative grid grid-cols-7 pointer-events-none"
                  style={{ gridAutoRows: '1.5rem', rowGap: '0.25rem', padding: '0.5rem 0' }}
                >
                  {packLanes(weekItems).map((item) => {
                    const laneStyle: React.CSSProperties = {
                      gridColumn: `${item.colStart + 1} / span ${item.colSpan}`,
                      gridRow: item.lane + 1,
                      marginLeft: '0.5rem',
                      marginRight: '0.5rem',
                    };
                    if (item.isTask) {
                      return (
                        <div
                          key={item.key}
                          className="chip-day chip-task pointer-events-auto"
                          style={laneStyle}
                          title={item.data.title}
                        >
                          <span className="chip-dot" />
                          <span className="truncate min-w-0">{item.data.title}</span>
                        </div>
                      );
                    }
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => openEvent(item.data)}
                        className={`${chipClassFor(item.data, now, { fullWidth: false })} pointer-events-auto`}
                        style={{ ...laneStyle, ...chipStyleFor(item.data) }}
                        title={item.data.title}
                      >
                        {!item.data.color && <span className="chip-dot" />}
                        <span className="truncate min-w-0">{item.data.title}</span>
                        {item.data.showCountdown && !isPastEvent(item.data, now) && (
                          <span className="opacity-70 flex-shrink-0">
                            {formatCountdown(new Date(item.data.startsAt), now)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* List view */}
      {view === 'list' && (
        <div className="space-y-2">
          {events?.length ? (
            events.map((e: any) => {
              const past = isPastEvent(e, now);
              return (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => openEvent(e)}
                  className={`card flex items-center gap-3 w-full text-left theme-hover cursor-pointer ${
                    past ? 'opacity-50' : ''
                  }`}
                >
                  <div
                    className="w-3 h-3 rounded-full flex-shrink-0"
                    style={kindDotStyle(e)}
                  />
                  <div className="flex-1 min-w-0">
                    <div className={`font-medium truncate ${past ? 'line-through' : ''}`}>{e.title}</div>
                    <div className="text-xs theme-muted">
                      {e.allDay ? 'Весь день' : new Date(e.startsAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
                      {e.location ? ` · ${e.location}` : ''}
                      {e.showCountdown && !past ? ` · ${formatCountdown(new Date(e.startsAt), now)}` : ''}
                    </div>
                  </div>
                  <div className="text-xs theme-muted flex-shrink-0">
                    {new Date(e.startsAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}
                  </div>
                </button>
              );
            })
          ) : (
            <div className="card text-center py-6 sm:py-8 theme-muted">Событий нет</div>
          )}
        </div>
      )}

      {/* Event detail: Booom Sheet on mobile, modal on desktop */}
      <BooomSheet open={!!selected} onClose={closeModal}>
        {eventBody}
      </BooomSheet>

      {selected && (
        <div className="hidden lg:flex fixed inset-0 overlay items-center justify-center z-50" onClick={closeModal}>
          <div
            className="theme-surface rounded-card p-6 w-full max-w-md max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {eventBody}
          </div>
        </div>
      )}

      {/* New event — BottomSheet on mobile, modal on desktop */}
      <BooomSheet open={showEventForm} onClose={() => setShowEventForm(false)}>

        <h2 className="text-lg font-semibold mb-4">Новое событие</h2>
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Название</label>
            <input type="text" className="input" value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Место</label>
            <input type="text" className="input" value={eventLocation} onChange={(e) => setEventLocation(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 min-w-0">
            <div className="min-w-0 w-full overflow-hidden">
              <label className="block text-sm font-medium mb-1">Начало</label>
              <input type="datetime-local" className="input min-w-0 w-full" value={eventStart} onChange={(e) => setEventStart(e.target.value)} required />
            </div>
            <div className="min-w-0 w-full overflow-hidden">
              <label className="block text-sm font-medium mb-1">Окончание</label>
              <input type="datetime-local" className="input min-w-0 w-full" value={eventEnd} onChange={(e) => setEventEnd(e.target.value)} required />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Тип</label>
            <KindSelect value={eventKind} onChange={setEventKind} />
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={eventShared} onChange={(e) => setEventShared(e.target.checked)} />
            <span className="text-sm">Общее событие</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={eventShowCountdown}
              onChange={(e) => setEventShowCountdown(e.target.checked)}
            />
            <span className="text-sm">Отображать обратный отсчёт</span>
          </label>
          <div>
            <div className="text-sm font-medium mb-1">Фон дня</div>
            {dayBgFile ? (
              <div className="flex items-center gap-2 text-sm theme-bg rounded-btn px-2 py-1.5">
                <span className="flex-1 min-w-0 truncate">{dayBgFile.name}</span>
                <span className="text-xs theme-muted flex-shrink-0">{formatFileSize(dayBgFile.size)}</span>
                <button
                  type="button"
                  onClick={() => setDayBgFile(null)}
                  className="text-danger text-xs flex-shrink-0"
                  aria-label="Убрать фон дня"
                >
                  ×
                </button>
              </div>
            ) : (
              <label className="btn-secondary text-sm cursor-pointer inline-flex items-center">
                + Картинка на день
                <input
                  type="file"
                  accept={DAY_BG_ACCEPT}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      if (f.size > DAY_BG_MAX_SIZE) {
                        toast('Картинка больше 10 МБ');
                      } else {
                        setDayBgFile(f);
                      }
                    }
                    e.target.value = '';
                  }}
                />
              </label>
            )}
            <div className="text-xs theme-muted mt-1">
              {dayBgHint(eventDaySpan(eventStart, eventEnd).days)}
            </div>
          </div>
          <div>
            <div className="text-sm font-medium mb-1">Файлы</div>
            {pendingFiles.length > 0 && (
              <div className="space-y-1 mb-2">
                {pendingFiles.map((f, i) => (
                  <div key={`${f.name}-${i}`} className="flex items-center gap-2 text-sm theme-bg rounded-btn px-2 py-1.5">
                    <span className="flex-1 min-w-0 truncate">{f.name}</span>
                    <span className="text-xs theme-muted flex-shrink-0">{formatFileSize(f.size)}</span>
                    <button
                      type="button"
                      onClick={() => setPendingFiles((files) => files.filter((_, j) => j !== i))}
                      className="text-danger text-xs flex-shrink-0"
                      aria-label="Убрать файл"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
            <label className="btn-secondary text-sm cursor-pointer inline-flex items-center">
              + Прикрепить файл
              <input
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  const list = Array.from(e.target.files ?? []);
                  const ok = list.filter((f) => {
                    if (f.size > ATTACHMENT_MAX_SIZE) {
                      toast(`Файл «${f.name}» больше 25 МБ`);
                      return false;
                    }
                    return true;
                  });
                  setPendingFiles((files) => [...files, ...ok]);
                  e.target.value = '';
                }}
              />
            </label>
            <div className="text-xs theme-muted mt-1">до 25 МБ</div>
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={() => setShowEventForm(false)} className="btn-secondary flex-1">
              Отмена
            </button>
            <button type="submit" className="btn-primary flex-1">
              Создать
            </button>
          </div>
        </form>
      </BooomSheet>
      {showEventForm && (
        <div className="hidden lg:flex fixed inset-0 overlay items-center justify-center z-50" onClick={() => setShowEventForm(false)}>
          <div className="theme-surface rounded-card p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>

        <h2 className="text-lg font-semibold mb-4">Новое событие</h2>
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Название</label>
            <input type="text" className="input" value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Место</label>
            <input type="text" className="input" value={eventLocation} onChange={(e) => setEventLocation(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 min-w-0">
            <div className="min-w-0 w-full overflow-hidden">
              <label className="block text-sm font-medium mb-1">Начало</label>
              <input type="datetime-local" className="input min-w-0 w-full" value={eventStart} onChange={(e) => setEventStart(e.target.value)} required />
            </div>
            <div className="min-w-0 w-full overflow-hidden">
              <label className="block text-sm font-medium mb-1">Окончание</label>
              <input type="datetime-local" className="input min-w-0 w-full" value={eventEnd} onChange={(e) => setEventEnd(e.target.value)} required />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Тип</label>
            <KindSelect value={eventKind} onChange={setEventKind} />
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={eventShared} onChange={(e) => setEventShared(e.target.checked)} />
            <span className="text-sm">Общее событие</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={eventShowCountdown}
              onChange={(e) => setEventShowCountdown(e.target.checked)}
            />
            <span className="text-sm">Отображать обратный отсчёт</span>
          </label>
          <div>
            <div className="text-sm font-medium mb-1">Фон дня</div>
            {dayBgFile ? (
              <div className="flex items-center gap-2 text-sm theme-bg rounded-btn px-2 py-1.5">
                <span className="flex-1 min-w-0 truncate">{dayBgFile.name}</span>
                <span className="text-xs theme-muted flex-shrink-0">{formatFileSize(dayBgFile.size)}</span>
                <button
                  type="button"
                  onClick={() => setDayBgFile(null)}
                  className="text-danger text-xs flex-shrink-0"
                  aria-label="Убрать фон дня"
                >
                  ×
                </button>
              </div>
            ) : (
              <label className="btn-secondary text-sm cursor-pointer inline-flex items-center">
                + Картинка на день
                <input
                  type="file"
                  accept={DAY_BG_ACCEPT}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      if (f.size > DAY_BG_MAX_SIZE) {
                        toast('Картинка больше 10 МБ');
                      } else {
                        setDayBgFile(f);
                      }
                    }
                    e.target.value = '';
                  }}
                />
              </label>
            )}
            <div className="text-xs theme-muted mt-1">
              {dayBgHint(eventDaySpan(eventStart, eventEnd).days)}
            </div>
          </div>
          <div>
            <div className="text-sm font-medium mb-1">Файлы</div>
            {pendingFiles.length > 0 && (
              <div className="space-y-1 mb-2">
                {pendingFiles.map((f, i) => (
                  <div key={`${f.name}-${i}`} className="flex items-center gap-2 text-sm theme-bg rounded-btn px-2 py-1.5">
                    <span className="flex-1 min-w-0 truncate">{f.name}</span>
                    <span className="text-xs theme-muted flex-shrink-0">{formatFileSize(f.size)}</span>
                    <button
                      type="button"
                      onClick={() => setPendingFiles((files) => files.filter((_, j) => j !== i))}
                      className="text-danger text-xs flex-shrink-0"
                      aria-label="Убрать файл"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
            <label className="btn-secondary text-sm cursor-pointer inline-flex items-center">
              + Прикрепить файл
              <input
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  const list = Array.from(e.target.files ?? []);
                  const ok = list.filter((f) => {
                    if (f.size > ATTACHMENT_MAX_SIZE) {
                      toast(`Файл «${f.name}» больше 25 МБ`);
                      return false;
                    }
                    return true;
                  });
                  setPendingFiles((files) => [...files, ...ok]);
                  e.target.value = '';
                }}
              />
            </label>
            <div className="text-xs theme-muted mt-1">до 25 МБ</div>
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={() => setShowEventForm(false)} className="btn-secondary flex-1">
              Отмена
            </button>
            <button type="submit" className="btn-primary flex-1">
              Создать
            </button>
          </div>
        </form>
          </div>
        </div>
      )}
    </div>
  );
}
