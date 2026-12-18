import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import api, { getErrorMessage } from '../api';
import { useAuth } from '../context/AuthContext';

const statIcons = ['▤', '◷', '⚙', '✓', '×', '!'];

export default function Dashboard() {
  const { user } = useAuth();
  const isAgent = user.role === 'agent';
  const isUser = user.role === 'user';
  const isAdmin = user.role === 'admin';
  const { pendingCount = 0 } = useOutletContext() || {};
  const [tickets, setTickets] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const requests = [
      api.get('/tickets', { params: { limit: 6 } }).then(({ data }) => setTickets(data.data)),
      api.get('/tickets/stats').then(({ data }) => setStats(data.data))
    ];
    if (isAdmin) requests.push(api.get('/admin/technicians', { params: { active_only: true } }).then(({ data }) => setTechnicians(data.data)));
    Promise.all(requests).catch((err) => setError(getErrorMessage(err)));
  }, [isAgent, isAdmin]);
  const cards = isAgent ? [
    ['Total tiket', stats?.total ?? 0],
    ['Belum Diproses', stats?.open ?? 0],
    ['Sedang Dikerjakan', stats?.in_progress ?? 0],
    ['Terselesaikan', stats?.resolved ?? 0],
    ['Tiket ditutup', stats?.closed ?? 0],
    ['Melewati SLA', stats?.overdue ?? 0]
  ] : isUser ? [
    ['Total Tiket', stats?.total ?? 0],
    ['Menunggu Antrean', stats?.open ?? 0],
    ['Sedang Dikerjakan', stats?.in_progress ?? 0],
    ['Perlu Konfirmasi', stats?.resolved ?? 0],
    ['Tiket Ditutup', stats?.closed ?? 0]
  ] : isAdmin ? [
    ['Menunggu Validasi', pendingCount],
    ['Open', stats?.open ?? 0, 'Belum Diproses'],
    ['In Progress', stats?.in_progress ?? 0, 'Sedang Dikerjakan'],
    ['Terselesaikan', stats?.resolved ?? 0],
    ['Tiket Ditutup', stats?.closed ?? 0],
    ['Melewati SLA', stats?.overdue ?? 0]
  ] : [];
  return <div>
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm text-slate-500">{isAgent ? 'Ringkasan kerja teknisi' : 'Ringkasan layanan'}</p><h1 className="page-title">Halo, {user.name.split(' ')[0]} <span className="text-2xl">👋</span></h1><p className="mt-1 text-sm text-slate-500">{isAgent ? 'Pantau tiket yang Anda tangani dan antrean aktif yang tersedia.' : 'Berikut aktivitas ticketing IT terbaru.'}</p></div>{isUser && <Link to="/tickets/new" className="primary-button">＋ Buat tiket baru</Link>}</div>
    {error && <div className="mb-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>}
    <div className={`grid gap-4 sm:grid-cols-2 ${isAgent ? 'xl:grid-cols-3 2xl:grid-cols-6' : isAdmin ? 'xl:grid-cols-3 2xl:grid-cols-6' : 'xl:grid-cols-5'}`}>{cards.map(([label, count, detail], i) => {
      const overdue = label === 'Melewati SLA';
      const working = label === 'Sedang ditangani' || label === 'Sedang Dikerjakan' || label === 'In Progress';
      return <div key={label} className="surface-card flex items-center justify-between"><div><p className="text-sm text-slate-500">{label}</p>{detail && <p className="mt-0.5 text-xs text-slate-400">{detail}</p>}<p className="mt-3 text-3xl font-bold text-ink">{count}</p></div><span className={`grid h-11 w-11 place-items-center rounded-xl text-lg ${overdue && count ? 'bg-red-50 text-red-600' : working ? 'bg-amber-50 text-amber-600' : 'bg-blue-50 text-brand'}`}>{statIcons[i % statIcons.length]}</span></div>;
    })}    </div>
    {isAdmin && <section className="surface-card mt-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="section-title">Beban Kerja PIC</h2><p className="mt-1 text-xs text-slate-400">{stats?.unassigned ?? 0} tiket aktif belum ditugaskan</p></div>
        <Link to="/admin/assignments" className="text-sm font-semibold text-brand">Atur pembagian tugas →</Link>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {technicians.slice(0, 6).map((tech) => <div key={tech.id} className="rounded-xl border border-slate-100 p-3">
          <p className="truncate text-sm font-semibold text-ink">{tech.name}</p>
          <p className="mt-1 text-xs text-slate-500">{tech.open_count + tech.in_progress_count} aktif · {tech.open_count} Open · {tech.in_progress_count} In Progress · {tech.overdue_count} SLA lewat</p>
        </div>)}
        {!technicians.length && <p className="text-sm text-slate-400">Belum ada teknisi aktif.</p>}
      </div>
    </section>}
    <section className="surface-card mt-6">
      <div className="mb-5 flex items-center justify-between"><div><h2 className="section-title">Tiket terbaru</h2><p className="mt-1 text-xs text-slate-400">{isAgent ? 'Tiket yang Anda tangani dan antrean yang dapat Anda akses; statistik di atas menggunakan cakupan yang sama.' : 'Pantau perkembangan tiket layanan.'}</p></div><Link to={isAgent ? '/tickets?view=queue&status=active' : '/tickets'} className="text-sm font-semibold text-brand">Lihat semua →</Link></div>
      <TicketTable tickets={tickets.slice(0, 6)} admin={user.role === 'admin'} userView={isUser} />
    </section>
  </div>;
}

export function TicketTable({ tickets, admin = false, userView = false, onStatusChange }) {
  if (!tickets.length) return <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center"><p className="font-semibold text-ink">Belum ada tiket</p><p className="mt-1 text-sm text-slate-400">Tiket yang dibuat akan muncul di sini.</p></div>;
  return <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
    <thead><tr className="border-b border-slate-100 text-xs font-semibold uppercase tracking-wide text-slate-400">
      <th className="pb-3 pr-4">Nomor / Subjek</th>
      {admin ? <><th className="pb-3 pr-4">PIC / Teknisi</th><th className="pb-3 pr-4">Pemohon</th></> : <th className="pb-3 pr-4">{userView ? 'PIC / Teknisi' : 'Pemohon'}</th>}
      <th className="pb-3 pr-4">Jenis / Kategori</th><th className="pb-3 pr-4">Status</th>{userView && <th className="pb-3 pr-4">Update Terakhir</th>}<th className="pb-3 pr-4">Batas SLA</th><th className="pb-3">Aksi</th>
    </tr></thead>
    <tbody>{tickets.map((ticket) => <tr key={ticket.id} className="border-b border-slate-50 last:border-0">
      <td className="py-4 pr-4"><Link to={`/tickets/${ticket.id}`} className="font-semibold text-ink hover:text-brand">{ticket.subject}</Link><p className="mt-1 text-xs text-slate-400">{ticket.ticket_number}{ticket.overdue && <span className="ml-2 font-semibold text-red-600">Overdue</span>}</p></td>
      {!admin && <td className="py-4 pr-4 text-slate-600">{userView ? ticket.assigned_name || 'Belum ditugaskan' : ticket.creator_name || '—'}</td>}
      {admin && <><td className="py-4 pr-4">{ticket.assigned_name ? <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-brand">{ticket.assigned_name}</span> : <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">Belum ditugaskan</span>}</td><td className="py-4 pr-4 text-slate-600">{ticket.creator_name || ticket.reporter_name || '—'}</td></>}
      <td className="py-4 pr-4 capitalize text-slate-600">{ticket.ticket_type}<p className="mt-1 text-xs text-slate-400">{ticket.category_name || '—'}</p></td><td className="py-4 pr-4"><StatusBadge status={ticket.status} /></td>
      {userView && <td className="py-4 pr-4 whitespace-nowrap text-slate-500">{ticket.updated_at ? new Date(ticket.updated_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}</td>}
      <td className="py-4 pr-4 text-slate-500">{ticket.due_at ? new Date(ticket.due_at).toLocaleDateString('id-ID') : '—'}</td><td className="py-4"><Link to={`/tickets/${ticket.id}`} className="font-semibold text-brand">Detail</Link></td>
    </tr>)}</tbody>
  </table></div>;
}

export function StatusBadge({ status }) {
  const style = status === 'Open' ? 'bg-blue-50 text-blue-700' : status === 'In Progress' ? 'bg-amber-50 text-amber-700' : status === 'Resolved' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600';
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}>{status}</span>;
}
