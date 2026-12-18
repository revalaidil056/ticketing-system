import { Link, NavLink, Outlet } from 'react-router-dom';
import { Lock } from './Icons';

const linkClass = ({ isActive }) =>
  `inline-flex h-10 items-center rounded-lg px-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA83B] ${
    isActive
      ? 'font-semibold text-white underline decoration-[#DCA83B] decoration-2 underline-offset-8'
      : 'text-slate-200/90 hover:text-white'
  }`;

export default function PublicLayout() {
  return <div className="flex min-h-screen flex-col overflow-x-hidden bg-canvas">
    <header className="border-b-2 border-[#DCA83B] bg-[#07213E] text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-5">
        <Link to="/" className="flex items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA83B]">
          <img src="/logo-kemenimipas.png" alt="Logo Kemenimipas" className="h-9 w-9 shrink-0 rounded-full object-contain ring-1 ring-[#DCA83B]/35" />
          <span>
            <span className="block font-bold tracking-tight text-white">Helpdesk Pusdatin Kemenimipas</span>
            <span className="block text-xs text-slate-300">Pusat Data dan Informasi · Layanan TI</span>
          </span>
        </Link>
        <nav className="flex flex-wrap items-center gap-1.5 sm:gap-4" aria-label="Navigasi publik">
          <NavLink end to="/" className={linkClass}>Beranda</NavLink>
          <NavLink to="/lapor" className={linkClass}>Buat Laporan</NavLink>
          <NavLink to="/cek-status" className={linkClass}>Cek Status</NavLink>
          <NavLink to="/faq" className={linkClass}>FAQ</NavLink>
          <Link to="/login" className="btn-gold !h-9 px-3.5 text-xs"><Lock size={14} />Masuk Tim IT</Link>
        </nav>
      </div>
    </header>
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-7 sm:px-5 sm:py-10"><Outlet /></main>
    <footer className="border-t border-slate-200/80 bg-white px-5 py-5 text-center text-xs text-slate-500">© Helpdesk Pusdatin Kemenimipas</footer>
  </div>;
}
