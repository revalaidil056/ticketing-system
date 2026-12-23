import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../api';
import { useAuth } from '../context/AuthContext';
import { ArrowLeft, Loader2, Lock } from '../components/Icons';

function AuthFrame({ children, title, caption, alternate }) {
  return <div className="grid min-h-screen bg-white lg:grid-cols-[1fr_1fr]">
    <div className="relative hidden overflow-hidden bg-[#07213E] p-12 text-white lg:flex lg:flex-col lg:justify-between">
      <div className="flex items-center gap-3.5">
        <img src="/logo-kemenimipas.png" width="40" height="40" alt="Logo Kementerian Imigrasi dan Pemasyarakatan" className="h-10 w-10 shrink-0 rounded-full object-contain ring-1 ring-[#DCA83B]/40" />
        <span className="font-bold tracking-tight">Helpdesk Pusdatin Kemenimipas</span>
      </div>
      <div className="relative max-w-lg">
        <img src="/logo-kemenimipas.png" width="80" height="80" fetchpriority="high" alt="Logo Kementerian Imigrasi dan Pemasyarakatan" className="mb-6 h-20 w-20 shrink-0 rounded-full object-contain ring-2 ring-[#DCA83B]/40" />
        <p className="mb-3 text-xs font-bold uppercase tracking-[.22em] text-[#DCA83B]">Pusat Data dan Informasi · Layanan TI</p>
        <h1 className="text-4xl font-bold leading-tight">Helpdesk Pusdatin Kemenimipas</h1>
        <p className="mt-4 max-w-md text-sm leading-7 text-slate-200">Panel operasional tim TI untuk validasi pengajuan, pembagian tugas teknisi, dan penanganan tiket layanan secara terstruktur.</p>
      </div>
      <p className="text-xs text-slate-300">© Helpdesk Pusdatin Kemenimipas · Pusat Data dan Informasi</p>
    </div>
    <div className="flex items-center justify-center px-5 py-10 sm:py-12"><div className="w-full max-w-[420px]">
      <div className="mb-8 flex items-center gap-3 lg:hidden">
        <img src="/logo-kemenimipas.png" width="44" height="44" alt="Logo Kementerian Imigrasi dan Pemasyarakatan" className="h-11 w-11 shrink-0 rounded-full object-contain ring-1 ring-[#DCA83B]/40" />
        <div>
          <p className="font-bold text-[#07213E]">Helpdesk Pusdatin Kemenimipas</p>
          <p className="text-xs text-slate-500">Pusat Data dan Informasi</p>
        </div>
      </div>
      <h2 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">{title}</h2><p className="mt-2 text-sm text-slate-600">{caption}</p>
      <div className="mt-7">{children}</div>
      <p className="mt-6 text-center text-sm text-slate-600">{alternate}</p>
      <div className="mt-5 text-center">
        <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#07213E]"><ArrowLeft size={14} />Kembali ke Portal Publik</Link>
      </div>
    </div></div>
  </div>;
}

export function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/dashboard" replace />;
  const performLogin = async (loginEmail, loginPassword) => {
    setError(''); setBusy(true);
    try {
      await login({ email: loginEmail, password: loginPassword });
      navigate('/dashboard');
    }
    catch (err) { setError(getErrorMessage(err)); }
    finally { setBusy(false); }
  };
  const submit = (event) => {
    event.preventDefault();
    performLogin(form.email, form.password);
  };
  const devQuickLoginAccounts = import.meta.env.DEV
    ? [
        { role: 'Admin', email: import.meta.env.VITE_DEV_ADMIN_EMAIL, password: import.meta.env.VITE_DEV_ADMIN_PASSWORD },
        { role: 'Agent', email: import.meta.env.VITE_DEV_AGENT_EMAIL, password: import.meta.env.VITE_DEV_AGENT_PASSWORD },
      ].filter((account) => account.email && account.password)
    : [];
  return <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12">
    <div className="bg-[#07213E] hero-grid-surface text-white lg:col-span-5">
      <div className="lg:hidden px-5 py-4 border-b border-white/10 flex items-center gap-3">
        <img src="/logo-kemenimipas.png" width="32" height="32" alt="Logo Kementerian Imigrasi dan Pemasyarakatan" className="h-8 w-8 shrink-0 object-contain" />
        <div>
          <p className="text-sm font-semibold text-white">Helpdesk Pusdatin Kemenimipas</p>
          <p className="text-xs text-slate-300">Pusat Data dan Informasi - Layanan TI</p>
        </div>
      </div>
      <div className="hidden lg:flex min-h-screen flex-col justify-between p-10 xl:p-12">
        <Link to="/" className="flex items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA83B]">
          <img src="/logo-kemenimipas.png" width="36" height="36" alt="Logo Kementerian Imigrasi dan Pemasyarakatan" className="h-9 w-9 shrink-0 object-contain" />
          <span>
            <span className="block text-sm font-semibold text-white">Helpdesk Pusdatin Kemenimipas</span>
            <span className="block text-xs text-slate-300">Pusat Data dan Informasi - Layanan TI</span>
          </span>
        </Link>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#DCA83B]">Portal Internal Tim TI</p>
          <h1 className="mt-3 text-3xl xl:text-[34px] font-bold leading-[1.18] tracking-[-0.02em] text-white">Panel Operasional Helpdesk</h1>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-300">Kelola validasi pengajuan, pembagian tugas teknisi, dan penanganan tiket layanan secara terstruktur.</p>
        </div>
        <p className="text-xs text-slate-300/90">© 2026 Pusat Data dan Informasi - Kemenimipas</p>
      </div>
    </div>
    <div className="lg:col-span-7 bg-white flex flex-col justify-between p-6 sm:p-10">
      <div>
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#07213E] transition-colors">
          <ArrowLeft size={14} aria-hidden="true" />Kembali ke Portal Publik
        </Link>
      </div>
      <div className="my-auto py-8 flex items-center justify-center">
        <div className="w-full max-w-sm">
          <h2 className="text-2xl font-bold tracking-[-0.02em] text-[#07213E]">Masuk Tim IT</h2>
          <p className="mt-1.5 text-sm text-slate-600">Gunakan email kantor untuk melanjutkan ke portal helpdesk.</p>
          {error && <div role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</div>}
          <form onSubmit={submit} className="mt-6 space-y-4">
            <label className="block text-sm font-medium text-slate-700">Email
              <input className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA83B] focus-visible:border-[#07213E] transition-colors" type="email" autoComplete="email" required placeholder="nama@kemenimipas.go.id" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </label>
            <label className="block text-sm font-medium text-slate-700">Password
              <input className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA83B] focus-visible:border-[#07213E] transition-colors" type="password" autoComplete="current-password" required placeholder="Masukkan password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </label>
            <button disabled={busy} className="w-full rounded-lg bg-[#07213E] px-4 py-3 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_2px_6px_rgba(7,33,62,0.18)] hover:bg-[#0B2D52] hover:-translate-y-[1px] active:translate-y-0 disabled:opacity-60 disabled:pointer-events-none transition-all duration-150 inline-flex items-center justify-center gap-2">
              {busy ? <Loader2 size={16} /> : <Lock size={16} aria-hidden="true" />}{busy ? 'Memproses...' : 'Masuk ke portal'}
            </button>
          </form>
          <p className="mt-6 pt-4 border-t border-slate-200/80 text-center text-xs text-slate-500">Akun dibuat dan dikelola oleh Admin.</p>
          {import.meta.env.DEV && (
            <div className="mt-5 rounded-lg border border-dashed border-slate-300 bg-[#F4F7FB] p-3">
              <p className="text-[11px] font-mono font-medium uppercase tracking-wider text-slate-500">DEV QUICK LOGIN (lokal)</p>
              {devQuickLoginAccounts.length > 0 ? (
                <div className="flex flex-wrap gap-2 mt-2">
                  {devQuickLoginAccounts.map((account) => (
                    <button
                      key={account.role}
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setForm({ email: account.email, password: account.password });
                        performLogin(account.email, account.password);
                      }}
                      className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#07213E] hover:bg-slate-50 disabled:opacity-50 disabled:pointer-events-none transition-colors"
                    >
                      {account.role}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-1.5 text-xs text-slate-600">Isi VITE_DEV_* di frontend/.env.local lalu restart Vite.</p>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="lg:hidden text-center pt-2">
        <p className="text-xs text-slate-500">© 2026 Pusat Data dan Informasi - Kemenimipas</p>
      </div>
      <div className="hidden lg:block h-5" aria-hidden="true" />
    </div>
  </div>;
}

export function Register() {
  const { user } = useAuth();
  if (user) return <Navigate to="/dashboard" replace />;
  return <AuthFrame title="Akun Helpdesk" caption="Akun internal hanya dapat dibuat oleh Admin." alternate={<>Sudah memiliki akun? <Link to="/login" className="font-semibold text-brand hover:underline">Masuk</Link></>}>
    <div className="rounded-xl border border-brand-gold/40 bg-amber-50 p-4 text-sm leading-6 text-slate-700">Hubungi Admin untuk membuat atau memperbarui akun Anda.</div>
  </AuthFrame>;
}
