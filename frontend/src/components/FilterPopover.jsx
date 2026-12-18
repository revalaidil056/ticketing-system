import { useEffect, useRef, useState } from 'react';
import { Check, Filter, RotateCcw, X } from './Icons';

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
      className="btn-secondary px-3"
    >
      <Filter size={16} />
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
        <button type="button" aria-label="Tutup filter" onClick={() => setOpen(false)} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#07213E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA83B]"><X size={16} /></button>
      </div>
      <div className="grid max-h-[min(65vh,480px)] grid-cols-1 gap-4 overflow-y-auto sm:grid-cols-2 sm:items-end">{children}</div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
        {activeCount > 0
          ? <button type="button" onClick={onReset} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-[#07213E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA83B]"><RotateCcw size={14} />Reset filter</button>
          : <span />}
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => setOpen(false)} className="btn-secondary"><X size={16} />Tutup</button>
          <button type="button" onClick={() => setOpen(false)} className="btn-brand"><Check size={16} />Terapkan</button>
        </div>
      </div>
    </section>}
  </div>;
}
