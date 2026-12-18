import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api, { getErrorMessage } from '../api';
import { useAuth } from '../context/AuthContext';
import FilterPopover from '../components/FilterPopover';
import { TicketTable } from './Dashboard';

const filterKeys = ['search', 'status', 'priority', 'type', 'category_id', 'assigned_to', 'date_from', 'date_to', 'overdue'];
const initialFilters = {
  search: '', status: 'Open', priority: '', type: '', category_id: '',
  assigned_to: '', date_from: '', date_to: '', overdue: ''
};
const agentViewDefaults = {
  mine: { status: 'active', assigned_to: 'me' },
  queue: { status: 'active' },
  overdue: { overdue: 'true' },
  archive: { status: 'archived' }
};
const agentViewLabels = {
  mine: ['Tugas Saya', 'Tiket aktif yang sudah ditugaskan kepada Anda.'],
  queue: ['Antrean Tiket', 'Tiket Open dan In Progress yang dapat dipantau; buka detail untuk mengambil tiket tanpa PIC.'],
  overdue: ['Melewati SLA', 'Tiket aktif yang sudah melewati batas waktu SLA.'],
  archive: ['Selesai / Arsip', 'Riwayat tiket berstatus Resolved atau Closed.']
};

function readFilters(params, isAgent, isUser) {
  const defaults = isAgent
    ? { ...initialFilters, status: '', ...(agentViewDefaults[params.get('view')] || agentViewDefaults.queue) }
    : isUser ? { ...initialFilters, status: '' } : initialFilters;
  return Object.fromEntries(filterKeys.map((key) => [key, params.has(key) ? params.get(key) : defaults[key]]));
}

function readDefaultFilters(params, isAgent, isUser) {
  const defaults = new URLSearchParams(params);
  filterKeys.forEach((key) => defaults.delete(key));
  defaults.delete('page');
  return readFilters(defaults, isAgent, isUser);
}

function readPage(params) {
  const value = Number(params.get('page'));
  return Number.isInteger(value) && value > 0 && value <= 1000000 ? value : 1;
}

export default function Tickets() {
  const { user } = useAuth();
  const staff = ['admin', 'agent'].includes(user.role);
  const isAgent = user.role === 'agent';
  const isUser = user.role === 'user';
  const [searchParams, setSearchParams] = useSearchParams();
  const queryString = searchParams.toString();
  const view = isAgent ? (searchParams.get('view') || 'queue') : '';
  const [tickets, setTickets] = useState([]);
  const [filters, setFilters] = useState(() => readFilters(new URLSearchParams(queryString), isAgent, isUser));
  const [categories, setCategories] = useState([]);
  const [agents, setAgents] = useState([]);
  const [page, setPage] = useState(() => readPage(new URLSearchParams(queryString)));
  const [pagination, setPagination] = useState({ total: 0, totalPages: 0, limit: 20 });
  const [error, setError] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(queryString);
    if (isAgent && !params.has('view')) {
      params.set('view', 'queue');
      if (!params.has('status')) params.set('status', 'active');
      setSearchParams(params, { replace: true });
      return;
    }
    setFilters(readFilters(params, isAgent, isUser));
    setPage(readPage(params));
  }, [queryString, isAgent, isUser, setSearchParams]);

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
    const defaults = readFilters(params, isAgent, isUser);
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
          overdue: filters.overdue || undefined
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

  const [title, subtitle] = isAgent
    ? agentViewLabels[view] || agentViewLabels.queue
    : isUser
      ? ['Tiket Saya', 'Pantau status, teknisi, dan pembaruan tiket yang Anda buat.']
      : ['Riwayat tiket', 'Filter dan cari tiket; halaman awal menampilkan status Open.'];
  const defaultFilters = readDefaultFilters(searchParams, isAgent, isUser);
  const filterLabels = {
    status: 'Status',
    priority: 'Prioritas',
    type: 'Tipe',
    category_id: 'Kategori',
    assigned_to: 'PIC',
    overdue: 'SLA',
    date_from: 'Dari',
    date_to: 'Sampai'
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
  const hasActiveFilters = filterChips.length > 0 || Boolean(filters.search.trim());

  return <div>
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-sm text-slate-500">{isAgent ? 'Operasional teknisi' : 'Daftar layanan'}</p><h1 className="page-title">{title}</h1><p className="mt-1 text-sm text-slate-500">{subtitle}</p></div>
    </div>
    <section className="surface-card">
      {isUser && <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Filter cepat tiket">
        {[
          ['Semua', ''],
          ['Aktif', 'active'],
          ['Perlu Konfirmasi', 'Resolved'],
          ['Selesai', 'Closed']
        ].map(([label, status]) => <button key={label} type="button" role="tab" aria-selected={filters.status === status} onClick={() => updateFilter('status', status)} className={`rounded-full px-4 py-2 text-sm font-semibold transition ${filters.status === status ? 'bg-brand text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{label}</button>)}
      </div>}
      <div className="relative z-20 mb-5 overflow-visible">
        <div className="flex items-center gap-3 overflow-visible">
          <input aria-label="Cari tiket" className="field-input !mt-0 max-w-sm flex-1" placeholder="Nomor, subjek, deskripsi..." value={filters.search} onChange={setFilter('search')} />
          {staff && <FilterPopover activeCount={filterChips.length} onReset={resetFilters}>
            <label className="filter-field-label">Status
              <select className="field-input !mt-0" value={filters.status} onChange={setFilter('status')}>
                <option value="">Semua status</option>
                {isAgent && <option value="active">Aktif (Open + In Progress)</option>}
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
          {hasActiveFilters && <button type="button" onClick={resetFilters} className="shrink-0 text-sm font-semibold text-slate-500 hover:text-ink">Reset</button>}
        </div>
        {filterChips.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2">
          {filterChips.map(({ key, label }) => <span key={key} className="inline-flex max-w-full items-center gap-1 rounded-full bg-blue-50 py-1 pl-3 pr-1 text-xs font-medium text-blue-800">
            <span className="truncate">{label}</span>
            <button type="button" aria-label={`Hapus filter ${filterLabels[key]}`} onClick={() => updateFilter(key, defaultFilters[key])} className="rounded-full px-1.5 py-0.5 text-blue-700 hover:bg-blue-100">×</button>
          </span>)}
          <button type="button" onClick={resetFilters} className="text-xs font-semibold text-slate-500 underline-offset-2 hover:text-brand hover:underline">Reset semua</button>
        </div>}
      </div>
      {error && <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      <TicketTable tickets={tickets} userView={isUser} />
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <p className="text-sm text-slate-500">{pagination.total} tiket · Halaman {page} dari {Math.max(pagination.totalPages, 1)}</p>
        <div className="flex gap-2">
          <button className="secondary-button !py-2" disabled={page <= 1} onClick={() => setPageInUrl(page - 1)}>Sebelumnya</button>
          <button className="secondary-button !py-2" disabled={!pagination.totalPages || page >= pagination.totalPages} onClick={() => setPageInUrl(page + 1)}>Berikutnya</button>
        </div>
      </div>
    </section>
  </div>;
}
