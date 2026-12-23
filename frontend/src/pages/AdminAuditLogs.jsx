import { useCallback, useEffect, useState } from 'react';
import api, { getErrorMessage } from '../api';
import FilterPopover from '../components/FilterPopover';
import { ArrowLeft, ArrowRight, Search } from '../components/Icons';

const initialFilters = { action: '', entity: '', search: '', date_from: '', date_to: '' };

export default function AdminAuditLogs() {
  const [filters, setFilters] = useState(initialFilters);
  const [logs, setLogs] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 0 });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/audit-logs', { params: { ...filters, page, limit: 25 } });
      setLogs(data.data); setPagination(data.pagination); setError('');
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setLoading(false); }
  }, [filters, page]);
  useEffect(() => { load(); }, [load]);
  const change = (key, value) => { setFilters((state) => ({ ...state, [key]: value })); setPage(1); };
  const reset = () => { setFilters(initialFilters); setPage(1); };
  const activeCount = Object.values(filters).filter(Boolean).length;
  return <div>
    <div className="mb-6"><h1 className="page-title">Audit Log</h1><p className="mt-1 text-sm text-slate-600">Riwayat perubahan administrasi. Data hanya dapat dibaca.</p></div>
    {error && <div role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
    <section className="surface-card">
      <div className="mb-5 flex items-center gap-3">
        <div className="max-w-sm flex-1">
          <label htmlFor="audit-search" className="field-label mb-1.5">Cari Audit Log</label>
          <div className="relative"><Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input id="audit-search" className="field-input !mt-0 pl-9" placeholder="Cari pelaku, aksi, entitas..." value={filters.search} onChange={(e) => change('search', e.target.value)} /></div>
        </div>
        <FilterPopover activeCount={activeCount} onReset={reset}>
          <label className="filter-field-label">Action<input className="field-input !mt-0" value={filters.action} onChange={(e) => change('action', e.target.value)} /></label>
          <label className="filter-field-label">Entity<input className="field-input !mt-0" value={filters.entity} onChange={(e) => change('entity', e.target.value)} /></label>
          <label className="filter-field-label">Dari tanggal<input className="field-input !mt-0" type="date" value={filters.date_from} onChange={(e) => change('date_from', e.target.value)} /></label>
          <label className="filter-field-label">Sampai tanggal<input className="field-input !mt-0" type="date" value={filters.date_to} onChange={(e) => change('date_to', e.target.value)} /></label>
        </FilterPopover>
      </div>
      <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead><tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500"><th className="py-2.5 pl-3 pr-4">Waktu</th><th className="py-2.5 pr-4">Actor</th><th className="py-2.5 pr-4">Action</th><th className="py-2.5 pr-4">Entity</th><th className="py-2.5 pr-3">Detail</th></tr></thead><tbody className="divide-y divide-slate-100">
        {logs.map((log) => <tr key={log.id} className="align-top transition hover:bg-slate-50/70"><td className="num-tabular whitespace-nowrap py-4 pl-3 pr-4 text-slate-600">{new Date(log.created_at).toLocaleString('id-ID')}</td><td className="py-4 pr-4"><p className="font-medium text-ink">{log.actor_name || 'Sistem'}</p><p className="text-xs text-slate-500">{log.actor_email || ''}</p></td><td className="py-4 pr-4 font-mono text-xs font-semibold text-ink">{log.action}</td><td className="py-4 pr-4 text-slate-700">{log.entity_type}{log.entity_id ? ` · ${log.entity_id}` : ''}</td><td className="max-w-sm py-4"><pre className="whitespace-pre-wrap break-words font-mono text-xs text-slate-600">{JSON.stringify(log.details)}</pre></td></tr>)}
      </tbody></table></div>
      {loading && <p className="py-10 text-center text-sm text-slate-600">Memuat audit log...</p>}
      {!loading && !logs.length && <p className="py-10 text-center text-sm text-slate-600">Tidak ada log yang cocok.</p>}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4"><p className="num-tabular text-sm text-slate-600">{pagination.total} catatan · Halaman {page} dari {Math.max(pagination.totalPages, 1)}</p><div className="flex gap-2"><button className="secondary-button" disabled={page <= 1} onClick={() => setPage(page - 1)}><ArrowLeft size={15} />Sebelumnya</button><button className="secondary-button" disabled={page >= pagination.totalPages} onClick={() => setPage(page + 1)}>Berikutnya<ArrowRight size={15} /></button></div></div>
    </section>
  </div>;
}
