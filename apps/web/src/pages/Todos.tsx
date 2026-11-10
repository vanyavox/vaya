import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../shared/api-client';
import { useToast } from '../app/ToastProvider';
import { useAuth } from '../app/AuthContext';
import { BooomSheet } from '../app/BooomSheet';

function UserAvatar({
  src,
  name,
  className = 'w-10 h-10',
}: {
  src?: string | null;
  name?: string | null;
  className?: string;
}) {
  return src ? (
    <img src={src} alt={name ?? ''} className={`${className} rounded-full object-cover flex-shrink-0`} />
  ) : (
    <div
      className={`${className} rounded-full bg-primary/20 flex items-center justify-center text-primary font-medium flex-shrink-0`}
    >
      {name?.[0]?.toUpperCase() ?? '?'}
    </div>
  );
}

const CATEGORY_LABELS: Record<string, string> = {
  CLEANING: 'Уборка',
  COOKING: 'Готовка',
  SHOPPING: 'Покупки',
  REPAIRS: 'Ремонт',
  DOCS: 'Документы',
  PET: 'Питомцы',
  FINANCE: 'Финансы',
  OTHER: 'Другое',
};

function CategoryDropdown({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [flip, setFlip] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const toggle = () => {
    if (!open && triggerRef.current) {
      // Flip upward when the panel would overflow the viewport bottom
      const r = triggerRef.current.getBoundingClientRect();
      const needed = 240;
      setFlip(window.innerHeight - r.bottom < needed && r.top > needed);
    }
    setOpen((o) => !o);
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        ref={triggerRef}
        onClick={toggle}
        className="input flex items-center justify-between gap-2 text-left"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="truncate">{CATEGORY_LABELS[value] ?? value}</span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          className={`flex-shrink-0 fill-current theme-muted transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        >
          <path d="M2.5 4.5 6 8l3.5-3.5" />
        </svg>
      </button>
      {open && (
        <ul
          role="listbox"
          className={`absolute z-30 w-full rounded-card border theme-border theme-surface shadow-lg py-1 max-h-56 overflow-y-auto ${
            flip ? 'bottom-full mb-1' : 'top-full mt-1'
          }`}
        >
          {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
            <li key={k}>
              <button
                type="button"
                role="option"
                aria-selected={value === k}
                onClick={() => {
                  onChange(k);
                  setOpen(false);
                }}
                className={`w-full text-left px-3 py-2 text-sm transition-colors ${
                  value === k ? 'bg-primary/10 text-primary font-medium' : 'theme-hover'
                }`}
              >
                {v}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TaskActionsMenu({
  onEdit,
  onDelete,
  dimmed,
}: {
  onEdit: () => void;
  onDelete: () => void;
  dimmed?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="absolute top-2 right-2 z-10">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`theme-muted theme-hover rounded-btn p-1.5 ${dimmed ? 'opacity-60' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Действия с задачей"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <circle cx="8" cy="3" r="1.5" />
          <circle cx="8" cy="8" r="1.5" />
          <circle cx="8" cy="13" r="1.5" />
        </svg>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div
            role="menu"
            className="absolute right-0 top-full mt-1 z-20 theme-surface border theme-border rounded-btn shadow-lg py-1 min-w-[160px]"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onEdit();
              }}
              className="w-full text-left px-3 py-2 text-sm theme-hover"
            >
              Редактировать
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onDelete();
              }}
              className="w-full text-left px-3 py-2 text-sm text-danger theme-hover"
            >
              Удалить
            </button>
          </div>
        </>
      )}
    </div>
  );
}

const STATUS_LABELS: Record<string, string> = {
  TODO: 'Ожидает',
  IN_PROGRESS: 'В работе',
  DONE: 'Выполнено',
  CANCELLED: 'Отменено',
};

const STATUS_BADGE: Record<string, string> = {
  TODO: 'badge-warning',
  IN_PROGRESS: 'badge-primary',
  DONE: 'badge-success',
  CANCELLED: 'badge-neutral',
};

const toDateInputValue = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const isDimmed = (task: { status: string }) => task.status === 'DONE' || task.status === 'CANCELLED';

export function Todos() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const assignee = searchParams.get('assignee') ?? 'all';
  const status = searchParams.get('status') ?? 'all';
  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('OTHER');
  const [dueDate, setDueDate] = useState('');
  const [assigneeChoice, setAssigneeChoice] = useState<'me' | 'partner' | 'both'>('me');
  const [statusMenuId, setStatusMenuId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const updateParam = (key: string, value: string, dropValue = 'all') => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === dropValue) next.delete(key);
    else next.set(key, value);
    setSearchParams(next, { replace: true });
  };

  const { data: couple } = useQuery({
    queryKey: ['couple'],
    queryFn: () => api.get<any>('/couple').catch(() => null),
    retry: false,
  });

  const partner = couple?.members?.find((m: any) => m.userId !== user?.id);

  const { data: tasks, isLoading } = useQuery({
    queryKey: ['tasks', assignee, status, search],
    queryFn: () => {
      const params = new URLSearchParams();
      if (assignee !== 'all') params.set('assignee', assignee);
      if (status !== 'all') params.set('status', status);
      if (search) params.set('q', search);
      return api.get<any[]>(`/tasks?${params}`);
    },
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
  };

  const openCreate = () => {
    setStatusMenuId(null);
    setEditingId(null);
    setTitle('');
    setCategory('OTHER');
    setDueDate('');
    setAssigneeChoice('me');
    setShowForm(true);
  };

  const openEdit = (task: any) => {
    setStatusMenuId(null);
    setEditingId(task.id);
    setTitle(task.title);
    setCategory(task.category ?? 'OTHER');
    setDueDate(toDateInputValue(task.dueDate));
    setAssigneeChoice(task.assigneeId === user?.id ? 'me' : task.assigneeId ? 'partner' : 'both');
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const assigneeId =
        assigneeChoice === 'me' ? user?.id : assigneeChoice === 'partner' ? partner?.userId : undefined;

      if (editingId) {
        await api.patch(`/tasks/${editingId}`, {
          title,
          category,
          assigneeId: assigneeId ?? null,
          dueDate: dueDate ? new Date(dueDate).toISOString() : null,
        });
      } else {
        await api.post('/tasks', {
          title,
          category,
          assigneeId,
          dueDate: dueDate ? new Date(dueDate).toISOString() : undefined,
        });
      }
      invalidate();
      closeForm();
    } catch (err: any) {
      toast(err.message ?? 'Ошибка');
    }
  };

  const handleComplete = async (id: string) => {
    try {
      await api.post(`/tasks/${id}/complete`);
      invalidate();
    } catch (err: any) {
      toast(err.message ?? 'Ошибка');
    }
  };

  const handleReopen = async (id: string) => {
    try {
      await api.post(`/tasks/${id}/reopen`);
      invalidate();
    } catch (err: any) {
      toast(err.message ?? 'Ошибка');
    }
  };

  const handleToggleDone = async (task: { id: string; status: string }) => {
    if (task.status === 'DONE') {
      await handleReopen(task.id);
    } else {
      await handleComplete(task.id);
    }
  };

  const openDelete = (task: { id: string; title: string }) => {
    setStatusMenuId(null);
    setDeleteTarget({ id: task.id, title: task.title });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/tasks/${deleteTarget.id}`);
      setDeleteTarget(null);
      invalidate();
    } catch (err: any) {
      setDeleteTarget(null);
      toast(err.message ?? 'Ошибка');
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    setStatusMenuId(null);
    if (status === 'DONE') {
      await handleComplete(id);
      return;
    }
    if (status === 'TODO') {
      await handleReopen(id);
      return;
    }
    try {
      await api.patch(`/tasks/${id}`, { status });
      invalidate();
    } catch (err: any) {
      toast(err.message ?? 'Ошибка');
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl sm:text-2xl font-bold">Дела</h1>
        <button onClick={openCreate} className="btn-primary text-sm sm:text-base">
          + Новая задача
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <div className="flex gap-1">
          {[
            { value: 'all', label: 'Все' },
            { value: 'me', label: 'Мои' },
            { value: 'partner', label: 'Партнёра' },
            { value: 'unassigned', label: 'Для двоих' },
          ].map((s) => (
            <button
              key={s.value}
              onClick={() => updateParam('assignee', s.value)}
              className={`px-3 py-1.5 rounded-btn text-sm ${
                assignee === s.value ? 'bg-primary text-white' : 'theme-surface border theme-border theme-muted'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <select
          className="input w-auto"
          value={status}
          onChange={(e) => updateParam('status', e.target.value)}
        >
          <option value="all">Все статусы</option>
          <option value="TODO">Ожидает</option>
          <option value="IN_PROGRESS">В работе</option>
          <option value="DONE">Выполнено</option>
          <option value="CANCELLED">Отменено</option>
        </select>

        <input
          type="text"
          className="input w-auto flex-1 min-w-[200px]"
          placeholder="Поиск..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Task list */}
      {isLoading ? (
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      ) : tasks?.length ? (
        <div className="space-y-2">
          {tasks.map((task: any) => (
            <div
              key={task.id}
              className="card relative pr-12 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4 py-3"
            >
              <div className={`flex items-start gap-3 flex-1 min-w-0 ${isDimmed(task) ? 'opacity-60' : ''}`}>
                <label className="flex items-center cursor-pointer pt-0.5 flex-shrink-0">
                  <input
                    type="checkbox"
                    checked={task.status === 'DONE'}
                    onChange={() => handleToggleDone(task)}
                    className="sr-only peer"
                  />
                  <span
                    className={`check-box peer-focus-visible:ring-2 peer-focus-visible:ring-primary/50 ${
                      task.status === 'DONE' ? 'check-box-done' : ''
                    }`}
                  >
                    {task.status === 'DONE' && '✓'}
                  </span>
                </label>

                <div className="flex-1 min-w-0">
                  <div className={`font-medium break-words ${task.status === 'DONE' ? 'line-through' : ''}`}>
                    {task.title}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs theme-muted mt-1">
                    {task.dueDate && (
                      <span>Срок: {new Date(task.dueDate).toLocaleDateString('ru-RU')}</span>
                    )}
                    {task.assigneeId === user?.id && <span>• Моя</span>}
                    {task.assigneeId && task.assigneeId !== user?.id && <span>• {partner?.name ?? 'Партнёр'}</span>}
                    {!task.assigneeId && <span>• Для двоих</span>}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap ml-8 sm:ml-0">
                <span className={`badge badge-neutral ${isDimmed(task) ? 'opacity-60' : ''}`}>
                  {CATEGORY_LABELS[task.category] ?? task.category}
                </span>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setStatusMenuId(statusMenuId === task.id ? null : task.id)}
                    className={`badge cursor-pointer ${STATUS_BADGE[task.status] ?? 'badge-neutral'} ${
                      isDimmed(task) ? 'opacity-60' : ''
                    }`}
                    title="Изменить статус"
                  >
                    {STATUS_LABELS[task.status] ?? task.status}
                    <span className="ml-1 opacity-60">▾</span>
                  </button>
                  {statusMenuId === task.id && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setStatusMenuId(null)} />
                      <div className="absolute left-0 top-full mt-1 z-20 theme-surface border theme-border rounded-btn shadow-lg py-1 min-w-[150px]">
                        {Object.entries(STATUS_LABELS).map(([value, label]) => (
                          <button
                            key={value}
                            type="button"
                            onClick={() => handleStatusChange(task.id, value)}
                            className={`w-full text-left px-3 py-2 text-sm theme-hover ${
                              task.status === value ? 'text-primary font-medium' : ''
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>

              <TaskActionsMenu
                onEdit={() => openEdit(task)}
                onDelete={() => openDelete(task)}
                dimmed={isDimmed(task)}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="card border-dashed text-center py-12">
          <p className="theme-muted">Задач нет</p>
        </div>
      )}

      {/* Create form: BottomSheet on mobile, modal on desktop */}
      <BooomSheet open={showForm} onClose={closeForm}>
        <h2 className="text-lg font-semibold mb-4">{editingId ? 'Редактировать задачу' : 'Новая задача'}</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Название</label>
            <input type="text" className="input" value={title} onChange={(e) => setTitle(e.target.value)} required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-2">Исполнитель</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { value: 'me' as const, label: 'Моя' },
                { value: 'partner' as const, label: 'Партнёра' },
                { value: 'both' as const, label: 'Для двоих' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setAssigneeChoice(opt.value)}
                  className={`flex flex-col items-center gap-1.5 p-2.5 rounded-btn border-2 text-xs sm:text-sm transition-colors ${
                    assigneeChoice === opt.value
                      ? 'border-primary bg-primary/5 text-primary'
                      : 'theme-border theme-muted hover:border-primary/50'
                  }`}
                >
                  {opt.value === 'both' ? (
                    <span className="flex -space-x-2">
                      <UserAvatar src={user?.avatarUrl} name={user?.name} className="w-8 h-8" />
                      <UserAvatar
                        src={partner?.avatarUrl}
                        name={partner?.name ?? 'П'}
                        className="w-8 h-8 ring-2 ring-[var(--t-surface)]"
                      />
                    </span>
                  ) : opt.value === 'me' ? (
                    <UserAvatar src={user?.avatarUrl} name={user?.name} className="w-8 h-8" />
                  ) : (
                    <UserAvatar
                      src={partner?.avatarUrl}
                      name={partner?.name ?? 'П'}
                      className="w-8 h-8"
                    />
                  )}
                  <span className="font-medium">{opt.label}</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Категория</label>
            <CategoryDropdown value={category} onChange={setCategory} />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Срок</label>
            <div className="min-w-0 w-full overflow-hidden">
              <input
                type="date"
                className="input min-w-0 w-full"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={closeForm} className="btn-secondary flex-1">
              Отмена
            </button>
            <button type="submit" className="btn-primary flex-1">
              {editingId ? 'Сохранить' : 'Создать'}
            </button>
          </div>
        </form>
      </BooomSheet>
      {showForm && (
        <div
          className="hidden lg:flex fixed inset-0 overlay items-center justify-center z-50"
          onClick={closeForm}
        >
          <div className="theme-surface rounded-card p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold mb-4">{editingId ? 'Редактировать задачу' : 'Новая задача'}</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Название</label>
                <input type="text" className="input" value={title} onChange={(e) => setTitle(e.target.value)} required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">Исполнитель</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { value: 'me' as const, label: 'Моя' },
                    { value: 'partner' as const, label: 'Партнёра' },
                    { value: 'both' as const, label: 'Для двоих' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setAssigneeChoice(opt.value)}
                      className={`flex flex-col items-center gap-1.5 p-2.5 rounded-btn border-2 text-sm transition-colors ${
                        assigneeChoice === opt.value
                          ? 'border-primary bg-primary/5 text-primary'
                          : 'theme-border theme-muted hover:border-primary/50'
                      }`}
                    >
                      {opt.value === 'both' ? (
                        <span className="flex -space-x-2">
                          <UserAvatar src={user?.avatarUrl} name={user?.name} className="w-8 h-8" />
                          <UserAvatar
                            src={partner?.avatarUrl}
                            name={partner?.name ?? 'П'}
                            className="w-8 h-8 ring-2 ring-[var(--t-surface)]"
                          />
                        </span>
                      ) : opt.value === 'me' ? (
                        <UserAvatar src={user?.avatarUrl} name={user?.name} className="w-8 h-8" />
                      ) : (
                        <UserAvatar
                          src={partner?.avatarUrl}
                          name={partner?.name ?? 'П'}
                          className="w-8 h-8"
                        />
                      )}
                      <span className="font-medium">{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Категория</label>
                <CategoryDropdown value={category} onChange={setCategory} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Срок</label>
                <div className="min-w-0 w-full overflow-hidden">
                  <input
                    type="date"
                    className="input min-w-0 w-full"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex gap-3">
                <button type="button" onClick={closeForm} className="btn-secondary flex-1">
                  Отмена
                </button>
                <button type="submit" className="btn-primary flex-1">
                  {editingId ? 'Сохранить' : 'Создать'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete confirm modal */}
      {deleteTarget && (
        <div className="fixed inset-0 overlay flex items-center justify-center z-50 p-4">
          <div
            className="theme-surface rounded-card p-6 w-full max-w-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-task-title"
          >
            <h2 id="delete-task-title" className="text-lg font-semibold mb-2">
              Удалить задачу?
            </h2>
            <p className="theme-muted text-sm mb-6">
              «{deleteTarget.title}» будет удалена безвозвратно.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="btn-secondary flex-1"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="btn-danger flex-1"
              >
                Удалить
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
