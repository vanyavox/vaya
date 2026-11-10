import { useEffect, useRef, useState } from 'react';

export function SelectDropdown({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  options: Record<string, string>;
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
        <span className="truncate">{options[value] ?? value}</span>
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
          {Object.entries(options).map(([k, v]) => (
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
