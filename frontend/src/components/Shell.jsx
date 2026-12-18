import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import NotificationBell from './NotificationBell';

const navClass = ({ isActive }) =>
  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
    isActive ? 'bg-blue-50 text-brand' : 'text-slate-500 hover:bg-slate-50 hover:text-ink'
  }`;

const agentNavClass = (active) =>
  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
    active ? 'bg-blue-50 text-brand' : 'text-slate-500 hover:bg-slate-50 hover:text-ink'
  }`;

export default function Shell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const admin = user?.role === 'admin';
  const agent = user?.role === 'agent';
  const [pendingCount, setPendingCount] = useState(0);
  const [unassignedCount, setUnassignedCount] = useState(0);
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
    return () => { active = false; window.clearInterval(timer); };
  }, [admin]);

  return (
    <div className="min-h-screen bg-canvas md:flex">
      <aside className="border-b border-slate-200 bg-white px-4 py-4 md:fixed md:inset-y-0 md:flex md:w-64 md:flex-col md:border-b-0 md:border-r md:px-5 md:py-7">
        <div className="flex items-center gap-3 px-2">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-lg font-bold text-white">X</div>
          <div><p className="font-bold tracking-tight text-ink">XYZ Helpdesk</p><p className="text-xs text-slate-400">IT Service Portal</p></div>
        </div>
        <p className="mb-2 mt-8 hidden px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400 md:block">Menu utama</p>
        <nav className={`mt-5 flex gap-1 overflow-x-auto md:mt-0 md:flex-col md:overflow-visible ${admin ? 'md:min-h-0 md:flex-1 md:overflow-y-auto' : ''}`}>
          {admin ? <>
            <p className="mb-1 mt-1 hidden px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400 md:block">Operasional</p>
            <NavLink end to="/dashboard" className={navClass}><span>▦</span> Dashboard</NavLink>
            <NavLink to="/admin/validations" className={navClass}><span>✓</span> Validasi Tiket{pendingCount > 0 && <span className="ml-auto rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">{pendingCount}</span>}</NavLink>
            <NavLink to="/admin/assignments" className={navClass}><span>⇄</span> Pembagian Tugas{unassignedCount > 0 && <span className="ml-auto rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">{unassignedCount}</span>}</NavLink>
            <NavLink to="/tickets" className={navClass}><span>▤</span> Semua Tiket</NavLink>
            <NavLink to="/reports" className={navClass}><span>▥</span> Laporan</NavLink>
            <p className="mb-1 mt-5 hidden px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400 md:block">Master & Portal</p>
            <NavLink to="/admin/technicians" className={navClass}><span>♙</span> Teknisi / PIC</NavLink>
            <NavLink to="/categories" className={navClass}><span>◇</span> Master Kategori</NavLink>
            <NavLink to="/admin/faqs" className={navClass}><span>?</span> Kelola FAQ</NavLink>
            <NavLink to="/admin/announcements" className={navClass}><span>▤</span> Pengumuman</NavLink>
            <p className="mb-1 mt-5 hidden px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400 md:block">Sistem</p>
            <NavLink to="/users" className={navClass}><span>♙</span> Manajemen User</NavLink>
            <NavLink to="/admin/audit-logs" className={navClass}><span>▧</span> Audit Log</NavLink>
          </> : agent ? <>
            <NavLink end to="/dashboard" className={navClass}><span>▦</span> Dashboard</NavLink>
            <NavLink to="/tickets?view=mine&assigned_to=me&status=active" className={() => agentNavClass(location.pathname === '/tickets' && view === 'mine')}><span>▣</span> Tugas Saya</NavLink>
            <NavLink to="/tickets?view=queue&status=active" className={() => agentNavClass(location.pathname === '/tickets' && view === 'queue')}><span>▤</span> Antrean Tiket</NavLink>
            <NavLink to="/tickets?view=overdue&overdue=true" className={() => agentNavClass(location.pathname === '/tickets' && view === 'overdue')}><span>◷</span> Melewati SLA</NavLink>
            <NavLink to="/tickets?view=archive&status=archived" className={() => agentNavClass(location.pathname === '/tickets' && view === 'archive')}><span>✓</span> Selesai / Arsip</NavLink>
            <NavLink end to="/password" className={navClass}><span>⚙</span> Ubah password</NavLink>
          </> : <>
            <NavLink end to="/dashboard" className={navClass}><span>▦</span> Dashboard</NavLink>
            <NavLink to="/tickets" className={navClass}><span>▤</span> Riwayat tiket</NavLink>
            <NavLink to="/tickets/new?type=request" className={navClass}><span>＋</span> Buat permintaan</NavLink>
            <NavLink to="/tickets/new?type=issue" className={navClass}><span>⚑</span> Laporkan gangguan</NavLink>
            <NavLink end to="/password" className={navClass}><span>⚙</span> Ubah password</NavLink>
          </>}
        </nav>
        {admin && <div className="mt-auto pt-3">
          <NavLink end to="/password" className={navClass}><span>⚙</span> Ubah password</NavLink>
        </div>}
      </aside>
      <div className="min-w-0 flex-1 md:ml-64">
        <header className="sticky top-0 z-10 flex h-[68px] items-center justify-between border-b border-slate-200 bg-white/90 px-5 backdrop-blur md:px-9">
          <div><p className="text-xs text-slate-400">PT XYZ <span className="mx-1">/</span> Helpdesk IT</p><p className="text-sm font-semibold text-ink">Portal Layanan Teknologi Informasi</p></div>
          <div className="flex items-center gap-3">
            <NotificationBell />
            <div className="hidden text-right sm:block"><p className="text-sm font-semibold text-ink">{user?.name}</p><p className="text-xs capitalize text-slate-400">{user?.role}</p></div>
            <div className="grid h-9 w-9 place-items-center rounded-full bg-blue-100 text-sm font-bold text-brand">{user?.name?.slice(0, 1).toUpperCase()}</div>
            <button onClick={endSession} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">Keluar</button>
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-7 md:px-9 md:py-8"><Outlet context={{ pendingCount }} /></main>
      </div>
    </div>
  );
}
