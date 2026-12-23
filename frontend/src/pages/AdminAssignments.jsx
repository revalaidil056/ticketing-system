import { useCallback, useEffect, useMemo, useState } from 'react';
import api, { getErrorMessage } from '../api';
import FilterPopover from '../components/FilterPopover';
import { Check, Copy, ExternalLink, Loader2, Save, Search } from '../components/Icons';

const normalizePhone = (value) => {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  return digits;
};

export default function AdminAssignments() {
  const [tab, setTab] = useState('unassigned');
  const [tickets, setTickets] = useState([]);
  const [workload, setWorkload] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [filters, setFilters] = useState({ status: '', priority: '', search: '', technician_id: '' });
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkTechnician, setBulkTechnician] = useState('');
  const [rowTechnicians, setRowTechnicians] = useState({});
  const [notes, setNotes] = useState({});
  const [unassignedCount, setUnassignedCount] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [assignments, techs] = await Promise.all([
        api.get('/admin/assignments', { params: { assignment: tab, ...filters } }),
        api.get('/admin/technicians', { params: { active_only: true } })
      ]);
      setTickets(assignments.data.data);
      setWorkload(assignments.data.workload);
      setUnassignedCount(assignments.data.unassignedCount);
      setTechnicians(techs.data.data);
      setSelectedIds([]);
      setError('');
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setLoading(false); }
  }, [tab, filters]);
  useEffect(() => { load(); }, [load]);

  const resetFilters = () => setFilters({ status: '', priority: '', search: '', technician_id: '' });
  const activeCount = Object.values(filters).filter(Boolean).length;
  const toggleSelected = (id) => setSelectedIds((ids) => ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]);
  const selectVisible = (checked) => setSelectedIds(checked ? tickets.map((ticket) => ticket.id) : []);
  const assignOne = async (ticket) => {
    setBusy(true); setError(''); setNotice('');
    try {
      await api.patch(`/admin/assignments/${ticket.id}/assign`, {
        technician_id: rowTechnicians[ticket.id] ?? ticket.assigned_technician_id ?? null,
        dispatch_note: notes[ticket.id] || ''
      });
      setNotice(`PIC tiket ${ticket.ticket_number} diperbarui.`);
      await load();
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setBusy(false); }
  };
  const bulkAssign = async () => {
    if (!selectedIds.length || !bulkTechnician) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const { data } = await api.post('/admin/assignments/bulk-assign', { ticket_ids: selectedIds, technician_id: bulkTechnician });
      setNotice(`${data.data.assigned_count} tiket ditugaskan kepada ${data.data.technician}.`);
      await load();
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setBusy(false); }
  };
  const copyInfo = async (ticket) => {
    const tech = technicians.find((item) => String(item.id) === String(rowTechnicians[ticket.id] || ticket.assigned_technician_id));
    const text = `Helpdesk Pusdatin Kemenimipas\nTiket: ${ticket.ticket_number}\nSubjek: ${ticket.subject}\nPrioritas: ${ticket.priority}\nStatus: ${ticket.status}\nPIC: ${tech?.name || ticket.assigned_name || 'Belum ditugaskan'}`;
    try { await navigator.clipboard.writeText(text); setNotice('Info tugas disalin.'); }
    catch { setError('Gagal menyalin info tugas. Periksa izin clipboard browser.'); }
  };
  const visibleTickets = useMemo(() => tickets, [tickets]);

  return <div>
    <div className="mb-6"><h1 className="page-title">Pembagian Tugas PIC</h1><p className="mt-1 text-sm text-slate-600">Atur penanggung jawab untuk tiket aktif yang sudah divalidasi.</p></div>
    {error && <div role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
    {notice && <div className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
    <section className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {workload.map((tech) => <button key={tech.id} type="button" onClick={() => { setTab('assigned'); setFilters((current) => ({ ...current, technician_id: String(tech.id) })); }} className="surface-card text-left transition hover:border-brand/30">
        <p className="font-semibold text-ink">{tech.name}</p><p className="num-tabular mt-1 text-sm text-slate-600">{tech.active_count} aktif · {tech.open_count} Open · {tech.in_progress_count} In Progress</p><p className="num-tabular mt-1 text-xs font-medium text-red-700">{tech.overdue_count} melewati SLA</p>
      </button>)}
      {!workload.length && <div className="surface-card text-sm text-slate-500">Belum ada teknisi aktif. Tambahkan teknisi di menu Teknisi / PIC.</div>}
    </section>
    <section className="surface-card">
      <div className="mb-4 flex flex-wrap items-center gap-2" role="tablist" aria-label="Status penugasan">
        {[['unassigned', `Belum Ditugaskan (${unassignedCount})`], ['assigned', 'Sudah Ditugaskan'], ['all', 'Semua Aktif']].map(([value, label]) => <button key={value} role="tab" aria-selected={tab === value} onClick={() => setTab(value)} className={`num-tabular inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA83B] ${tab === value ? 'bg-[#07213E] text-white' : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'}`}>{label}</button>)}
      </div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="relative max-w-sm flex-1">
          <label htmlFor="assignment-search" className="field-label mb-1.5">Cari Tiket</label>
          <div className="relative"><Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input id="assignment-search" className="field-input !mt-0 pl-9" placeholder="Cari nomor atau subjek..." value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value })} /></div>
        </div>
        <FilterPopover activeCount={activeCount} onReset={resetFilters}>
          <label className="filter-field-label">Status<select className="field-input !mt-0" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}><option value="">Semua status aktif</option><option>Open</option><option>In Progress</option></select></label>
          <label className="filter-field-label">Prioritas<select className="field-input !mt-0" value={filters.priority} onChange={(e) => setFilters({ ...filters, priority: e.target.value })}><option value="">Semua prioritas</option>{['Low', 'Medium', 'High', 'Critical'].map((value) => <option key={value}>{value}</option>)}</select></label>
          <label className="filter-field-label sm:col-span-2">Teknisi<select className="field-input !mt-0" value={filters.technician_id} onChange={(e) => setFilters({ ...filters, technician_id: e.target.value })}><option value="">Semua teknisi</option>{technicians.map((tech) => <option key={tech.id} value={tech.id}>{tech.name}</option>)}</select></label>
        </FilterPopover>
      </div>
      {selectedIds.length > 0 && <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-brand/15 bg-brand-tint p-3">
        <span className="num-tabular text-sm font-semibold text-brand">{selectedIds.length} tiket dipilih</span>
        <label className="field-label text-xs">Teknisi untuk tugas terpilih<select aria-label="Teknisi untuk bulk assign" className="field-input !mt-1 max-w-xs" value={bulkTechnician} onChange={(e) => setBulkTechnician(e.target.value)}><option value="">Pilih teknisi</option>{technicians.map((tech) => <option key={tech.id} value={tech.id}>{tech.name}</option>)}</select></label>
        <button disabled={busy || !bulkTechnician} onClick={bulkAssign} className="primary-button">{busy ? <Loader2 size={16} /> : <Check size={16} />}Bulk Assign</button>
      </div>}
      <div className="overflow-x-auto"><table className="w-full min-w-[1050px] text-left text-sm">
        <thead><tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500"><th className="py-2.5 pl-3 pr-3"><input type="checkbox" aria-label="Pilih semua tiket terlihat" checked={tickets.length > 0 && selectedIds.length === tickets.length} onChange={(e) => selectVisible(e.target.checked)} /></th><th className="py-2.5 pr-4">Tiket</th><th className="py-2.5 pr-4">Pemohon</th><th className="py-2.5 pr-4">Status / Prioritas</th><th className="py-2.5 pr-4">PIC</th><th className="py-2.5 pr-4">Catatan dispatch</th><th className="py-2.5 pr-3">Aksi</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{visibleTickets.map((ticket) => {
          const technician = technicians.find((item) => String(item.id) === String(rowTechnicians[ticket.id] || ticket.assigned_technician_id));
          const wa = technician?.phone_wa ? `https://wa.me/${normalizePhone(technician.phone_wa)}?text=${encodeURIComponent(`Tiket ${ticket.ticket_number}: ${ticket.subject}`)}` : '';
          return <tr key={ticket.id} className="align-top transition hover:bg-slate-50/70">
            <td className="py-4 pl-3 pr-3"><input type="checkbox" aria-label={`Pilih ${ticket.ticket_number}`} checked={selectedIds.includes(ticket.id)} onChange={() => toggleSelected(ticket.id)} /></td>
            <td className="py-4 pr-4"><p className="code-ticket text-brand">{ticket.ticket_number}</p><p className="mt-1 max-w-56 text-xs text-slate-600">{ticket.subject}</p></td>
            <td className="py-4 pr-4 text-slate-700">{ticket.creator_name || ticket.reporter_name || 'Tidak tersedia'}</td>
            <td className="py-4 pr-4"><p className="font-medium text-ink">{ticket.status}</p><p className="mt-1 text-xs text-slate-500">{ticket.priority}{ticket.overdue && <span className="ml-1 font-semibold text-red-700">· SLA lewat</span>}</p></td>
            <td className="py-4 pr-4"><label className="field-label text-xs">PIC<select aria-label={`PIC ${ticket.ticket_number}`} className="field-input !mt-1 min-w-44" value={rowTechnicians[ticket.id] ?? ticket.assigned_technician_id ?? ''} onChange={(e) => setRowTechnicians({ ...rowTechnicians, [ticket.id]: e.target.value })}><option value="">Belum ditugaskan</option>{technicians.map((tech) => <option key={tech.id} value={tech.id}>{tech.name}</option>)}</select></label></td>
            <td className="py-4 pr-4"><label className="field-label text-xs">Catatan<input className="field-input !mt-1" aria-label={`Catatan untuk ${ticket.ticket_number}`} placeholder="Opsional" value={notes[ticket.id] || ''} onChange={(e) => setNotes({ ...notes, [ticket.id]: e.target.value })} /></label></td>
            <td className="py-4"><div className="flex flex-wrap gap-2"><button disabled={busy} onClick={() => assignOne(ticket)} className="primary-button !h-11 !px-3 text-xs"><Save size={14} aria-hidden="true" />Simpan PIC</button><button onClick={() => copyInfo(ticket)} className="secondary-button !h-11 !px-3 text-xs"><Copy size={14} aria-hidden="true" />Salin Info Tugas</button>{wa && <a href={wa} target="_blank" rel="noreferrer" className="secondary-button !h-11 !px-3 text-xs"><ExternalLink size={14} aria-hidden="true" />Kirim via WA</a>}</div></td>
          </tr>;
        })}</tbody>
      </table></div>
      {loading && <p className="py-10 text-center text-sm text-slate-600">Memuat tiket...</p>}
      {!loading && !tickets.length && <p className="py-10 text-center text-sm text-slate-600">Tidak ada tiket yang cocok.</p>}
    </section>
  </div>;
}
