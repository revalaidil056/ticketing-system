import { Link, NavLink, Outlet } from 'react-router-dom';

const linkClass = ({ isActive }) =>
  `inline-flex h-10 items-center rounded-lg px-2 text-sm font-medium transition ${isActive ? 'font-semibold text-brand underline decoration-brand-gold decoration-2 underline-offset-8' : 'text-slate-600 hover:text-brand'}`;

export default function PublicLayout() {
  return <div className="min-h-screen bg-canvas">
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-3.5">
        <Link to="/" className="flex items-center gap-3 rounded-xl">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-lg font-bold text-brand-gold ring-1 ring-brand-gold/40">X</span>
          <span><span className="block font-bold tracking-tight text-ink">XYZ Helpdesk</span><span className="block text-xs text-slate-500">IT Service Portal</span></span>
        </Link>
        <nav className="flex flex-wrap items-center gap-2 sm:gap-5" aria-label="Navigasi publik">
          <NavLink end to="/" className={linkClass}>Beranda</NavLink>
          <NavLink to="/lapor" className={linkClass}>Buat Laporan</NavLink>
          <NavLink to="/cek-status" className={linkClass}>Cek Status</NavLink>
          <NavLink to="/faq" className={linkClass}>FAQ</NavLink>
          <Link to="/login" className="inline-flex h-10 items-center rounded-xl border border-slate-300 px-3.5 text-xs font-semibold text-slate-700 transition hover:border-brand hover:text-brand">Masuk Tim IT</Link>
        </nav>
      </div>
    </header>
    <main className="mx-auto max-w-7xl px-4 py-7 sm:px-5 sm:py-11"><Outlet /></main>
    <footer className="border-t border-slate-200 bg-white px-5 py-5 text-center text-xs text-slate-500">PT XYZ · Pusat Layanan Teknologi Informasi</footer>
  </div>;
}
