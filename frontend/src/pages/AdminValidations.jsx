import { useCallback, useEffect, useRef, useState } from 'react';
import api, { getErrorMessage } from '../api';
import FilterPopover from '../components/FilterPopover';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Copy, Download, ExternalLink, Eye, GitMerge, Loader2, RefreshCw, Search, X, XCircle } from '../components/Icons';

const tabs = [
  ['pending', 'Menunggu Validasi'],
  ['approved', 'Sudah Divalidasi'],
  ['rejected', 'Ditolak'],
  ['merged', 'Digabung']
];
const rejectionTemplates = [
  ['Duplikat', 'Pengajuan merupakan duplikat dari tiket yang sudah tercatat.'],
  ['Data kurang lengkap', 'Mohon lengkapi data atau informasi yang diperlukan.'],
  ['Spam', 'Pengajuan tidak dapat diproses karena terindikasi sebagai spam.'],
  ['Salah kanal', 'Silakan gunakan kanal pengajuan yang sesuai.'],
  ['Lainnya', '']
];

export default function AdminValidations() {
  const [status, setStatus] = useState('pending');
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [pendingCount, setPendingCount] = useState(0);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [priority, setPriority] = useState('');
  const [ticketType, setTicketType] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [rejectionTemplate, setRejectionTemplate] = useState('Duplikat');
  const [reason, setReason] = useState(rejectionTemplates[0][1]);
  const [merging, setMerging] = useState(false);
  const [parentTickets, setParentTickets] = useState([]);
  const [parentId, setParentId] = useState('');
  const [parentSearch, setParentSearch] = useState('');
  const [mergeNote, setMergeNote] = useState('');
  const [confirmAll, setConfirmAll] = useState(false);
  const [result, setResult] = useState(null);
  const [outbox, setOutbox] = useState({ pending: 0, processing: 0, sent: 0, failed: 0, latestFailed: [] });
  const [outboxError, setOutboxError] = useState('');
  const selectAllRef = useRef(null);

  const filterValues = { search, category_id: categoryId, priority, ticket_type: ticketType, date_from: dateFrom, date_to: dateTo };
  const activeFilterCount = Object.values(filterValues).filter(Boolean).length;
  const pageCount = Math.max(1, Math.ceil(total / limit));
  const pageIds = items.map((item) => item.id);
  const selectedOnPage = pageIds.filter((id) => selectedIds.includes(id)).length;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/ticket-validations', {
        params: {
          status, page, limit, search, category_id: categoryId || undefined,
          priority: priority || undefined, ticket_type: ticketType || undefined,
          date_from: dateFrom || undefined, date_to: dateTo || undefined
        }
      });
      setItems(data.items || data.data || []);
      setTotal(data.total || 0);
      setPendingCount(data.pendingCount || 0);
      setSelectedIds([]);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [status, page, limit, search, categoryId, priority, ticketType, dateFrom, dateTo]);

  const loadOutbox = useCallback(async () => {
    try {
      const { data } = await api.get('/admin/email-outbox/summary');
      setOutbox(data.data);
      setOutboxError('');
    } catch (err) {
      setOutboxError(getErrorMessage(err));
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    api.get('/categories')
      .then(({ data }) => setCategories(data.data || []))
      .catch((err) => setError(getErrorMessage(err)));
  }, []);
  useEffect(() => {
    loadOutbox();
    if (outbox.pending <= 0) return undefined;
    const timer = window.setInterval(loadOutbox, 15000);
    return () => window.clearInterval(timer);
  }, [loadOutbox, outbox.pending]);
  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = selectedOnPage > 0 && selectedOnPage < pageIds.length;
    }
  }, [selectedOnPage, pageIds.length]);

  const refreshAfterAction = async () => {
    window.dispatchEvent(new Event('admin-counts-refresh'));
    await Promise.all([load(), loadOutbox()]);
  };
  const resetFilters = () => {
    setSearch('');
    setCategoryId('');
    setPriority('');
    setTicketType('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };
  const trackingUrl = (ticket) => ticket.tracking_url || (
    ticket.ticket_number && ticket.tracking_code
      ? `${window.location.origin}/cek-status?ticket=${encodeURIComponent(ticket.ticket_number)}&code=${encodeURIComponent(ticket.tracking_code)}`
      : ''
  );
  const messageFor = (ticket) => `Helpdesk Pusdatin Kemenimipas\nNomor Tiket: ${ticket.ticket_number}\nKode Lacak: ${ticket.tracking_code}\nLink Real-Time: ${trackingUrl(ticket)}`;
  const waLink = (contact, message) => {
    let digits = String(contact || '').replace(/\D/g, '');
    if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
    if (digits.length < 8) return '';
    return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
  };
  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setError('');
    } catch {
      setError('Gagal menyalin teks. Periksa izin clipboard browser.');
    }
  };
  const showActionResult = (data, action) => {
    const summary = data.summary || { matchedCount: 1, approvedCount: 1, skippedCount: 0, failedCount: 0 };
    const resultItems = data.items || (data.data ? [data.data] : []);
    setResult({
      action,
      summary,
      items: resultItems,
      outboxQueuedCount: data.outboxQueuedCount ?? resultItems.filter((item) => item.email_status === 'queued').length,
      parentTicketNumber: data.parent_ticket_number
    });
  };

  const approve = async (ticket) => {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.patch(`/admin/ticket-validations/${ticket.id}/approve`);
      showActionResult(data, 'approve');
      await refreshAfterAction();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally { setBusy(false); }
  };
  const approveSelected = async () => {
    if (!selectedIds.length) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/admin/ticket-validations/bulk-approve', { ids: selectedIds });
      showActionResult(data, 'approve');
      await refreshAfterAction();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally { setBusy(false); }
  };
  const approveByFilter = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/admin/ticket-validations/approve-by-filter', {
        ...filterValues, confirm_count: total, max_batch: 500
      });
      setConfirmAll(false);
      showActionResult(data, 'approve');
      await refreshAfterAction();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally { setBusy(false); }
  };
  const rejectSelected = async (event) => {
    event.preventDefault();
    if (!selectedIds.length || !reason.trim()) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/admin/ticket-validations/bulk-reject', {
        ids: selectedIds, rejection_reason: reason.trim()
      });
      setRejecting(false);
      showActionResult(data, 'reject');
      await refreshAfterAction();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally { setBusy(false); }
  };
  const loadParents = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.get('/admin/ticket-validations', {
        params: { status: 'approved', page: 1, limit: 100, search: parentSearch || undefined }
      });
      setParentTickets(data.items || data.data || []);
      setParentId('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally { setBusy(false); }
  };
  const mergeSelected = async (event) => {
    event.preventDefault();
    if (!selectedIds.length || !parentId) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/admin/ticket-validations/bulk-merge', {
        ids: selectedIds, parent_ticket_id: Number(parentId), merge_note: mergeNote.trim()
      });
      setMerging(false);
      showActionResult(data, 'merge');
      await refreshAfterAction();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally { setBusy(false); }
  };
  const retryFailed = async () => {
    setBusy(true);
    try {
      await api.post('/admin/email-outbox/retry-failed');
      await loadOutbox();
    } catch (err) {
      setOutboxError(getErrorMessage(err));
    } finally { setBusy(false); }
  };
  const exportCsv = () => {
    const columns = ['request_ref', 'ticket_number', 'tracking_code', 'tracking_url', 'reporter_name', 'reporter_email', 'email_status'];
    const protect = (value) => {
      const text = String(value ?? '');
      return /^[=+\-@]/.test(text) ? `'${text}` : text;
    };
    const rows = [columns, ...result.items.map((item) => [
      item.request_ref, item.ticket_number, item.tracking_code, trackingUrl(item),
      item.reporter_name, item.reporter_email, item.email_status
    ])];
    const csv = `\uFEFF${rows.map((row) => row.map((cell) => `"${protect(cell).replace(/"/g, '""')}"`).join(',')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'hasil-validasi-tiket.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const togglePageSelection = (checked) => {
    setSelectedIds((current) => checked
      ? [...new Set([...current, ...pageIds])]
      : current.filter((id) => !pageIds.includes(id)));
  };
  const updateFilter = (setter) => (event) => {
    setter(event.target.value);
    setPage(1);
  };

  return <div>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="page-title">Validasi Tiket</h1><p className="mt-1 text-sm text-slate-600">Tinjau laporan publik sebelum tiket masuk ke antrean tim IT.</p></div>
      <span className="num-tabular rounded-full bg-amber-50 px-3.5 py-1.5 text-sm font-semibold text-amber-800">{pendingCount} menunggu</span>
    </div>
    {error && !rejecting && !merging && !confirmAll && <div role="alert" className="mb-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>}

    <section id="email-outbox-panel" className="surface-card mb-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-bold text-ink">Email Outbox</h2><p className="text-xs text-slate-600">Email diproses bertahap oleh worker.</p></div>
        <div className="num-tabular flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-amber-50 px-3 py-1.5 font-semibold text-amber-800">Pending {outbox.pending || 0}</span>
          <span className="rounded-full bg-brand-tint px-3 py-1.5 font-semibold text-brand">Diproses {outbox.processing || 0}</span>
          <span className="rounded-full bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-800">Terkirim {outbox.sent || 0}</span>
          <span className="rounded-full bg-red-50 px-3 py-1.5 font-semibold text-red-800">Gagal {outbox.failed || 0}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={loadOutbox} className="secondary-button !h-11"><RefreshCw size={14} aria-hidden="true" />Refresh</button>
          {outbox.failed > 0 && <button type="button" disabled={busy} onClick={retryFailed} className="secondary-button !h-11"><RefreshCw size={14} aria-hidden="true" />Kirim Ulang yang Gagal</button>}
        </div>
      </div>
      {(outboxError || outbox.latestFailed?.length > 0) && <div className="mt-3 border-t border-slate-100 pt-3">
        {outboxError && <p role="alert" className="text-xs text-red-700">{outboxError}</p>}
        {outbox.latestFailed?.length > 0 && <p className="text-xs text-red-700">Gagal terbaru: {outbox.latestFailed.map((job) => `${job.id} (${job.to_email})`).join(', ')}</p>}
      </div>}
    </section>

    <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Status validasi">
      {tabs.map(([value, label]) => <button key={value} role="tab" aria-selected={status === value} onClick={() => { setStatus(value); setPage(1); setSelectedIds([]); }} className={`num-tabular inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA83B] ${status === value ? 'bg-[#07213E] text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>{label}{value === 'pending' ? ` (${pendingCount})` : ''}</button>)}
    </div>

    <div className="mb-4 flex flex-wrap items-center gap-3 overflow-visible">
      <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
        <label htmlFor="validation-search" className="field-label mb-1.5">Cari Pengajuan</label>
        <div className="relative"><Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
        <input id="validation-search" placeholder="Cari nomor, subjek, pelapor..." className="field-input !mt-0 pl-9" value={search} onChange={updateFilter(setSearch)} /></div>
      </div>
      <FilterPopover activeCount={activeFilterCount} onReset={resetFilters}>
        <label className="filter-field-label">Kategori
          <select className="field-input !mt-0" value={categoryId} onChange={updateFilter(setCategoryId)}>
            <option value="">Semua kategori</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </label>
        <label className="filter-field-label">Prioritas
          <select className="field-input !mt-0" value={priority} onChange={updateFilter(setPriority)}>
            <option value="">Semua prioritas</option>{['Low', 'Medium', 'High', 'Critical'].map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label className="filter-field-label">Tipe
          <select className="field-input !mt-0" value={ticketType} onChange={updateFilter(setTicketType)}>
            <option value="">Semua tipe</option><option value="request">Permintaan</option><option value="issue">Gangguan</option>
          </select>
        </label>
        <label className="filter-field-label">Dari tanggal
          <input type="date" className="field-input !mt-0" value={dateFrom} onChange={updateFilter(setDateFrom)} />
        </label>
        <label className="filter-field-label">Sampai tanggal
          <input type="date" className="field-input !mt-0" value={dateTo} onChange={updateFilter(setDateTo)} />
        </label>
      </FilterPopover>
      <label className="flex items-center gap-2 text-sm text-slate-700">Baris
        <select className="field-input !mt-0 w-24" value={limit} onChange={(event) => { setLimit(Number(event.target.value)); setPage(1); }}>
          {[25, 50, 100].map((value) => <option key={value}>{value}</option>)}
        </select>
      </label>
    </div>

    {status === 'pending' && total > 0 && <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand/15 bg-brand-tint p-3.5">
      <p className="num-tabular text-sm font-medium text-brand">Setujui seluruh {total} pengajuan yang cocok dengan filter aktif.</p>
      <button type="button" disabled={busy} onClick={() => setConfirmAll(true)} className="primary-button"><CheckCircle2 size={16} />Approve Semua Sesuai Filter ({total})</button>
    </div>}

    {status === 'pending' && selectedIds.length > 0 && <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3">
      <span className="num-tabular mr-auto text-sm font-semibold text-ink">{selectedIds.length} dipilih</span>
      <button type="button" disabled={busy} onClick={approveSelected} className="btn-brand"><Check size={16} />Terima Terpilih ({selectedIds.length})</button>
      <button type="button" disabled={busy} onClick={() => { setError(''); setRejecting(true); }} className="btn-danger"><XCircle size={16} />Tolak Terpilih ({selectedIds.length})</button>
      <button type="button" disabled={busy} onClick={() => { setError(''); setMerging(true); loadParents(); }} className="btn-secondary"><GitMerge size={16} />Gabung ke Tiket Induk ({selectedIds.length})</button>
    </div>}

    <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
      <p className="num-tabular">{total === 0 ? '0 dari 0' : `${(page - 1) * limit + 1} sampai ${Math.min(page * limit, total)} dari ${total}`}</p>
      <div className="flex gap-2">
        <button type="button" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="secondary-button !h-11 disabled:opacity-40"><ArrowLeft size={14} aria-hidden="true" />Sebelumnya</button>
        <span className="num-tabular self-center text-xs">Halaman {page} / {pageCount}</span>
        <button type="button" disabled={page >= pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))} className="secondary-button !h-11 disabled:opacity-40">Berikutnya<ArrowRight size={14} aria-hidden="true" /></button>
      </div>
    </div>

    {items.length > 0 && <label className="mb-3 flex w-fit items-center gap-2 text-sm font-medium text-slate-700">
      <input ref={selectAllRef} type="checkbox" checked={pageIds.length > 0 && selectedOnPage === pageIds.length} onChange={(event) => togglePageSelection(event.target.checked)} />
      Pilih semua di halaman ini
    </label>}
    {loading && <p className="surface-card py-8 text-center text-sm text-slate-600">Memuat pengajuan...</p>}
    <div className={`space-y-5 ${loading ? 'hidden' : ''}`}>
      {items.map((ticket) => <article key={ticket.id} className="surface-card">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3">
            {ticket.validation_status === 'pending' && <input aria-label={`Pilih ${ticket.request_ref}`} type="checkbox" className="mt-1" checked={selectedIds.includes(ticket.id)} onChange={(event) => setSelectedIds((current) => event.target.checked ? [...current, ticket.id] : current.filter((id) => id !== ticket.id))} />}
            <div><p className="text-xs font-bold uppercase tracking-wider text-brand"><span className="code-ticket">{ticket.request_ref}</span> · {ticket.ticket_type} · {ticket.category_name || 'Tanpa kategori'}</p><h2 className="mt-2 text-xl font-bold text-ink">{ticket.subject}</h2><p className="num-tabular mt-1 text-xs text-slate-500">Diajukan {new Date(ticket.created_at).toLocaleString('id-ID')}</p></div>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${ticket.validation_status === 'pending' ? 'bg-amber-50 text-amber-800' : ticket.validation_status === 'approved' ? 'bg-emerald-50 text-emerald-800' : ticket.validation_status === 'merged' ? 'bg-brand-tint text-brand' : 'bg-red-50 text-red-700'}`}>{ticket.validation_status === 'pending' ? 'Menunggu' : ticket.validation_status === 'approved' ? 'Disetujui' : ticket.validation_status === 'merged' ? 'Digabung' : 'Ditolak'}</span>
        </div>
        <div className="grid gap-4 py-5 sm:grid-cols-2 lg:grid-cols-4">
          <Info label="Pelapor" value={ticket.reporter_name} /><Info label="Email" value={ticket.reporter_email} />
          <Info label="Departemen" value={ticket.reporter_department || ticket.department} /><Info label="Kontak WA / ekstensi" value={ticket.reporter_contact || 'Tidak tersedia'} />
        </div>
        <div className="border-t border-slate-100 pt-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-600">{ticket.ticket_type === 'request' ? 'Detail permintaan' : 'Deskripsi gangguan'}</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{ticket.detail_permintaan || ticket.deskripsi_gangguan || ticket.description}</p></div>
        {ticket.nama_aset && <div className="mt-4"><Info label="Nama aset" value={ticket.nama_aset} /></div>}
        {ticket.attachments?.length > 0 && <div className="mt-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Lampiran</p><ul className="mt-2 flex flex-wrap gap-2">{ticket.attachments.map((file) => <li key={file.id}><button onClick={() => downloadAttachment(ticket, file, setError)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-brand hover:bg-brand-tint"><Download size={14} />{file.original_name} <span className="num-tabular text-slate-500">({Math.ceil(file.size_bytes / 1024)} KB)</span></button></li>)}</ul></div>}
        {ticket.rejection_reason && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700"><b>Catatan:</b> {ticket.rejection_reason}</p>}
        {ticket.validation_status === 'approved' && ticket.tracking_code && <div className="mt-4 border-t border-emerald-200 pt-4">
          <p className="text-sm font-bold text-emerald-900">Tiket telah diterbitkan</p><div className="mt-2 grid gap-2 text-sm sm:grid-cols-2"><Info label="Nomor tiket" value={ticket.ticket_number} mono /><Info label="Kode lacak" value={ticket.tracking_code} mono /></div>
          <p className="mt-3 break-all text-xs text-slate-600">{trackingUrl(ticket)}</p>
          <div className="mt-3 flex flex-wrap gap-2"><button onClick={() => copy(messageFor(ticket))} className="secondary-button"><Copy size={15} />Salin Pesan Siap Kirim</button>{waLink(ticket.reporter_contact, messageFor(ticket)) && <a className="primary-button" target="_blank" rel="noreferrer" href={waLink(ticket.reporter_contact, messageFor(ticket))}><ExternalLink size={15} />Kirim via WhatsApp</a>}<a className="secondary-button" href={trackingUrl(ticket)} target="_blank" rel="noreferrer"><ExternalLink size={15} />Buka Link Real-Time</a></div>
        </div>}
        {ticket.validation_status === 'pending' && <div className="mt-5 flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4">
          <button onClick={() => { setError(''); setSelectedIds([ticket.id]); setRejecting(true); }} disabled={busy} className="btn-danger"><XCircle size={16} />Tolak</button>
          <button onClick={() => approve(ticket)} disabled={busy} className="btn-brand">{busy ? <Loader2 size={16} /> : <CheckCircle2 size={16} />}{busy ? 'Memproses...' : 'Validasi & Terbitkan Kode'}</button>
        </div>}
      </article>)}
      {!items.length && <div className="surface-card py-12 text-center"><p className="font-semibold text-ink">Tidak ada pengajuan pada tab ini</p><p className="mt-1 text-sm text-slate-500">Pengajuan baru akan muncul di daftar validasi.</p></div>}
    </div>

    {rejecting && <Modal title="Tolak pengajuan terpilih" onClose={() => { setError(''); setRejecting(false); }}>
      <form onSubmit={rejectSelected} className="space-y-4">
        <p className="text-sm text-slate-600">{selectedIds.length} pengajuan akan ditolak.</p>
        {error && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        <label className="filter-field-label">Template alasan
          <select className="field-input !mt-1" value={rejectionTemplate} onChange={(event) => {
            setRejectionTemplate(event.target.value);
            setReason(rejectionTemplates.find(([label]) => label === event.target.value)?.[1] || '');
          }}>
            {rejectionTemplates.map(([label]) => <option key={label}>{label}</option>)}
          </select>
        </label>
        <label className="filter-field-label">Alasan<textarea required maxLength={2000} className="field-input !mt-1 min-h-28 w-full resize-y" value={reason} onChange={(event) => setReason(event.target.value)} /></label>
        <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => { setError(''); setRejecting(false); }}><X size={16} aria-hidden="true" />Batal</button><button disabled={busy} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60">{busy ? <Loader2 size={16} /> : <XCircle size={16} aria-hidden="true" />}{busy ? 'Memproses...' : 'Konfirmasi Tolak'}</button></div>
      </form>
    </Modal>}
    {merging && <Modal title="Gabung ke tiket induk" onClose={() => { setError(''); setMerging(false); }}>
      <form onSubmit={mergeSelected} className="space-y-4">
        <p className="text-sm text-slate-600">{selectedIds.length} pengajuan akan digabungkan. Email hanya menyebut nomor tiket induk, tanpa kode lacak.</p>
        {error && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        <div className="flex flex-wrap items-end gap-2"><label className="field-label min-w-0 flex-1">Cari Tiket Induk<input className="field-input !mt-1 min-w-0" placeholder="Nomor atau subjek tiket induk" value={parentSearch} onChange={(event) => setParentSearch(event.target.value)} /></label><button type="button" className="btn-secondary" disabled={busy} onClick={loadParents}><Search size={15} aria-hidden="true" />Cari</button></div>
        <label className="filter-field-label">Tiket induk (approved)
          <select required className="field-input !mt-1" value={parentId} onChange={(event) => setParentId(event.target.value)}>
            <option value="">Pilih tiket induk</option>{parentTickets.map((ticket) => <option key={ticket.id} value={ticket.id}>{ticket.ticket_number} · {ticket.subject}</option>)}
          </select>
        </label>
        <label className="filter-field-label">Catatan opsional<textarea maxLength={1000} className="field-input !mt-1 min-h-20 w-full resize-y" value={mergeNote} onChange={(event) => setMergeNote(event.target.value)} /></label>
        <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => { setError(''); setMerging(false); }}><X size={16} />Batal</button><button disabled={busy || !parentId} className="btn-brand">{busy ? <Loader2 size={16} /> : <GitMerge size={16} />}{busy ? 'Memproses...' : 'Konfirmasi Gabung'}</button></div>
      </form>
    </Modal>}
    {confirmAll && <Modal title="Konfirmasi persetujuan massal" onClose={() => { setError(''); setConfirmAll(false); }}>
      <div className="space-y-4">
        <p className="text-sm leading-6 text-slate-600">Anda akan menyetujui <b>{total}</b> pengajuan yang cocok dengan filter saat ini. Maksimal 500 pengajuan diproses per tindakan; perubahan lain yang terjadi bersamaan akan dilewati.</p>
        {error && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => { setError(''); setConfirmAll(false); }}><X size={16} />Batal</button><button type="button" disabled={busy} onClick={approveByFilter} className="btn-brand">{busy ? <Loader2 size={16} /> : <CheckCircle2 size={16} />}{busy ? 'Memproses...' : `Setujui ${Math.min(total, 500)} Pengajuan`}</button></div>
      </div>
    </Modal>}
    {result && <Modal title="Hasil tindakan massal" onClose={() => setResult(null)} wide>
      <div className="space-y-4">
        {(() => {
          const completedCount = result.action === 'approve'
            ? result.summary.approvedCount || 0
            : result.action === 'merge'
              ? result.summary.mergedCount || 0
              : result.summary.rejectedCount || 0;
          const completedLabel = result.action === 'approve' ? 'Berhasil' : result.action === 'merge' ? 'Digabung' : 'Ditolak';
          return <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <ResultCount label="Cocok" value={result.summary.matchedCount || 0} />
            <ResultCount label={completedLabel} value={completedCount} />
            <ResultCount label="Dilewati" value={result.summary.skippedCount || 0} />
            <ResultCount label="Gagal" value={result.summary.failedCount || 0} />
          </div>;
        })()}
        <p className="num-tabular rounded-xl bg-brand-tint px-4 py-3 text-sm font-medium text-brand">{result.outboxQueuedCount} email masuk antrean kirim bertahap.</p>
        {result.parentTicketNumber && <p className="text-sm text-slate-600">Tiket induk: <b className="code-ticket">{result.parentTicketNumber}</b></p>}
        {result.action === 'approve' && result.items.length > 20
          ? <div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800">{result.items.length} hasil, tanpa tombol WhatsApp per baris</span><button type="button" onClick={exportCsv} className="btn-brand"><Download size={15} />Export CSV</button><button type="button" onClick={() => { setResult(null); document.getElementById('email-outbox-panel')?.scrollIntoView({ behavior: 'smooth' }); }} className="btn-secondary"><Eye size={15} />Status email</button></div>
          : result.action === 'approve' && result.items.length > 0 && <div className="max-h-72 divide-y divide-slate-200 overflow-y-auto">{result.items.map((item) => <div key={item.id} className="py-3 first:pt-0"><p className="code-ticket text-sm font-bold text-ink">{item.request_ref} · {item.ticket_number}</p><p className="mt-1 text-xs text-slate-600">{item.reporter_name} · {item.email_status === 'queued' ? 'Email antrean' : 'Tanpa email'}</p><div className="mt-2 flex flex-wrap gap-2"><button type="button" className="secondary-button !h-11" onClick={() => copy(messageFor(item))}><Copy size={14} aria-hidden="true" />Salin</button>{waLink(item.reporter_contact, messageFor(item)) && <a className="primary-button !h-11" target="_blank" rel="noreferrer" href={waLink(item.reporter_contact, messageFor(item))}><ExternalLink size={14} aria-hidden="true" />Kirim WA</a>}</div></div>)}</div>}
        {result.action === 'approve' && result.items.length > 1 && result.items.length <= 20 && <button type="button" className="secondary-button" onClick={() => copy(result.items.map(messageFor).join('\n\n'))}><Copy size={15} />Salin Semua</button>}
      </div>
    </Modal>}
  </div>;
}

async function downloadAttachment(ticket, attachment, setError) {
  try {
    const { data } = await api.get(`/admin/ticket-validations/${ticket.id}/attachments/${attachment.id}/download`, { responseType: 'blob' });
    const url = URL.createObjectURL(data);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = attachment.original_name;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  } catch (err) {
    setError(getErrorMessage(err));
  }
}

function Info({ label, value, mono = false }) {
  return <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-600">{label}</p><p className={`mt-1 break-words text-sm font-medium text-ink ${mono ? 'code-ticket' : ''}`}>{value || 'Tidak tersedia'}</p></div>;
}

function ResultCount({ label, value }) {
  return <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-600">{label}</p><p className="num-tabular mt-1 text-xl font-bold text-ink">{value}</p></div>;
}

function Modal({ title, children, onClose, wide = false }) {
  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);
  return <div className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-slate-900/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-label={title} className={`my-auto w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} rounded-xl bg-white p-6 shadow-xl`}>
      <div className="mb-5 flex items-center justify-between gap-4"><h2 className="text-lg font-bold text-ink">{title}</h2><button type="button" aria-label="Tutup" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-ink"><X size={16} aria-hidden="true" /></button></div>{children}
    </section>
  </div>;
}
