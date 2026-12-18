import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../api';
import { useAuth } from '../context/AuthContext';
import { ArrowLeft, Loader2, Lock } from '../components/Icons';

function AuthFrame({ children, title, caption, alternate }) {
  return <div className="grid min-h-screen bg-white lg:grid-cols-[1fr_1fr]">
    <div className="relative hidden overflow-hidden bg-[#07213E] p-12 text-white lg:flex lg:flex-col lg:justify-between">
      <div className="flex items-center gap-3.5">
        <img src="/logo-kemenimipas.png" alt="Logo Kemenimipas" className="h-10 w-10 shrink-0 rounded-full object-contain ring-1 ring-[#DCA83B]/40" />
        <span className="font-bold tracking-tight">Helpdesk Pusdatin Kemenimipas</span>
      </div>
      <div className="relative max-w-lg">
        <img src="/logo-kemenimipas.png" alt="Logo Kemenimipas" className="mb-6 h-20 w-20 shrink-0 rounded-full object-contain ring-2 ring-[#DCA83B]/40" />
        <p className="mb-3 text-xs font-bold uppercase tracking-[.22em] text-[#DCA83B]">Pusat Data dan Informasi · Layanan TI</p>
        <h1 className="text-4xl font-bold leading-tight">Helpdesk Pusdatin Kemenimipas</h1>
        <p className="mt-4 max-w-md text-sm leading-7 text-slate-200">Panel operasional tim TI untuk validasi pengajuan, pembagian tugas teknisi, dan penanganan tiket layanan secara terstruktur.</p>
      </div>
      <p className="text-xs text-slate-300">© Helpdesk Pusdatin Kemenimipas · Pusat Data dan Informasi</p>
    </div>
    <div className="flex items-center justify-center px-5 py-10 sm:py-12"><div className="w-full max-w-[420px]">
      <div className="mb-8 flex items-center gap-3 lg:hidden">
        <img src="/logo-kemenimipas.png" alt="Logo Kemenimipas" className="h-11 w-11 shrink-0 rounded-full object-contain ring-1 ring-[#DCA83B]/40" />
        <div>
          <p className="font-bold text-[#07213E]">Helpdesk Pusdatin Kemenimipas</p>
          <p className="text-xs text-slate-500">Pusat Data dan Informasi</p>
        </div>
      </div>
      <p className="text-xs font-bold uppercase tracking-wider text-[#07213E]">Portal Tim TI</p><h2 className="mt-1.5 text-2xl font-bold tracking-tight text-ink sm:text-3xl">{title}</h2><p className="mt-2 text-sm text-slate-600">{caption}</p>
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
  const submit = async (event) => {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      await login(form);
      navigate('/dashboard');
    }
    catch (err) { setError(getErrorMessage(err)); }
    finally { setBusy(false); }
  };
  return <AuthFrame title="Masuk ke akun" caption="Gunakan email kantor untuk melanjutkan ke portal helpdesk." alternate="Akun dibuat dan dikelola oleh Admin.">
    <form onSubmit={submit} className="space-y-5">
      {error && <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      <label className="field-label">Email<input className="field-input" type="email" autoComplete="email" required placeholder="nama@kemenimipas.go.id" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
      <label className="field-label">Password<input className="field-input" type="password" autoComplete="current-password" required placeholder="Masukkan password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
      <button disabled={busy} className="primary-button w-full">{busy ? <Loader2 size={16} /> : <Lock size={16} />}{busy ? 'Memproses...' : 'Masuk ke portal'}</button>
    </form>
  </AuthFrame>;
}

export function Register() {
  const { user } = useAuth();
  if (user) return <Navigate to="/dashboard" replace />;
  return <AuthFrame title="Akun Helpdesk" caption="Akun internal hanya dapat dibuat oleh Admin." alternate={<>Sudah memiliki akun? <Link to="/login" className="font-semibold text-brand hover:underline">Masuk</Link></>}>
    <div className="rounded-xl border border-brand-gold/40 bg-amber-50 p-4 text-sm leading-6 text-slate-700">Hubungi Admin untuk membuat atau memperbarui akun Anda.</div>
  </AuthFrame>;
}
