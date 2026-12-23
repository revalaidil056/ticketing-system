import { Link, Outlet, useLocation } from 'react-router-dom';
import { Lock } from './Icons';

const container = 'mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8';

const linkClass = ({ isActive }) =>
  `nav-link-public inline-flex min-h-[44px] items-center rounded-lg px-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA83B] md:min-h-0 md:h-10 ${
    isActive
      ? 'text-white'
      : 'text-slate-200/90 hover:text-white'
  }`;

export default function PublicLayout() {
  const { pathname } = useLocation();
  const isHome = pathname === '/';

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-canvas">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#07213E] text-white">
        <div className={`${container} flex min-h-[68px] flex-wrap items-center justify-between gap-3 py-3`}>
          <Link to="/" className="flex items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA83B]">
            <img src="/logo-kemenimipas.png" width="36" height="36" alt="Logo Kementerian Imigrasi dan Pemasyarakatan" className="h-9 w-9 shrink-0 object-contain" />
            <span>
              <span className="block text-sm font-semibold text-white">Helpdesk Pusdatin Kemenimipas</span>
              <span className="block text-xs text-slate-300">Pusat Data dan Informasi - Layanan TI</span>
            </span>
          </Link>
          <nav className="flex flex-wrap items-center gap-1.5 sm:gap-4" aria-label="Navigasi publik">
            <Link to="/" data-active={pathname === '/' ? 'true' : 'false'} aria-current={pathname === '/' ? 'page' : undefined} className={linkClass({ isActive: pathname === '/' })}>Beranda</Link>
            <Link to="/lapor" data-active={pathname === '/lapor' ? 'true' : 'false'} aria-current={pathname === '/lapor' ? 'page' : undefined} className={linkClass({ isActive: pathname === '/lapor' })}>Buat Laporan</Link>
            <Link to="/faq" data-active={pathname === '/faq' ? 'true' : 'false'} aria-current={pathname === '/faq' ? 'page' : undefined} className={linkClass({ isActive: pathname === '/faq' })}>FAQ</Link>
            <Link to="/login" className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-white/30 px-4 text-sm font-medium text-white transition-[transform,background-color,border-color,color] duration-150 ease-out motion-safe:hover:-translate-y-[1px] motion-safe:active:translate-y-0 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA83B] md:min-h-[40px]">
              <Lock size={14} aria-hidden="true" />Masuk Tim IT
            </Link>
          </nav>
        </div>
      </header>
      <main className={isHome ? 'flex-1 flex flex-col bg-[#07213E]' : `${container} flex-1 py-7 sm:py-10`}>
        <Outlet />
      </main>
      <footer className={isHome ? 'bg-[#07213E] border-t border-white/10' : 'bg-white border-t border-slate-200'}>
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-5 text-center">
          <p className={isHome ? 'text-sm text-slate-300' : 'text-sm text-slate-600'}>
            © 2026 Pusat Data dan Informasi - Kemenimipas
          </p>
        </div>
      </footer>
    </div>
  );
}