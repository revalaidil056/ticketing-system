import { Link, NavLink, Outlet } from 'react-router-dom';

const linkClass = ({ isActive }) =>
  `text-sm font-medium transition ${isActive ? 'text-brand' : 'text-slate-600 hover:text-brand'}`;

export default function PublicLayout() {
  return <div className="min-h-screen bg-canvas">
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4">
        <Link to="/" className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-lg font-bold text-white">X</span>
          <span><span className="block font-bold tracking-tight text-ink">XYZ Helpdesk</span><span className="block text-xs text-slate-400">IT Service Portal</span></span>
        </Link>
        <nav className="flex flex-wrap items-center gap-4 sm:gap-6" aria-label="Navigasi publik">
          <NavLink end to="/" className={linkClass}>Beranda</NavLink>
          <NavLink to="/lapor" className={linkClass}>Buat Laporan</NavLink>
          <NavLink to="/cek-status" className={linkClass}>Cek Status</NavLink>
          <NavLink to="/faq" className={linkClass}>FAQ</NavLink>
          <Link to="/login" className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-500 transition hover:border-brand hover:text-brand">Masuk Tim IT</Link>
        </nav>
      </div>
    </header>
    <main className="mx-auto max-w-7xl px-5 py-8 sm:py-12"><Outlet /></main>
    <footer className="border-t border-slate-200 bg-white px-5 py-5 text-center text-xs text-slate-400">XYZ Helpdesk · Pusat layanan teknologi informasi</footer>
  </div>;
}
