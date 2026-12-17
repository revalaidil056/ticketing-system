import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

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
  const view = new URLSearchParams(location.search).get('view');
  const endSession = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-canvas md:flex">
      <aside className="border-b border-slate-200 bg-white px-4 py-4 md:fixed md:inset-y-0 md:flex md:w-64 md:flex-col md:border-b-0 md:border-r md:px-5 md:py-7">
        <div className="flex items-center gap-3 px-2">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-lg font-bold text-white">X</div>
          <div><p className="font-bold tracking-tight text-ink">XYZ Helpdesk</p><p className="text-xs text-slate-400">IT Service Portal</p></div>
        </div>
        <p className="mb-2 mt-8 hidden px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400 md:block">Menu utama</p>
        <nav className="mt-5 flex gap-1 overflow-x-auto md:mt-0 md:flex-col md:overflow-visible">
          {agent ? <>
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
          {admin && <>
            <p className="mb-1 mt-6 hidden px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400 md:block">Administrasi</p>
            <NavLink to="/users" className={navClass}><span>♙</span> Manajemen user</NavLink>
            <NavLink to="/categories" className={navClass}><span>◇</span> Master kategori</NavLink>
            <NavLink to="/reports" className={navClass}><span>▥</span> Laporan</NavLink>
          </>}
        </nav>
        {!agent && <div className="mt-auto hidden rounded-2xl bg-slate-50 p-4 md:block">
          <p className="text-xs font-semibold text-ink">Butuh bantuan IT?</p>
          <p className="mt-1 text-xs leading-5 text-slate-500">Buat tiket baru untuk melaporkan kendala atau permintaan layanan.</p>
          <NavLink to="/tickets/new?type=issue" className="mt-3 inline-block text-xs font-semibold text-brand">Buat tiket →</NavLink>
        </div>}
      </aside>
      <div className="min-w-0 flex-1 md:ml-64">
        <header className="sticky top-0 z-10 flex h-[68px] items-center justify-between border-b border-slate-200 bg-white/90 px-5 backdrop-blur md:px-9">
          <div><p className="text-xs text-slate-400">PT XYZ <span className="mx-1">/</span> Helpdesk IT</p><p className="text-sm font-semibold text-ink">Portal Layanan Teknologi Informasi</p></div>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block"><p className="text-sm font-semibold text-ink">{user?.name}</p><p className="text-xs capitalize text-slate-400">{user?.role}</p></div>
            <div className="grid h-9 w-9 place-items-center rounded-full bg-blue-100 text-sm font-bold text-brand">{user?.name?.slice(0, 1).toUpperCase()}</div>
            <button onClick={endSession} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">Keluar</button>
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-7 md:px-9 md:py-8"><Outlet /></main>
      </div>
    </div>
  );
}
