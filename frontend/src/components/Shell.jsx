import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import NotificationBell from './NotificationBell';
import {
  Archive,
  ArrowLeftRight,
  BarChart3,
  CheckCircle2,
  Clock,
  FileText,
  HelpCircle,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Megaphone,
  MessageSquare,
  Tag,
  Ticket,
  UserCheck,
  UsersIcon
} from './Icons';

const navClass = ({ isActive }) =>
  `flex shrink-0 items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA83B] ${
    isActive
      ? 'border-l-2 border-[#DCA83B] bg-white/10 font-semibold text-white'
      : 'border-l-2 border-transparent text-slate-200/90 hover:bg-white/10 hover:text-white'
  }`;

const agentNavClass = (active) =>
  `flex shrink-0 items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA83B] ${
    active
      ? 'border-l-2 border-[#DCA83B] bg-white/10 font-semibold text-white'
      : 'border-l-2 border-transparent text-slate-200/90 hover:bg-white/10 hover:text-white'
  }`;

export default function Shell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const admin = user?.role === 'admin';
  const agent = user?.role === 'agent';
  const [pendingCount, setPendingCount] = useState(0);
  const [unassignedCount, setUnassignedCount] = useState(0);
  const [conversationCounts, setConversationCounts] = useState({ needs_reply_mine_count: 0, needs_reply_queue_count: 0 });
  const view = new URLSearchParams(location.search).get('view');
  const endSession = () => {
    logout();
    navigate('/login');
  };
  useEffect(() => {
    if (!admin) return undefined;
    let active = true;
    const loadCounts = () => {
      api.get('/admin/ticket-validations')
        .then(({ data }) => { if (active) setPendingCount(data.pendingCount || 0); })
        .catch((error) => console.error('Gagal mengambil jumlah validasi tiket:', error.message));
      api.get('/admin/assignments', { params: { assignment: 'unassigned', limit: 1 } })
        .then(({ data }) => { if (active) setUnassignedCount(data.unassignedCount || 0); })
        .catch((error) => console.error('Gagal mengambil jumlah tiket tanpa PIC:', error.message));
    };
    loadCounts();
    const timer = window.setInterval(loadCounts, 30000);
    const refreshCounts = () => loadCounts();
    window.addEventListener('admin-counts-refresh', refreshCounts);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('admin-counts-refresh', refreshCounts);
    };
  }, [admin]);

  useEffect(() => {
    if (!admin && !agent) return undefined;
    let active = true;
    let retryTimer;
    let debounceTimer;
    let controller;
    const loadConversationCounts = () => {
      api.get('/tickets/summary')
        .then(({ data }) => { if (active) setConversationCounts(data.data); })
        .catch((error) => console.error('Gagal mengambil jumlah percakapan:', error.message));
    };
    const scheduleCountRefresh = () => {
      window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(loadConversationCounts, 700);
    };
    const onCountRefresh = () => scheduleCountRefresh();
    window.addEventListener('conversation-counts-refresh', onCountRefresh);
    loadConversationCounts();

    const connect = async () => {
      controller = new AbortController();
      try {
        const token = localStorage.getItem('ticketing_token');
        const response = await fetch('/api/tickets/events', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          signal: controller.signal
        });
        if (!response.ok || !response.body) throw new Error(`SSE internal gagal (${response.status})`);
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (active) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let boundary = buffer.indexOf('\n\n');
          while (boundary >= 0) {
            const block = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            const eventType = block.match(/^event:\s*(.+)$/m)?.[1]?.trim();
            const dataLine = block.match(/^data:\s*(.+)$/m)?.[1];
            if (eventType && dataLine) {
              try {
                const eventData = JSON.parse(dataLine);
                window.dispatchEvent(new CustomEvent('internal-ticket-event', { detail: eventData }));
                scheduleCountRefresh();
              } catch (error) {
                console.error('Event percakapan internal tidak valid:', error.message);
              }
            }
            boundary = buffer.indexOf('\n\n');
          }
        }
      } catch (error) {
        if (active && error.name !== 'AbortError') console.error('Koneksi SSE internal terputus:', error.message);
      } finally {
        if (active) retryTimer = window.setTimeout(connect, 2500);
      }
    };
    connect();
    return () => {
      active = false;
      controller?.abort();
      window.clearTimeout(retryTimer);
      window.clearTimeout(debounceTimer);
      window.removeEventListener('conversation-counts-refresh', onCountRefresh);
    };
  }, [admin, agent]);

  return (
    <div className="min-h-screen overflow-x-hidden bg-canvas md:flex">
      <aside className="border-b border-white/10 bg-[#07213E] px-4 py-4 text-slate-200 md:fixed md:inset-y-0 md:flex md:w-64 md:flex-col md:border-b-0 md:border-r md:border-white/10 md:px-4 md:py-5">
        <div className="flex items-center gap-3 px-2">
          <img src="/logo-kemenimipas.png" alt="Logo Kemenimipas" className="h-9 w-9 shrink-0 rounded-full object-contain ring-1 ring-[#DCA83B]/35" />
          <div className="min-w-0">
            <p className="truncate font-bold tracking-tight text-white">Helpdesk Pusdatin</p>
            <p className="truncate text-xs text-[#DCA83B]">Kemenimipas · Layanan TI</p>
          </div>
        </div>
        <p className="mb-2 mt-6 hidden px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400 md:block">Menu utama</p>
        <nav className={`sidebar-scroll-dark mt-3 flex gap-1.5 overflow-x-auto pb-1 md:mt-0 md:flex-col md:gap-1 md:overflow-visible md:pb-0 ${admin ? 'md:min-h-0 md:flex-1 md:overflow-y-auto md:pr-1' : ''}`}>
          {admin ? <>
            <p className="mb-1 mt-1 hidden px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400 md:block">Operasional</p>
            <NavLink end to="/dashboard" className={navClass}><LayoutDashboard size={16} /> Dashboard</NavLink>
            <NavLink to="/admin/validations" className={navClass}><CheckCircle2 size={16} /> Validasi Tiket{pendingCount > 0 && <span className="num-tabular ml-auto rounded-full bg-red-500/20 px-2 py-0.5 text-[10px] font-bold text-red-200 ring-1 ring-red-400/30">{pendingCount}</span>}</NavLink>
            <NavLink to="/admin/assignments" className={navClass}><ArrowLeftRight size={16} /> Pembagian Tugas{unassignedCount > 0 && <span className="num-tabular ml-auto rounded-full bg-[#DCA83B] px-2 py-0.5 text-[10px] font-bold text-[#07213E]">{unassignedCount}</span>}</NavLink>
            <NavLink to="/tickets" className={() => navClass({ isActive: location.pathname === '/tickets' && !new URLSearchParams(location.search).has('status') })}><Ticket size={16} /> Semua Tiket</NavLink>
            <NavLink to="/tickets?view=overdue&overdue=true" className={() => navClass({ isActive: location.pathname === '/tickets' && view === 'overdue' })}><Clock size={16} /> Melewati SLA</NavLink>
            <NavLink to="/reports" className={navClass}><BarChart3 size={16} /> Laporan</NavLink>
            <p className="mb-1 mt-5 hidden px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400 md:block">Master &amp; Portal</p>
            <NavLink to="/admin/technicians" className={navClass}><UserCheck size={16} /> Teknisi / PIC</NavLink>
            <NavLink to="/categories" className={navClass}><Tag size={16} /> Master Kategori</NavLink>
            <NavLink to="/admin/faqs" className={navClass}><HelpCircle size={16} /> Kelola FAQ</NavLink>
            <NavLink to="/admin/announcements" className={navClass}><Megaphone size={16} /> Pengumuman</NavLink>
            <p className="mb-1 mt-5 hidden px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400 md:block">Sistem</p>
            <NavLink to="/users" className={navClass}><UsersIcon size={16} /> Manajemen User</NavLink>
            <NavLink to="/admin/audit-logs" className={navClass}><FileText size={16} /> Audit Log</NavLink>
          </> : agent ? <>
            <NavLink end to="/dashboard" className={navClass}><LayoutDashboard size={16} /> Dashboard</NavLink>
            <NavLink to="/tickets?view=mine&assigned_to=me&status=active" className={() => agentNavClass(location.pathname === '/tickets' && view === 'mine')}><UserCheck size={16} /> Tugas Saya{conversationCounts.needs_reply_mine_count > 0 && <span className="num-tabular ml-auto rounded-full bg-[#DCA83B] px-2 py-0.5 text-[10px] font-bold text-[#07213E]">{conversationCounts.needs_reply_mine_count}</span>}</NavLink>
            <NavLink to="/percakapan" className={navClass}><MessageSquare size={16} /> Percakapan{conversationCounts.needs_reply_mine_count > 0 && <span className="num-tabular ml-auto rounded-full bg-[#DCA83B] px-2 py-0.5 text-[10px] font-bold text-[#07213E]">{conversationCounts.needs_reply_mine_count}</span>}</NavLink>
            <NavLink to="/tickets?view=overdue&overdue=true" className={() => agentNavClass(location.pathname === '/tickets' && view === 'overdue')}><Clock size={16} /> Melewati SLA</NavLink>
            <NavLink to="/tickets?view=archive&status=archived" className={() => agentNavClass(location.pathname === '/tickets' && view === 'archive')}><Archive size={16} /> Selesai / Arsip</NavLink>
            <NavLink end to="/password" className={navClass}><KeyRound size={16} /> Ubah password</NavLink>
          </> : null}
        </nav>
        {admin && <div className="mt-auto border-t border-white/10 pt-3">
          <NavLink end to="/password" className={navClass}><KeyRound size={16} /> Ubah password</NavLink>
        </div>}
      </aside>
      <div className="min-w-0 flex-1 md:ml-64">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur sm:px-6 md:px-9">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-slate-500">Kemenimipas / Pusdatin Helpdesk</p>
            <p className="truncate text-sm font-semibold text-ink">Helpdesk Pusdatin Kemenimipas</p>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <NotificationBell />
            <div className="hidden text-right sm:block"><p className="text-sm font-semibold text-ink">{user?.name}</p><p className="text-xs capitalize text-slate-500">{user?.role}</p></div>
            <div className="grid h-9 w-9 place-items-center rounded-full bg-brand-tint text-xs font-bold text-[#07213E]">{user?.name?.slice(0, 1).toUpperCase()}</div>
            <button onClick={endSession} className="btn-secondary !h-9 px-3 text-xs"><LogOut size={15} />Keluar</button>
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-7 md:px-9 md:py-8"><Outlet context={{ pendingCount }} /></main>
      </div>
    </div>
  );
}
