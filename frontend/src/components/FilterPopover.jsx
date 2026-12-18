import { useEffect, useRef, useState } from 'react';

export default function FilterPopover({ activeCount, onReset, children }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return <div ref={containerRef} className="relative shrink-0 overflow-visible">
    <button
      type="button"
      aria-expanded={open}
      aria-controls="filter-popover-panel"
      onClick={() => setOpen((value) => !value)}
      className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
    >
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4">
        <path d="M3 5h14M5.5 10h9M8 15h4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
      <span>Filter</span>
      {activeCount > 0 && <span className="num-tabular inline-flex min-w-5 items-center justify-center rounded-full bg-brand-tint px-1.5 py-0.5 text-xs font-bold leading-none text-brand">{activeCount}</span>}
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`}>
        <path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
    {open && <section
      id="filter-popover-panel"
      role="dialog"
      aria-label="Filter tiket"
      className="absolute right-0 top-full z-30 mt-2 w-[min(92vw,680px)] max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-4 shadow-xl sm:p-5"
    >
      <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
        <h2 className="text-sm font-bold text-ink">Filter tiket</h2>
        <button type="button" aria-label="Tutup filter" onClick={() => setOpen(false)} className="rounded-lg px-2 py-1 text-lg leading-none text-slate-400 hover:bg-slate-100 hover:text-ink">×</button>
      </div>
      <div className="grid max-h-[min(65vh,480px)] grid-cols-1 gap-4 overflow-y-auto sm:grid-cols-2 sm:items-end">{children}</div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
        {activeCount > 0
          ? <button type="button" onClick={onReset} className="text-sm font-semibold text-slate-500 hover:text-ink">Reset filter</button>
          : <span />}
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => setOpen(false)} className="secondary-button !h-10 !py-0">Tutup</button>
          <button type="button" onClick={() => setOpen(false)} className="primary-button !h-10 !py-0">Terapkan</button>
        </div>
      </div>
    </section>}
  </div>;
}
