import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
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

const normalizeMenuPath = (path) => path.replace(/\/+$/, '') || '/';

const getActiveMenuKey = (items, location) => {
  const currentPath = normalizeMenuPath(location.pathname || '/');
  const currentParams = new URLSearchParams(location.search);
  let activeKey = null;
  let bestScore = -1;
  items.forEach((item) => {
    const queryIndex = item.to.indexOf('?');
    const rawPath = queryIndex >= 0 ? item.to.slice(0, queryIndex) : item.to;
    const rawSearch = queryIndex >= 0 ? item.to.slice(queryIndex + 1) : '';
    const itemPath = normalizeMenuPath(rawPath);
    const itemParams = [...new URLSearchParams(rawSearch).entries()];
    let score = -1;
    if (itemParams.length > 0) {
      const paramsMatch = itemParams.every(([key, value]) => currentParams.get(key) === value);
      if (paramsMatch && currentPath === itemPath) score = 10000 + itemParams.length * 100 + itemPath.length;
    } else if (currentPath === itemPath) {
      score = 5000 + itemPath.length;
    } else if (itemPath !== '/' && currentPath.startsWith(`${itemPath}/`)) {
      score = itemPath.length;
    }
    if (score > bestScore) {
      bestScore = score;
      activeKey = item.key;
    }
  });
  return activeKey;
};

const ADMIN_NAV_ITEMS = [
  { key: 'dashboard', to: '/dashboard' },
  { key: 'validations', to: '/admin/validations' },
  { key: 'assignments', to: '/admin/assignments' },
  { key: 'tickets', to: '/tickets' },
  { key: 'sla', to: '/tickets?view=overdue&overdue=true' },
  { key: 'reports', to: '/reports' },
  { key: 'technicians', to: '/admin/technicians' },
  { key: 'categories', to: '/categories' },
  { key: 'faqs', to: '/admin/faqs' },
  { key: 'announcements', to: '/admin/announcements' },
  { key: 'users', to: '/users' },
  { key: 'audit-logs', to: '/admin/audit-logs' },
  { key: 'password', to: '/password' },
];

const AGENT_NAV_ITEMS = [
  { key: 'dashboard', to: '/dashboard' },
  { key: 'mine', to: '/tickets?view=mine&assigned_to=me&status=active' },
  { key: 'conversations', to: '/percakapan' },
  { key: 'sla', to: '/tickets?view=overdue&overdue=true' },
  { key: 'archive', to: '/tickets?view=archive&status=archived' },
  { key: 'password', to: '/password' },
];

const ADMIN_OPERASIONAL_PATHS = ['/dashboard', '/admin/validations', '/admin/assignments', '/tickets', '/reports'];
const AGENT_OPERASIONAL_PATHS = ['/dashboard', '/tickets', '/percakapan'];

const navClass = ({ isActive }) =>
  `flex min-h-[44px] shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA83B] md:min-h-0 ${
    isActive
      ? 'border-l-2 border-[#DCA83B] bg-white/10 font-semibold text-white'
      : 'border-l-2 border-transparent text-slate-200/90 hover:bg-white/10 hover:text-white'
  }`;

const agentNavClass = (active) =>
  `flex min-h-[44px] shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA83B] md:min-h-0 ${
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
  const [operasionalOpen, setOperasionalOpen] = useState(() => {
    try {
      const stored = localStorage.getItem('sidebar_operasional_open');
      return stored === null ? true : stored === 'true';
    } catch {
      return true;
    }
  });
  const [isDesktop, setIsDesktop] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches);
  const navItems = admin ? ADMIN_NAV_ITEMS : agent ? AGENT_NAV_ITEMS : [];
  const activeKey = getActiveMenuKey(navItems, location);
  const operasionalTabIndex = operasionalOpen || !isDesktop ? undefined : -1;
  const toggleOperasional = () => {
    setOperasionalOpen((prev) => {
      const next = !prev;
      try { localStorage.setItem('sidebar_operasional_open', String(next)); } catch { /* localStorage tidak tersedia */ }
      return next;
    });
  };
  useEffect(() => {
    const operationalPaths = admin ? ADMIN_OPERASIONAL_PATHS : agent ? AGENT_OPERASIONAL_PATHS : [];
    const currentPath = normalizeMenuPath(location.pathname || '/');
    const inOperationalGroup = operationalPaths.some((path) => currentPath === path || currentPath.startsWith(`${path}/`));
    if (inOperationalGroup) setOperasionalOpen(true);
  }, [location.pathname, location.search, admin, agent]);
  useEffect(() => {
    const mediaQuery = window.matchMedia('(min-width: 768px)');
    const handleChange = (event) => setIsDesktop(event.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);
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
      <aside className="border-b border-white/10 bg-[#07213E] px-3 py-3 text-slate-200 md:fixed md:inset-y-0 md:flex md:w-64 md:flex-col md:border-b-0 md:border-r md:border-white/10 md:px-3.5 md:py-4">
        <div className="flex items-center gap-3 px-2">
          <img src="/logo-kemenimipas.png" width="36" height="36" alt="Logo Kementerian Imigrasi dan Pemasyarakatan" className="h-9 w-9 shrink-0 rounded-full object-contain ring-1 ring-[#DCA83B]/40" />
          <div className="min-w-0">
            <p className="truncate font-bold tracking-tight text-white">Helpdesk Pusdatin</p>
            <p className="truncate text-xs text-[#DCA83B]">Kemenimipas · Layanan TI</p>
          </div>
        </div>
        <nav aria-label="Navigasi internal" className={`sidebar-scroll mt-3 flex gap-1.5 overflow-x-auto pb-1 md:mt-4 md:flex-col md:gap-0.5 md:overflow-visible md:pb-0 ${admin ? 'md:min-h-0 md:flex-1 md:overflow-y-auto md:pr-1' : ''}`}>
          {admin ? <>
            <button type="button" onClick={toggleOperasional} aria-expanded={operasionalOpen} aria-controls="sidebar-group-operasional" className="mb-1 hidden w-full items-center justify-between px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-300 md:flex">
              Operasional
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 transition-transform ${operasionalOpen ? 'rotate-180' : ''}`}><path d="m6 9 6 6 6-6" /></svg>
            </button>
            <div id="sidebar-group-operasional" className={`grid transition-all duration-200 ${operasionalOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'} max-md:contents`}>
              <div className="overflow-hidden max-md:contents">
                <Link to="/dashboard" className={navClass({ isActive: activeKey === 'dashboard' })} aria-current={activeKey === 'dashboard' ? 'page' : undefined} tabIndex={operasionalTabIndex}><LayoutDashboard size={16} aria-hidden="true" /> Dashboard</Link>
                <Link to="/admin/validations" className={navClass({ isActive: activeKey === 'validations' })} aria-current={activeKey === 'validations' ? 'page' : undefined} tabIndex={operasionalTabIndex}><CheckCircle2 size={16} aria-hidden="true" /> Validasi Tiket{pendingCount > 0 && <span className="num-tabular ml-auto rounded-full bg-red-500/20 px-2 py-0.5 text-[11px] font-bold text-red-200 ring-1 ring-red-400/30">{pendingCount}</span>}</Link>
                <Link to="/admin/assignments" className={navClass({ isActive: activeKey === 'assignments' })} aria-current={activeKey === 'assignments' ? 'page' : undefined} tabIndex={operasionalTabIndex}><ArrowLeftRight size={16} aria-hidden="true" /> Pembagian Tugas{unassignedCount > 0 && <span className="num-tabular ml-auto rounded-full bg-[#DCA83B] px-2 py-0.5 text-[11px] font-bold text-[#07213E]">{unassignedCount}</span>}</Link>
                <Link to="/tickets" className={navClass({ isActive: activeKey === 'tickets' })} aria-current={activeKey === 'tickets' ? 'page' : undefined} tabIndex={operasionalTabIndex}><Ticket size={16} aria-hidden="true" /> Semua Tiket</Link>
                <Link to="/tickets?view=overdue&overdue=true" className={navClass({ isActive: activeKey === 'sla' })} aria-current={activeKey === 'sla' ? 'page' : undefined} tabIndex={operasionalTabIndex}><Clock size={16} aria-hidden="true" /> Melewati SLA</Link>
                <Link to="/reports" className={navClass({ isActive: activeKey === 'reports' })} aria-current={activeKey === 'reports' ? 'page' : undefined} tabIndex={operasionalTabIndex}><BarChart3 size={16} aria-hidden="true" /> Laporan</Link>
              </div>
            </div>
            <p className="mb-1 mt-2.5 hidden px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-300 md:block">Master &amp; Portal</p>
            <Link to="/admin/technicians" className={navClass({ isActive: activeKey === 'technicians' })} aria-current={activeKey === 'technicians' ? 'page' : undefined}><UserCheck size={16} aria-hidden="true" /> Teknisi / PIC</Link>
            <Link to="/categories" className={navClass({ isActive: activeKey === 'categories' })} aria-current={activeKey === 'categories' ? 'page' : undefined}><Tag size={16} aria-hidden="true" /> Master Kategori</Link>
            <Link to="/admin/faqs" className={navClass({ isActive: activeKey === 'faqs' })} aria-current={activeKey === 'faqs' ? 'page' : undefined}><HelpCircle size={16} aria-hidden="true" /> Kelola FAQ</Link>
            <Link to="/admin/announcements" className={navClass({ isActive: activeKey === 'announcements' })} aria-current={activeKey === 'announcements' ? 'page' : undefined}><Megaphone size={16} aria-hidden="true" /> Pengumuman</Link>
            <p className="mb-1 mt-2.5 hidden px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-300 md:block">Sistem</p>
            <Link to="/users" className={navClass({ isActive: activeKey === 'users' })} aria-current={activeKey === 'users' ? 'page' : undefined}><UsersIcon size={16} aria-hidden="true" /> Manajemen User</Link>
            <Link to="/admin/audit-logs" className={navClass({ isActive: activeKey === 'audit-logs' })} aria-current={activeKey === 'audit-logs' ? 'page' : undefined}><FileText size={16} aria-hidden="true" /> Audit Log</Link>
          </> : agent ? <>
            <button type="button" onClick={toggleOperasional} aria-expanded={operasionalOpen} aria-controls="sidebar-group-operasional" className="mb-1 hidden w-full items-center justify-between px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-300 md:flex">
              Operasional
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 transition-transform ${operasionalOpen ? 'rotate-180' : ''}`}><path d="m6 9 6 6 6-6" /></svg>
            </button>
            <div id="sidebar-group-operasional" className={`grid transition-all duration-200 ${operasionalOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'} max-md:contents`}>
              <div className="overflow-hidden max-md:contents">
                <Link to="/dashboard" className={navClass({ isActive: activeKey === 'dashboard' })} aria-current={activeKey === 'dashboard' ? 'page' : undefined} tabIndex={operasionalTabIndex}><LayoutDashboard size={16} aria-hidden="true" /> Dashboard</Link>
                <Link to="/tickets?view=mine&assigned_to=me&status=active" className={agentNavClass(activeKey === 'mine')} aria-current={activeKey === 'mine' ? 'page' : undefined} tabIndex={operasionalTabIndex}><UserCheck size={16} aria-hidden="true" /> Tugas Saya{conversationCounts.needs_reply_mine_count > 0 && <span className="num-tabular ml-auto rounded-full bg-[#DCA83B] px-2 py-0.5 text-[11px] font-bold text-[#07213E]">{conversationCounts.needs_reply_mine_count}</span>}</Link>
                <Link to="/percakapan" className={navClass({ isActive: activeKey === 'conversations' })} aria-current={activeKey === 'conversations' ? 'page' : undefined} tabIndex={operasionalTabIndex}><MessageSquare size={16} aria-hidden="true" /> Percakapan{conversationCounts.needs_reply_mine_count > 0 && <span className="num-tabular ml-auto rounded-full bg-[#DCA83B] px-2 py-0.5 text-[11px] font-bold text-[#07213E]">{conversationCounts.needs_reply_mine_count}</span>}</Link>
                <Link to="/tickets?view=overdue&overdue=true" className={agentNavClass(activeKey === 'sla')} aria-current={activeKey === 'sla' ? 'page' : undefined} tabIndex={operasionalTabIndex}><Clock size={16} aria-hidden="true" /> Melewati SLA</Link>
                <Link to="/tickets?view=archive&status=archived" className={agentNavClass(activeKey === 'archive')} aria-current={activeKey === 'archive' ? 'page' : undefined} tabIndex={operasionalTabIndex}><Archive size={16} aria-hidden="true" /> Selesai / Arsip</Link>
              </div>
            </div>
            <p className="mb-1 mt-2.5 hidden px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-300 md:block">Sistem</p>
            <Link to="/password" className={navClass({ isActive: activeKey === 'password' })} aria-current={activeKey === 'password' ? 'page' : undefined}><KeyRound size={16} aria-hidden="true" /> Ubah Password</Link>
          </> : null}
        </nav>
        {admin && <div className="mt-auto border-t border-white/10 pt-2.5">
          <Link to="/password" className={navClass({ isActive: activeKey === 'password' })} aria-current={activeKey === 'password' ? 'page' : undefined}><KeyRound size={16} aria-hidden="true" /> Ubah Password</Link>
        </div>}
      </aside>
      <div className="min-w-0 flex-1 md:ml-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200/90 bg-white px-4 sm:px-6 md:px-9">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-slate-500">Kemenimipas / Pusdatin Helpdesk</p>
            <p className="truncate text-sm font-semibold text-[#07213E]">Helpdesk Pusdatin Kemenimipas</p>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <NotificationBell />
            <div className="hidden text-right sm:block"><p className="text-sm font-semibold text-ink">{user?.name}</p><p className="text-xs capitalize text-slate-500">{user?.role}</p></div>
            <div className="hidden h-9 w-9 place-items-center rounded-full bg-brand-tint text-xs font-bold text-[#07213E] sm:grid" aria-hidden="true">{user?.name?.slice(0, 1).toUpperCase()}</div>
            <button type="button" onClick={endSession} className="btn-secondary !h-11 min-w-[44px] px-3 text-xs sm:!h-9 sm:min-w-0"><LogOut size={15} aria-hidden="true" />Keluar</button>
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-7 md:px-9 md:py-8"><Outlet context={{ pendingCount }} /></main>
      </div>
    </div>
  );
}
