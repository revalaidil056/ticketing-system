import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import NotificationBell from './NotificationBell';

const navClass = ({ isActive }) =>
  `flex shrink-0 items-center gap-3 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-medium transition ${
    isActive ? 'bg-brand-tint font-semibold text-brand' : 'text-slate-600 hover:bg-slate-100/80 hover:text-ink'
  }`;

const agentNavClass = (active) =>
  `flex shrink-0 items-center gap-3 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-medium transition ${
    active ? 'bg-brand-tint font-semibold text-brand' : 'text-slate-600 hover:bg-slate-100/80 hover:text-ink'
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
    <div className="min-h-screen bg-canvas md:flex">
      <aside className="border-b border-slate-200 bg-white px-4 py-4 md:fixed md:inset-y-0 md:flex md:w-64 md:flex-col md:border-b-0 md:border-r md:px-5 md:py-6">
        <div className="flex items-center gap-3 px-2">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-lg font-bold text-brand-gold ring-1 ring-brand-gold/40">X</div>
          <div className="min-w-0"><p className="truncate font-bold tracking-tight text-ink">XYZ Helpdesk</p><p className="text-xs text-slate-500">IT Service Portal</p></div>
        </div>
        <p className="mb-2 mt-7 hidden px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-500 md:block">Menu utama</p>
        <nav className={`sidebar-scroll mt-4 flex gap-1.5 overflow-x-auto pb-1 md:mt-0 md:flex-col md:overflow-visible md:pb-0 ${admin ? 'md:min-h-0 md:flex-1 md:overflow-y-auto md:pr-1' : ''}`}>
          {admin ? <>
            <p className="mb-1 mt-1 hidden px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-500 md:block">Operasional</p>
            <NavLink end to="/dashboard" className={navClass}><span>▦</span> Dashboard</NavLink>
            <NavLink to="/admin/validations" className={navClass}><span>✓</span> Validasi Tiket{pendingCount > 0 && <span className="num-tabular ml-auto rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">{pendingCount}</span>}</NavLink>
            <NavLink to="/admin/assignments" className={navClass}><span>⇄</span> Pembagian Tugas{unassignedCount > 0 && <span className="num-tabular ml-auto rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">{unassignedCount}</span>}</NavLink>
            <NavLink to="/tickets" className={() => navClass({ isActive: location.pathname === '/tickets' && !new URLSearchParams(location.search).has('status') })}><span>▤</span> Semua Tiket</NavLink>
            <NavLink to="/tickets?view=queue&status=active" className={() => navClass({ isActive: location.pathname === '/tickets' && new URLSearchParams(location.search).get('view') === 'queue' })}><span>▣</span> Antrean Tiket{conversationCounts.needs_reply_queue_count > 0 && <span className="num-tabular ml-auto rounded-full bg-[#DCA83B] px-2 py-0.5 text-[10px] font-bold text-[#07213E]">{conversationCounts.needs_reply_queue_count}</span>}</NavLink>
            <NavLink to="/percakapan" className={navClass}><svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-5 4v-4.7A2.5 2.5 0 0 1 4 13.5z" /><path d="M8 8h8M8 11.5h5" /></svg> Percakapan{conversationCounts.needs_reply_queue_count > 0 && <span className="num-tabular ml-auto rounded-full bg-[#DCA83B] px-2 py-0.5 text-[10px] font-bold text-[#07213E]">{conversationCounts.needs_reply_queue_count}</span>}</NavLink>
            <NavLink to="/reports" className={navClass}><span>▥</span> Laporan</NavLink>
            <p className="mb-1 mt-5 hidden px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-500 md:block">Master & Portal</p>
            <NavLink to="/admin/technicians" className={navClass}><span>♙</span> Teknisi / PIC</NavLink>
            <NavLink to="/categories" className={navClass}><span>◇</span> Master Kategori</NavLink>
            <NavLink to="/admin/faqs" className={navClass}><span>?</span> Kelola FAQ</NavLink>
            <NavLink to="/admin/announcements" className={navClass}><span>▤</span> Pengumuman</NavLink>
            <p className="mb-1 mt-5 hidden px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-500 md:block">Sistem</p>
            <NavLink to="/users" className={navClass}><span>♙</span> Manajemen User</NavLink>
            <NavLink to="/admin/audit-logs" className={navClass}><span>▧</span> Audit Log</NavLink>
          </> : agent ? <>
            <NavLink end to="/dashboard" className={navClass}><span>▦</span> Dashboard</NavLink>
            <NavLink to="/tickets?view=mine&assigned_to=me&status=active" className={() => agentNavClass(location.pathname === '/tickets' && view === 'mine')}><span>▣</span> Tugas Saya{conversationCounts.needs_reply_mine_count > 0 && <span className="num-tabular ml-auto rounded-full bg-[#DCA83B] px-2 py-0.5 text-[10px] font-bold text-[#07213E]">{conversationCounts.needs_reply_mine_count}</span>}</NavLink>
            <NavLink to="/tickets?view=queue&status=active" className={() => agentNavClass(location.pathname === '/tickets' && view === 'queue')}><span>▤</span> Antrean Tiket{conversationCounts.needs_reply_queue_count > 0 && <span className="num-tabular ml-auto rounded-full bg-[#DCA83B] px-2 py-0.5 text-[10px] font-bold text-[#07213E]">{conversationCounts.needs_reply_queue_count}</span>}</NavLink>
            <NavLink to="/percakapan" className={navClass}><svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-5 4v-4.7A2.5 2.5 0 0 1 4 13.5z" /><path d="M8 8h8M8 11.5h5" /></svg> Percakapan{conversationCounts.needs_reply_mine_count > 0 && <span className="num-tabular ml-auto rounded-full bg-[#DCA83B] px-2 py-0.5 text-[10px] font-bold text-[#07213E]">{conversationCounts.needs_reply_mine_count}</span>}</NavLink>
            <NavLink to="/tickets?view=overdue&overdue=true" className={() => agentNavClass(location.pathname === '/tickets' && view === 'overdue')}><span>◷</span> Melewati SLA</NavLink>
            <NavLink to="/tickets?view=archive&status=archived" className={() => agentNavClass(location.pathname === '/tickets' && view === 'archive')}><span>✓</span> Selesai / Arsip</NavLink>
            <NavLink end to="/password" className={navClass}><span>⚙</span> Ubah password</NavLink>
          </> : null}
        </nav>
        {admin && <div className="mt-auto pt-3">
          <NavLink end to="/password" className={navClass}><span>⚙</span> Ubah password</NavLink>
        </div>}
      </aside>
      <div className="min-w-0 flex-1 md:ml-64">
        <header className="sticky top-0 z-10 flex h-[68px] items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 md:px-9">
          <div className="min-w-0"><p className="truncate text-xs text-slate-500">PT XYZ <span className="mx-1">/</span> Helpdesk IT</p><p className="truncate text-sm font-semibold text-ink">Portal Layanan Teknologi Informasi</p></div>
          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
            <NotificationBell />
            <div className="hidden text-right sm:block"><p className="text-sm font-semibold text-ink">{user?.name}</p><p className="text-xs capitalize text-slate-500">{user?.role}</p></div>
            <div className="grid h-10 w-10 place-items-center rounded-full bg-brand-tint text-sm font-bold text-brand">{user?.name?.slice(0, 1).toUpperCase()}</div>
            <button onClick={endSession} className="inline-flex h-10 items-center rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50">Keluar</button>
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-7 md:px-9 md:py-8"><Outlet context={{ pendingCount }} /></main>
      </div>
    </div>
  );
}
