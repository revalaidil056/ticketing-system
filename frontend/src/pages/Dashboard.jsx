import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { getErrorMessage } from '../api';
import { useAuth } from '../context/AuthContext';

const statIcons = ['▤', '◷', '✓', '＋'];

export default function Dashboard() {
  const { user } = useAuth();
  const isAgent = user.role === 'agent';
  const [tickets, setTickets] = useState([]);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    Promise.all([
      api.get('/tickets', { params: { limit: 6 } }).then(({ data }) => setTickets(data.data)),
      api.get('/tickets/stats').then(({ data }) => setStats(data.data))
    ]).catch((err) => setError(getErrorMessage(err)));
  }, [isAgent]);
  const cards = isAgent ? [
    ['Total tiket', stats?.total ?? 0],
    ['Belum Diproses', stats?.open ?? 0],
    ['Sedang Dikerjakan', stats?.in_progress ?? 0],
    ['Terselesaikan', stats?.resolved ?? 0],
    ['Tiket ditutup', stats?.closed ?? 0],
    ['Melewati SLA', stats?.overdue ?? 0]
  ] : [
    ['Total tiket', stats?.total ?? 0],
    ['Sedang ditangani', stats?.active ?? 0],
    ['Terselesaikan', stats?.resolved ?? 0],
    ['Tiket ditutup', stats?.closed ?? 0],
    ['Melewati SLA', stats?.overdue ?? 0]
  ];
  return <div>
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm text-slate-500">{isAgent ? 'Ringkasan kerja teknisi' : 'Ringkasan layanan'}</p><h1 className="page-title">Halo, {user.name.split(' ')[0]} <span className="text-2xl">👋</span></h1><p className="mt-1 text-sm text-slate-500">{isAgent ? 'Pantau tiket yang Anda tangani dan antrean aktif yang tersedia.' : 'Berikut aktivitas ticketing IT terbaru.'}</p></div>{!isAgent && <Link to="/tickets/new?type=issue" className="primary-button">＋ Buat tiket baru</Link>}</div>
    {error && <div className="mb-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>}
    <div className={`grid gap-4 sm:grid-cols-2 ${isAgent ? 'xl:grid-cols-3 2xl:grid-cols-6' : 'xl:grid-cols-5'}`}>{cards.map(([label, count], i) => {
      const overdue = label === 'Melewati SLA';
      const working = label === 'Sedang ditangani' || label === 'Sedang Dikerjakan';
      return <div key={label} className="surface-card flex items-center justify-between"><div><p className="text-sm text-slate-500">{label}</p><p className={`mt-3 text-3xl font-bold ${overdue && count ? 'text-red-600' : 'text-ink'}`}>{count}</p></div><span className={`grid h-11 w-11 place-items-center rounded-xl text-lg ${overdue ? 'bg-red-50 text-red-600' : working ? 'bg-amber-50 text-amber-600' : 'bg-blue-50 text-brand'}`}>{statIcons[i % statIcons.length]}</span></div>;
    })}</div>
    <section className="surface-card mt-6">
      <div className="mb-5 flex items-center justify-between"><div><h2 className="section-title">Tiket terbaru</h2><p className="mt-1 text-xs text-slate-400">{isAgent ? 'Tiket yang Anda tangani dan antrean yang dapat Anda akses; statistik di atas menggunakan cakupan yang sama.' : 'Pantau perkembangan tiket layanan.'}</p></div><Link to={isAgent ? '/tickets?view=queue&status=active' : '/tickets'} className="text-sm font-semibold text-brand">Lihat semua →</Link></div>
      <TicketTable tickets={tickets.slice(0, 6)} admin={user.role === 'admin'} />
    </section>
  </div>;
}

export function TicketTable({ tickets, admin = false, onStatusChange }) {
  if (!tickets.length) return <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center"><p className="font-semibold text-ink">Belum ada tiket</p><p className="mt-1 text-sm text-slate-400">Tiket yang dibuat akan muncul di sini.</p></div>;
  return <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b border-slate-100 text-xs font-semibold uppercase tracking-wide text-slate-400"><th className="pb-3 pr-4">Nomor / Subjek</th><th className="pb-3 pr-4">Pemohon</th><th className="pb-3 pr-4">Jenis / Kategori</th><th className="pb-3 pr-4">Status</th><th className="pb-3 pr-4">Batas SLA</th><th className="pb-3">Aksi</th></tr></thead><tbody>{tickets.map((ticket) => <tr key={ticket.id} className="border-b border-slate-50 last:border-0"><td className="py-4 pr-4"><Link to={`/tickets/${ticket.id}`} className="font-semibold text-ink hover:text-brand">{ticket.subject}</Link><p className="mt-1 text-xs text-slate-400">{ticket.ticket_number}{ticket.overdue && <span className="ml-2 font-semibold text-red-600">Overdue</span>}</p></td><td className="py-4 pr-4 text-slate-600">{ticket.creator_name || 'Anda'}</td><td className="py-4 pr-4 capitalize text-slate-600">{ticket.ticket_type}<p className="mt-1 text-xs text-slate-400">{ticket.category_name || '—'}</p></td><td className="py-4 pr-4"><StatusBadge status={ticket.status} /></td><td className="py-4 pr-4 text-slate-500">{ticket.due_at ? new Date(ticket.due_at).toLocaleDateString('id-ID') : '—'}</td><td className="py-4"><Link to={`/tickets/${ticket.id}`} className="font-semibold text-brand">Detail</Link></td></tr>)}</tbody></table></div>;
}

export function StatusBadge({ status }) {
  const style = status === 'Open' ? 'bg-blue-50 text-blue-700' : status === 'In Progress' ? 'bg-amber-50 text-amber-700' : status === 'Resolved' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600';
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}>{status}</span>;
}
