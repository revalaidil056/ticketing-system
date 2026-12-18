import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../api';
import { useAuth } from '../context/AuthContext';

function AuthFrame({ children, title, caption, alternate }) {
  return <div className="grid min-h-screen bg-white lg:grid-cols-[1fr_1fr]">
    <div className="relative hidden overflow-hidden bg-brand p-12 text-white lg:flex lg:flex-col lg:justify-between">
      <div className="absolute -right-36 -top-20 h-96 w-96 rounded-full border-[60px] border-brand-gold/10" />
      <div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-gold text-lg font-black text-brand">X</span><span className="font-bold">XYZ Helpdesk</span></div>
      <div className="relative max-w-lg"><p className="mb-4 text-xs font-bold uppercase tracking-[.25em] text-brand-gold">IT Service Portal</p><h1 className="text-5xl font-bold leading-tight">Teknologi bekerja lebih baik bersama.</h1><p className="mt-5 max-w-md leading-7 text-slate-200">Kelola permintaan layanan dan kendala IT dalam satu tempat yang mudah digunakan.</p></div>
      <p className="text-xs text-slate-300">© PT XYZ · Sistem Informasi Ticketing Helpdesk</p>
    </div>
    <div className="flex items-center justify-center px-5 py-12"><div className="w-full max-w-[420px]">
      <div className="mb-8 flex items-center gap-2.5 lg:hidden"><span className="grid h-9 w-9 place-items-center rounded-xl bg-brand text-sm font-bold text-brand-gold">X</span><span className="font-bold text-ink">XYZ Helpdesk</span></div>
      <p className="text-sm font-semibold text-brand">Selamat datang</p><h2 className="mt-2 text-3xl font-bold tracking-tight text-ink">{title}</h2><p className="mt-2 text-sm text-slate-600">{caption}</p>
      <div className="mt-8">{children}</div>
      <p className="mt-7 text-center text-sm text-slate-600">{alternate}</p>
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
      <label className="field-label">Email<input className="field-input" type="email" autoComplete="email" required placeholder="nama@perusahaan.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
      <label className="field-label">Password<input className="field-input" type="password" autoComplete="current-password" required placeholder="Masukkan password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
      <button disabled={busy} className="primary-button w-full">{busy ? 'Memproses...' : 'Masuk ke portal'}</button>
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
