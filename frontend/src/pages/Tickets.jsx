import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api, { getErrorMessage } from '../api';
import { useAuth } from '../context/AuthContext';
import FilterPopover from '../components/FilterPopover';
import { TicketTable } from './Dashboard';

const filterKeys = ['search', 'status', 'priority', 'type', 'category_id', 'assigned_to', 'date_from', 'date_to', 'overdue', 'needs_reply', 'sort'];
const initialFilters = {
  search: '', status: 'Open', priority: '', type: '', category_id: '',
  assigned_to: '', date_from: '', date_to: '', overdue: '', needs_reply: '', sort: ''
};
const agentViewDefaults = {
  mine: { status: 'active', assigned_to: 'me' },
  queue: { status: 'active' },
  overdue: { overdue: 'true' },
  archive: { status: 'archived' }
};
const agentViewLabels = {
  mine: ['Tugas Saya', 'Tiket aktif yang sudah ditugaskan kepada Anda.'],
  queue: ['Antrean Tiket', 'Tiket Open dan In Progress yang dapat dipantau; buka detail atau menu Percakapan untuk menindaklanjuti dan membalas pelapor.'],
  overdue: ['Melewati SLA', 'Tiket aktif yang sudah melewati batas waktu SLA.'],
  archive: ['Selesai / Arsip', 'Riwayat tiket berstatus Resolved atau Closed.']
};

function readFilters(params, isAgent, isAdminQueue = false) {
  const defaults = isAgent
    ? { ...initialFilters, status: '', ...(agentViewDefaults[params.get('view')] || agentViewDefaults.queue) }
    : isAdminQueue ? { ...initialFilters, status: 'active' } : initialFilters;
  return Object.fromEntries(filterKeys.map((key) => [key, params.has(key) ? params.get(key) : defaults[key]]));
}

function readDefaultFilters(params, isAgent, isAdminQueue) {
  const defaults = new URLSearchParams(params);
  filterKeys.forEach((key) => defaults.delete(key));
  defaults.delete('page');
  return readFilters(defaults, isAgent, isAdminQueue);
}

function readPage(params) {
  const value = Number(params.get('page'));
  return Number.isInteger(value) && value > 0 && value <= 1000000 ? value : 1;
}

export default function Tickets() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const staff = ['admin', 'agent'].includes(user.role);
  const isAgent = user.role === 'agent';
  const isAdminQueue = user.role === 'admin' && searchParams.get('view') === 'queue';
  const queryString = searchParams.toString();
  const view = isAgent ? (searchParams.get('view') || 'queue') : isAdminQueue ? 'queue' : '';
  const [tickets, setTickets] = useState([]);
  const [filters, setFilters] = useState(() => readFilters(new URLSearchParams(queryString), isAgent, isAdminQueue));
  const [categories, setCategories] = useState([]);
  const [agents, setAgents] = useState([]);
  const [page, setPage] = useState(() => readPage(new URLSearchParams(queryString)));
  const [pagination, setPagination] = useState({ total: 0, totalPages: 0, limit: 20 });
  const [needsReplyCount, setNeedsReplyCount] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(queryString);
    if (isAgent && !params.has('view')) {
      params.set('view', 'queue');
      if (!params.has('status')) params.set('status', 'active');
      setSearchParams(params, { replace: true });
      return;
    }
    setFilters(readFilters(params, isAgent, isAdminQueue));
    setPage(readPage(params));
  }, [queryString, isAgent, isAdminQueue, setSearchParams]);

  const updateFilter = (key, value) => {
    const nextFilters = { ...filters, [key]: value };
    setFilters(nextFilters);
    setPage(1);
    const params = new URLSearchParams(searchParams);
    if (isAgent && !params.has('view')) params.set('view', 'queue');
    filterKeys.forEach((filterKey) => params.set(filterKey, nextFilters[filterKey]));
    params.delete('page');
    setSearchParams(params, { replace: true });
  };
  const setFilter = (key) => (event) => updateFilter(key, event.target.value);
  const resetFilters = () => {
    const params = new URLSearchParams(searchParams);
    filterKeys.forEach((key) => params.delete(key));
    params.delete('page');
    const defaults = readFilters(params, isAgent, isAdminQueue);
    setFilters(defaults);
    setPage(1);
    setSearchParams(params, { replace: true });
  };

  const setPageInUrl = (nextPage) => {
    setPage(nextPage);
    const params = new URLSearchParams(searchParams);
    if (nextPage > 1) params.set('page', String(nextPage));
    else params.delete('page');
    setSearchParams(params, { replace: true });
  };

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/tickets', {
        params: {
          page, limit: 20,
          status: filters.status || undefined,
          priority: filters.priority || undefined,
          type: filters.type || undefined,
          category_id: filters.category_id || undefined,
          assigned_to: filters.assigned_to || undefined,
          date_from: filters.date_from || undefined,
          date_to: filters.date_to || undefined,
          search: filters.search || undefined,
          overdue: filters.overdue || undefined,
          needs_reply: filters.needs_reply || undefined,
          sort: filters.sort || undefined
        }
      });
      setTickets(data.data);
      setPagination(data.pagination);
      setError('');
    } catch (err) { setError(getErrorMessage(err)); }
  }, [filters, page]);

  useEffect(() => {
    api.get('/categories').then(({ data }) => setCategories(data.data)).catch((err) => setError(getErrorMessage(err)));
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (staff) api.get('/users/agents').then(({ data }) => setAgents(data.data)).catch((err) => setError(getErrorMessage(err)));
  }, [staff]);
  useEffect(() => {
    if (!staff) return;
    api.get('/tickets/summary')
      .then(({ data }) => setNeedsReplyCount(isAgent ? data.data.needs_reply_mine_count : data.data.needs_reply_queue_count))
      .catch((err) => setError(getErrorMessage(err)));
  }, [staff, isAgent]);
  useEffect(() => {
    if (!staff) return undefined;
    let timer;
    const refresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        api.get('/tickets/summary')
          .then(({ data }) => setNeedsReplyCount(isAgent ? data.data.needs_reply_mine_count : data.data.needs_reply_queue_count))
          .catch((err) => setError(getErrorMessage(err)));
        load();
      }, 700);
    };
    window.addEventListener('internal-ticket-event', refresh);
    window.addEventListener('conversation-counts-refresh', refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('internal-ticket-event', refresh);
      window.removeEventListener('conversation-counts-refresh', refresh);
    };
  }, [staff, isAgent, load]);

  const [title, subtitle] = isAgent
    ? agentViewLabels[view] || agentViewLabels.queue
    : isAdminQueue
      ? ['Antrean Tiket', 'Tiket Open dan In Progress yang dapat dipantau; buka detail atau menu Percakapan untuk menindaklanjuti dan membalas pelapor.']
      : ['Riwayat tiket', 'Filter dan cari tiket; halaman awal menampilkan status Open.'];
  const defaultFilters = readDefaultFilters(searchParams, isAgent, isAdminQueue);
  const filterLabels = {
    status: 'Status',
    priority: 'Prioritas',
    type: 'Tipe',
    category_id: 'Kategori',
    assigned_to: 'PIC',
    overdue: 'SLA',
    date_from: 'Dari',
    date_to: 'Sampai',
    needs_reply: 'Menunggu balasan'
  };
  const filterChips = staff ? filterKeys
    .filter((key) => key !== 'search' && key in filterLabels && (key !== 'overdue' || isAgent) && filters[key] !== defaultFilters[key])
    .map((key) => {
      const value = filters[key];
      let label = value;
      if (key === 'category_id') label = categories.find((category) => String(category.id) === value)?.name || value;
      if (key === 'assigned_to') label = value === 'me' ? 'Tugas saya' : value === 'unassigned' ? 'Belum ditugaskan' : agents.find((agent) => String(agent.id) === value)?.name || value;
      if (key === 'status') label = value || 'Semua status';
      if (key === 'priority') label = value || 'Semua prioritas';
      if (key === 'type') label = value === 'request' ? 'Request' : value === 'issue' ? 'Issue' : value || 'Semua tipe';
      if (key === 'overdue') label = value === 'true' ? 'Melewati SLA' : value === 'false' ? 'Belum melewati SLA' : 'Semua SLA';
      if (key === 'date_from' || key === 'date_to') label = value ? new Date(`${value}T00:00:00`).toLocaleDateString('id-ID') : 'Tidak ditentukan';
      return { key, label: `${filterLabels[key]}: ${label}` };
    }) : [];
  const hasActiveFilters = filterChips.length > 0 || Boolean(filters.search.trim()) || Boolean(filters.sort);

  return <div>
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-sm text-slate-500">{isAgent ? 'Operasional teknisi' : 'Daftar layanan'}</p><h1 className="page-title">{title}</h1><p className="mt-1 text-sm text-slate-500">{subtitle}</p></div>
    </div>
    <section className="surface-card">
      <div className="relative z-20 mb-5 overflow-visible">
        <div className="flex items-center gap-3 overflow-visible">
          <input aria-label="Cari tiket" className="field-input !mt-0 max-w-sm flex-1" placeholder="Nomor, subjek, deskripsi..." value={filters.search} onChange={setFilter('search')} />
          {staff && <FilterPopover activeCount={filterChips.length} onReset={resetFilters}>
            <label className="filter-field-label">Status
              <select className="field-input !mt-0" value={filters.status} onChange={setFilter('status')}>
                <option value="">Semua status</option>
                {(isAgent || isAdminQueue) && <option value="active">Aktif (Open + In Progress)</option>}
                {isAgent && <option value="archived">Arsip (Resolved + Closed)</option>}
                {['Open', 'In Progress', 'Resolved', 'Closed'].map((value) => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label className="filter-field-label">Prioritas
              <select className="field-input !mt-0" value={filters.priority} onChange={setFilter('priority')}><option value="">Semua prioritas</option>{['Low', 'Medium', 'High', 'Critical'].map((value) => <option key={value}>{value}</option>)}</select>
            </label>
            <label className="filter-field-label">Tipe
              <select className="field-input !mt-0" value={filters.type} onChange={setFilter('type')}><option value="">Semua tipe</option><option value="request">Request</option><option value="issue">Issue</option></select>
            </label>
            <label className="filter-field-label">Kategori
              <select className="field-input !mt-0" value={filters.category_id} onChange={setFilter('category_id')}><option value="">Semua kategori</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
            </label>
            <label className="filter-field-label">PIC
              <select className="field-input !mt-0" value={filters.assigned_to} onChange={setFilter('assigned_to')}>
                <option value="">Semua PIC</option>
                {isAgent && <option value="me">Tugas saya</option>}
                <option value="unassigned">Belum ditugaskan</option>
                {agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
              </select>
            </label>
            {isAgent && <label className="filter-field-label">SLA
              <select className="field-input !mt-0" value={filters.overdue} onChange={setFilter('overdue')}><option value="">Semua SLA</option><option value="true">Melewati SLA</option><option value="false">Belum melewati SLA</option></select>
            </label>}
            <label className="filter-field-label">Dari tanggal<input aria-label="Tanggal mulai" className="field-input !mt-0" type="date" value={filters.date_from} onChange={setFilter('date_from')} /></label>
            <label className="filter-field-label">Sampai tanggal<input aria-label="Tanggal akhir" className="field-input !mt-0" type="date" value={filters.date_to} onChange={setFilter('date_to')} /></label>
          </FilterPopover>}
          {staff && <button
            type="button"
            aria-pressed={filters.needs_reply === 'true'}
            onClick={() => updateFilter('needs_reply', filters.needs_reply === 'true' ? '' : 'true')}
            className={`inline-flex h-10 shrink-0 items-center rounded-xl border px-3 text-xs font-semibold transition ${filters.needs_reply === 'true' ? 'border-brand bg-brand-tint text-brand' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}
          >Menunggu Balasan <span className="num-tabular ml-1">({needsReplyCount})</span></button>}
          {staff && <select aria-label="Urutkan tiket" className="field-input !mt-0 h-10 w-auto min-w-0 max-w-44 shrink" value={filters.sort} onChange={setFilter('sort')}>
            <option value="">Urutan terbaru</option>
            <option value="reply_desc">Balasan terbaru</option>
          </select>}
          {hasActiveFilters && <button type="button" onClick={resetFilters} className="shrink-0 text-sm font-semibold text-slate-500 hover:text-ink">Reset</button>}
        </div>
        {filterChips.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2">
          {filterChips.map(({ key, label }) => <span key={key} className="inline-flex max-w-full items-center gap-1 rounded-full bg-brand-tint py-1 pl-3 pr-1 text-xs font-semibold text-brand">
            <span className="truncate">{label}</span>
            <button type="button" aria-label={`Hapus filter ${filterLabels[key]}`} onClick={() => updateFilter(key, defaultFilters[key])} className="rounded-full px-1.5 py-0.5 text-brand hover:bg-brand/15">×</button>
          </span>)}
          <button type="button" onClick={resetFilters} className="text-xs font-semibold text-slate-600 underline-offset-2 hover:text-brand hover:underline">Reset semua</button>
        </div>}
      </div>
      {error && <div role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      <TicketTable tickets={tickets} admin={user.role === 'admin'} />
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <p className="num-tabular text-sm text-slate-600">{pagination.total} tiket · Halaman {page} dari {Math.max(pagination.totalPages, 1)}</p>
        <div className="flex gap-2">
          <button className="secondary-button" disabled={page <= 1} onClick={() => setPageInUrl(page - 1)}>Sebelumnya</button>
          <button className="secondary-button" disabled={!pagination.totalPages || page >= pagination.totalPages} onClick={() => setPageInUrl(page + 1)}>Berikutnya</button>
        </div>
      </div>
    </section>
  </div>;
}
