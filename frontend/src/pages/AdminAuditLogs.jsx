import { useCallback, useEffect, useState } from 'react';
import api, { getErrorMessage } from '../api';
import FilterPopover from '../components/FilterPopover';

const initialFilters = { action: '', entity: '', search: '', date_from: '', date_to: '' };

export default function AdminAuditLogs() {
  const [filters, setFilters] = useState(initialFilters);
  const [logs, setLogs] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 0 });
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/admin/audit-logs', { params: { ...filters, page, limit: 25 } });
      setLogs(data.data); setPagination(data.pagination); setError('');
    } catch (err) { setError(getErrorMessage(err)); }
  }, [filters, page]);
  useEffect(() => { load(); }, [load]);
  const change = (key, value) => { setFilters((state) => ({ ...state, [key]: value })); setPage(1); };
  const reset = () => { setFilters(initialFilters); setPage(1); };
  const activeCount = Object.values(filters).filter(Boolean).length;
  return <div>
    <div className="mb-6"><p className="text-sm text-slate-500">Sistem</p><h1 className="page-title">Audit Log</h1><p className="mt-1 text-sm text-slate-500">Riwayat perubahan administrasi. Data bersifat read-only.</p></div>
    {error && <div className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
    <section className="surface-card">
      <div className="mb-5 flex items-center gap-3"><input className="field-input !mt-0 max-w-sm flex-1" aria-label="Cari audit log" placeholder="Cari actor, aksi, entity..." value={filters.search} onChange={(e) => change('search', e.target.value)} />
        <FilterPopover activeCount={activeCount} onReset={reset}>
          <label className="filter-field-label">Action<input className="field-input !mt-0" value={filters.action} onChange={(e) => change('action', e.target.value)} /></label>
          <label className="filter-field-label">Entity<input className="field-input !mt-0" value={filters.entity} onChange={(e) => change('entity', e.target.value)} /></label>
          <label className="filter-field-label">Dari tanggal<input className="field-input !mt-0" type="date" value={filters.date_from} onChange={(e) => change('date_from', e.target.value)} /></label>
          <label className="filter-field-label">Sampai tanggal<input className="field-input !mt-0" type="date" value={filters.date_to} onChange={(e) => change('date_to', e.target.value)} /></label>
        </FilterPopover>
      </div>
      <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead><tr className="border-b border-slate-100 text-xs uppercase text-slate-400"><th className="pb-3">Waktu</th><th className="pb-3">Actor</th><th className="pb-3">Action</th><th className="pb-3">Entity</th><th className="pb-3">Detail</th></tr></thead><tbody>
        {logs.map((log) => <tr key={log.id} className="border-b border-slate-50 align-top last:border-0"><td className="whitespace-nowrap py-4 text-slate-500">{new Date(log.created_at).toLocaleString('id-ID')}</td><td className="py-4"><p className="font-medium text-ink">{log.actor_name || 'Sistem'}</p><p className="text-xs text-slate-400">{log.actor_email || ''}</p></td><td className="py-4 font-medium text-ink">{log.action}</td><td className="py-4 text-slate-600">{log.entity_type}{log.entity_id ? ` · ${log.entity_id}` : ''}</td><td className="max-w-sm py-4"><pre className="whitespace-pre-wrap break-words text-xs text-slate-500">{JSON.stringify(log.details)}</pre></td></tr>)}
      </tbody></table></div>
      {!logs.length && <p className="py-8 text-center text-sm text-slate-400">Tidak ada log yang cocok.</p>}
      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4"><p className="text-sm text-slate-500">{pagination.total} catatan · Halaman {page} dari {Math.max(pagination.totalPages, 1)}</p><div className="flex gap-2"><button className="secondary-button !py-2" disabled={page <= 1} onClick={() => setPage(page - 1)}>Sebelumnya</button><button className="secondary-button !py-2" disabled={page >= pagination.totalPages} onClick={() => setPage(page + 1)}>Berikutnya</button></div></div>
    </section>
  </div>;
}
