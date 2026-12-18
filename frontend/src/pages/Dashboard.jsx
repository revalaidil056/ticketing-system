import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import api, { getErrorMessage } from '../api';
import { useAuth } from '../context/AuthContext';
import { AlertTriangle, Archive, CheckCircle2, Clock, Eye, Inbox, Ticket } from '../components/Icons';

const statIcons = [Ticket, Inbox, Clock, CheckCircle2, Archive, AlertTriangle];

export default function Dashboard() {
  const { user } = useAuth();
  const isAgent = user.role === 'agent';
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
  ] : isAdmin ? [
    ['Menunggu Validasi', pendingCount],
    ['Open', stats?.open ?? 0, 'Belum Diproses'],
    ['In Progress', stats?.in_progress ?? 0, 'Sedang Dikerjakan'],
    ['Terselesaikan', stats?.resolved ?? 0],
    ['Tiket Ditutup', stats?.closed ?? 0],
    ['Melewati SLA', stats?.overdue ?? 0]
  ] : [];
  return <div>
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm text-slate-500">{isAgent ? 'Ringkasan kerja teknisi' : 'Ringkasan layanan'}</p><h1 className="page-title">Halo, {user.name.split(' ')[0]} <span className="text-2xl">👋</span></h1><p className="mt-1 text-sm text-slate-500">{isAgent ? 'Pantau tiket yang Anda tangani dan antrean aktif yang tersedia.' : 'Berikut aktivitas ticketing IT terbaru.'}</p></div></div>
    {error && <div className="mb-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">{cards.map(([label, count, detail], i) => {
      const overdue = label === 'Melewati SLA';
      const working = label === 'Sedang ditangani' || label === 'Sedang Dikerjakan' || label === 'In Progress';
      const StatIcon = statIcons[i % statIcons.length];
      return <div key={label} className="surface-card flex items-center justify-between"><div><p className="text-sm font-medium text-slate-600">{label}</p>{detail && <p className="mt-0.5 text-xs text-slate-500">{detail}</p>}<p className="num-tabular mt-3 text-3xl font-bold text-ink">{count}</p></div><span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${overdue && count ? 'bg-red-50 text-red-700' : working ? 'bg-amber-50 text-amber-800' : 'bg-brand-tint text-[#07213E]'}`}><StatIcon size={20} /></span></div>;
    })}    </div>
    {isAdmin && <section className="surface-card mt-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="section-title">Beban Kerja PIC</h2><p className="num-tabular mt-1 text-xs text-slate-500">{stats?.unassigned ?? 0} tiket aktif belum ditugaskan</p></div>
        <Link to="/admin/assignments" className="text-sm font-semibold text-brand hover:underline">Atur pembagian tugas →</Link>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {technicians.slice(0, 6).map((tech) => <div key={tech.id} className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5">
          <p className="truncate text-sm font-semibold text-ink">{tech.name}</p>
          <p className="num-tabular mt-1 text-xs text-slate-600">{tech.open_count + tech.in_progress_count} aktif · {tech.open_count} Open · {tech.in_progress_count} In Progress · {tech.overdue_count} SLA lewat</p>
        </div>)}
        {!technicians.length && <p className="text-sm text-slate-500">Belum ada teknisi aktif.</p>}
      </div>
    </section>}
    <section className="surface-card mt-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h2 className="section-title">Tiket terbaru</h2><p className="mt-1 text-xs text-slate-500">{isAgent ? 'Tiket yang Anda tangani dan antrean yang dapat Anda akses; statistik di atas menggunakan cakupan yang sama.' : 'Pantau perkembangan tiket layanan.'}</p></div><Link to={isAgent ? '/tickets?view=queue&status=active' : '/tickets'} className="text-sm font-semibold text-brand hover:underline">Lihat semua →</Link></div>
      <TicketTable tickets={tickets.slice(0, 6)} admin={isAdmin} />
    </section>
  </div>;
}

export function TicketTable({ tickets, admin = false, showAssignee = false, onStatusChange }) {
  if (!tickets.length) return <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 py-12 text-center"><p className="font-semibold text-ink">Belum ada tiket</p><p className="mt-1 text-sm text-slate-500">Tiket yang dibuat akan muncul di sini.</p></div>;
  return <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
    <thead><tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
      <th className="py-2.5 pl-3 pr-4">Nomor / Subjek</th>
      {admin || showAssignee ? <th className="py-2.5 pr-4">PIC / TEKNISI</th> : null}
      {!admin && <th className="py-2.5 pr-4">Pemohon</th>}
      {admin && <th className="py-2.5 pr-4">Pemohon</th>}
      <th className="py-2.5 pr-4">Jenis / Kategori</th><th className="py-2.5 pr-4">Status</th><th className="py-2.5 pr-4">Batas SLA</th><th className="py-2.5 pr-3">Aksi</th>
    </tr></thead>
    <tbody className="divide-y divide-slate-100">{tickets.map((ticket) => <tr key={ticket.id} className={`transition hover:bg-slate-50/70 ${ticket.needs_reply ? 'border-l-4 border-l-[#DCA83B]' : ''}`}>
      <td className="py-3.5 pl-3 pr-4"><Link to={`/tickets/${ticket.id}`} className="font-semibold text-ink hover:text-[#07213E]">{ticket.subject}</Link><p className="mt-1 text-xs text-slate-500"><span className="code-ticket">{ticket.ticket_number}</span>{ticket.needs_reply && <span className="ml-2 rounded-full bg-[#DCA83B] px-2 py-0.5 text-[10px] font-bold text-[#07213E]">Balasan pelapor</span>}{ticket.overdue && <span className="ml-2 font-semibold text-red-700">Overdue</span>}{ticket.last_public_comment_at && <time className="num-tabular ml-2 whitespace-nowrap text-[11px] text-slate-500">Pesan {new Date(ticket.last_public_comment_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}</time>}</p></td>
      {(admin || showAssignee) && <td className="py-3.5 pr-4">{ticket.assigned_name ? <span className="rounded-full bg-brand-tint px-2.5 py-1 text-xs font-semibold text-[#07213E]">{ticket.assigned_name}</span> : <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">Belum ditugaskan</span>}</td>}
      {!admin && <td className="py-3.5 pr-4 text-slate-700">{ticket.creator_name || ticket.reporter_name || '—'}</td>}
      {admin && <td className="py-3.5 pr-4 text-slate-700">{ticket.creator_name || ticket.reporter_name || '—'}</td>}
      <td className="py-3.5 pr-4 capitalize text-slate-700">{ticket.ticket_type}<p className="mt-1 text-xs text-slate-500">{ticket.category_name || '—'}</p></td><td className="py-3.5 pr-4"><StatusBadge status={ticket.status} /></td>
      <td className="num-tabular py-3.5 pr-4 whitespace-nowrap text-slate-600">{ticket.due_at ? new Date(ticket.due_at).toLocaleDateString('id-ID') : '—'}</td><td className="py-3.5 pr-3"><Link to={`/tickets/${ticket.id}`} className="btn-secondary !h-8 px-2.5 text-xs"><Eye size={14} />Detail</Link></td>
    </tr>)}</tbody>
  </table></div>;
}

export function StatusBadge({ status }) {
  const style = status === 'Open' ? 'bg-brand-tint text-brand' : status === 'In Progress' ? 'bg-amber-50 text-amber-800' : status === 'Resolved' ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-700';
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}>{status}</span>;
}
