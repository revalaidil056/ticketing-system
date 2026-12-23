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
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const requests = [
      api.get('/tickets', { params: { limit: 6 } }).then(({ data }) => setTickets(data.data)),
      api.get('/tickets/stats').then(({ data }) => setStats(data.data))
    ];
    if (isAdmin) requests.push(api.get('/admin/technicians', { params: { active_only: true } }).then(({ data }) => setTechnicians(data.data)));
    Promise.all(requests)
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [isAgent, isAdmin]);
  const cards = isAgent ? [
    ['Total Tiket', stats?.total ?? 0],
    ['Open', stats?.open ?? 0],
    ['In Progress', stats?.in_progress ?? 0],
    ['Terselesaikan', stats?.resolved ?? 0],
    ['Tiket Ditutup', stats?.closed ?? 0],
    ['Melewati SLA', stats?.overdue ?? 0]
  ] : isAdmin ? [
    ['Menunggu Validasi', pendingCount],
    ['Open', stats?.open ?? 0],
    ['In Progress', stats?.in_progress ?? 0],
    ['Terselesaikan', stats?.resolved ?? 0],
    ['Tiket Ditutup', stats?.closed ?? 0],
    ['Melewati SLA', stats?.overdue ?? 0]
  ] : [];
  return <div className="space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="page-title">Halo, {user.name.split(' ')[0]}</h1>
        <p className="mt-1 text-sm text-slate-600">{isAgent ? 'Ringkasan tugas aktif dan percakapan yang perlu ditindaklanjuti.' : 'Ringkasan aktivitas layanan Helpdesk Pusdatin.'}</p>
      </div>
    </div>
    {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">{cards.map(([label, count], i) => {
      const numericCount = Number(count || 0);
      const overdue = label === 'Melewati SLA';
      const actionPending = label === 'Menunggu Validasi';
      const StatIcon = statIcons[i % statIcons.length];
      const cardStyle = overdue && numericCount > 0
        ? 'border-red-200 bg-red-50/70'
        : actionPending && numericCount > 0
          ? 'border-amber-200 bg-amber-50'
          : 'border-slate-200/90 bg-white';
      const labelStyle = overdue && numericCount > 0
        ? 'text-red-800'
        : actionPending && numericCount > 0
          ? 'text-[#92400E]'
          : 'text-slate-600';
      const iconStyle = overdue && numericCount > 0
        ? 'text-red-700'
        : actionPending && numericCount > 0
          ? 'text-[#92400E]'
          : 'text-slate-500';
      const valueStyle = overdue && numericCount > 0 ? 'text-red-900' : 'text-[#07213E]';
      return <div key={label} className={`flex h-full min-h-0 flex-col justify-between rounded-xl border p-4 ${cardStyle}`}>
        <div className="flex items-center justify-between gap-3">
          <p className={`text-sm font-medium leading-snug ${labelStyle}`}>{label}</p>
          <StatIcon size={16} aria-hidden="true" className={`shrink-0 ${iconStyle}`} />
        </div>
        <p className={`num-tabular mt-2.5 text-2xl font-bold leading-none tracking-tight ${valueStyle}`}>{loading ? '-' : count}</p>
      </div>;
    })}</div>
    {isAdmin && <section className="rounded-xl border border-slate-200/90 bg-white p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div><h2 className="section-title">Beban Kerja PIC</h2><p className="num-tabular mt-0.5 text-xs text-slate-600">{stats?.unassigned ?? 0} tiket aktif belum ditugaskan</p></div>
        <Link to="/admin/assignments" className="text-sm font-semibold text-[#07213E] hover:underline">Atur Pembagian Tugas</Link>
      </div>
      {technicians.length > 0 ? (
        <div className="grid grid-cols-1 divide-y divide-slate-200 md:grid-cols-3 md:divide-x md:divide-y-0">
          {technicians.slice(0, 6).map((tech, idx) => <div key={tech.id} className={`flex flex-col gap-1.5 py-3 md:px-4 md:py-2 ${idx % 3 === 0 ? 'md:pl-0' : ''} ${idx % 3 === 2 ? 'md:pr-0' : ''} ${idx >= 3 ? 'md:border-t md:border-slate-200 md:pt-3' : ''}`}>
            <p className="truncate text-sm font-semibold text-ink">{tech.name}</p>
            <div className="num-tabular flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
              <span className="whitespace-nowrap">{tech.open_count + tech.in_progress_count} aktif</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span className="whitespace-nowrap">{tech.open_count} Open</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span className="whitespace-nowrap">{tech.in_progress_count} In Progress</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span className={`whitespace-nowrap ${tech.overdue_count > 0 ? 'font-semibold text-red-700' : ''}`}>{tech.overdue_count} SLA lewat</span>
            </div>
          </div>)}
        </div>
      ) : (
        <p className="py-2 text-sm text-slate-500">{loading ? 'Memuat beban kerja...' : 'Belum ada teknisi aktif.'}</p>
      )}
    </section>}
    <section className="rounded-xl border border-slate-200/90 bg-white p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="section-title">Tiket Terbaru</h2><p className="mt-0.5 text-xs text-slate-600">{isAgent ? 'Tiket yang Anda tangani dan antrean yang dapat Anda akses. Statistik di atas menggunakan cakupan yang sama.' : 'Pantau perkembangan tiket layanan.'}</p></div>
        <Link to={isAgent ? '/tickets?view=queue&status=active' : '/tickets'} className="text-sm font-semibold text-[#07213E] hover:underline">Lihat Semua</Link>
      </div>
      {loading ? <p className="py-8 text-center text-sm text-slate-500">Memuat tiket...</p> : <TicketTable tickets={tickets.slice(0, 6)} admin={isAdmin} />}
    </section>
  </div>;
}

export function TicketTable({ tickets, admin = false, showAssignee = false }) {
  if (!tickets.length) return <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 py-12 text-center"><p className="font-semibold text-ink">Belum ada tiket</p><p className="mt-1 text-sm text-slate-500">Tiket yang dibuat akan muncul di sini.</p></div>;
  return <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
    <thead><tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
      <th className="py-2.5 pl-3 pr-4">Nomor / Subjek</th>
      {admin || showAssignee ? <th className="py-2.5 pr-4">PIC / Teknisi</th> : null}
      <th className="py-2.5 pr-4">Pemohon</th>
      <th className="py-2.5 pr-4">Jenis / Kategori</th><th className="py-2.5 pr-4">Status</th><th className="py-2.5 pr-4">Batas SLA</th><th className="py-2.5 pr-3">Aksi</th>
    </tr></thead>
    <tbody className="divide-y divide-slate-100">{tickets.map((ticket) => <tr key={ticket.id} className={`transition hover:bg-slate-50/70 ${ticket.needs_reply ? 'border-l-4 border-l-[#DCA83B]' : ''}`}>
      <td className="py-3.5 pl-3 pr-4">
        <Link to={`/tickets/${ticket.id}`} className="font-semibold text-ink hover:text-[#07213E]">{ticket.subject}</Link>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
          <span className="code-ticket">{ticket.ticket_number}</span>
          {ticket.last_public_comment_at && <time className="num-tabular whitespace-nowrap text-xs text-slate-500">· Pesan {new Date(ticket.last_public_comment_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}</time>}
          {ticket.needs_reply && <span className="rounded-full bg-[#DCA83B] px-2 py-0.5 text-[11px] font-bold text-[#07213E]">Balasan pelapor</span>}
          {ticket.overdue && <span className="font-semibold text-red-700">Overdue</span>}
        </div>
      </td>
      {(admin || showAssignee) && <td className="py-3.5 pr-4">
        {ticket.assigned_name ? (
          <span className="font-medium text-slate-800">{ticket.assigned_name}</span>
        ) : (
          <span className="text-xs font-medium text-[#92400E]">Belum ditugaskan</span>
        )}
      </td>}
      <td className="py-3.5 pr-4 text-slate-700">{ticket.creator_name || ticket.reporter_name || '-'}</td>
      <td className="py-3.5 pr-4 capitalize text-slate-700">{ticket.ticket_type}<p className="mt-1 text-xs text-slate-500">{ticket.category_name || '-'}</p></td><td className="py-3.5 pr-4"><StatusBadge status={ticket.status} /></td>
      <td className="num-tabular py-3.5 pr-4 whitespace-nowrap text-slate-600">{ticket.due_at ? new Date(ticket.due_at).toLocaleDateString('id-ID') : '-'}</td><td className="py-3.5 pr-3"><Link to={`/tickets/${ticket.id}`} className="btn-secondary !h-8 px-2.5 text-xs"><Eye size={14} aria-hidden="true" />Detail</Link></td>
    </tr>)}</tbody>
  </table></div>;
}

export function StatusBadge({ status }) {
  const style = status === 'Open' ? 'bg-brand-tint text-brand' : status === 'In Progress' ? 'bg-amber-50 text-amber-800' : status === 'Resolved' ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-700';
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}>{status}</span>;
}
