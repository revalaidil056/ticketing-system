import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../api';
import { useAuth } from '../context/AuthContext';

function AuthFrame({ children, title, caption, alternate }) {
  return <div className="grid min-h-screen bg-white lg:grid-cols-[1fr_1fr]">
    <div className="relative hidden overflow-hidden bg-[#10264a] p-12 text-white lg:flex lg:flex-col lg:justify-between">
      <div className="absolute -right-36 -top-20 h-96 w-96 rounded-full border-[60px] border-white/5" />
      <div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl bg-white text-lg font-black text-brand">X</span><span className="font-bold">XYZ Helpdesk</span></div>
      <div className="relative max-w-lg"><p className="mb-4 text-xs font-bold uppercase tracking-[.25em] text-blue-300">IT Service Portal</p><h1 className="text-5xl font-bold leading-tight">Teknologi bekerja lebih baik bersama.</h1><p className="mt-5 max-w-md leading-7 text-blue-100/70">Kelola permintaan layanan dan kendala IT dalam satu tempat yang mudah digunakan.</p></div>
      <p className="text-xs text-blue-100/50">© PT XYZ · Sistem Informasi Ticketing Helpdesk</p>
    </div>
    <div className="flex items-center justify-center px-5 py-12"><div className="w-full max-w-[420px]">
      <div className="mb-8 lg:hidden"><span className="font-bold text-ink">XYZ Helpdesk</span></div>
      <p className="text-sm font-semibold text-brand">Selamat datang</p><h2 className="mt-2 text-3xl font-bold tracking-tight text-ink">{title}</h2><p className="mt-2 text-sm text-slate-500">{caption}</p>
      <div className="mt-8">{children}</div>
      <p className="mt-7 text-center text-sm text-slate-500">{alternate}</p>
    </div></div>
  </div>;
}

export function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={user.role === 'user' ? '/' : '/dashboard'} replace />;
  const submit = async (event) => {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const signedInUser = await login(form);
      navigate(signedInUser.role === 'user' ? '/' : '/dashboard');
    }
    catch (err) { setError(getErrorMessage(err)); }
    finally { setBusy(false); }
  };
  return <AuthFrame title="Masuk ke akun" caption="Gunakan email kantor untuk melanjutkan ke portal helpdesk." alternate={<>Belum punya akun? <Link to="/register" className="font-semibold text-brand">Daftar sekarang</Link></>}>
    <form onSubmit={submit} className="space-y-5">
      {error && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      <label className="field-label">Email<input className="field-input" type="email" autoComplete="email" required placeholder="nama@perusahaan.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
      <label className="field-label">Password<input className="field-input" type="password" autoComplete="current-password" required placeholder="Masukkan password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
      <button disabled={busy} className="primary-button w-full">{busy ? 'Memproses...' : 'Masuk ke portal'}</button>
    </form>
  </AuthFrame>;
}

export function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', department: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={user.role === 'user' ? '/' : '/dashboard'} replace />;
  const submit = async (event) => {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const registeredUser = await register(form);
      navigate(registeredUser.role === 'user' ? '/' : '/dashboard');
    }
    catch (err) { setError(getErrorMessage(err)); }
    finally { setBusy(false); }
  };
  return <AuthFrame title="Buat akun baru" caption="Daftarkan akun untuk mengakses layanan IT PT XYZ." alternate={<>Sudah punya akun? <Link to="/login" className="font-semibold text-brand">Masuk</Link></>}>
    <form onSubmit={submit} className="space-y-4">
      {error && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      <label className="field-label">Nama lengkap<input className="field-input" required autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      <label className="field-label">Email<input className="field-input" type="email" required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
      <label className="field-label">Departemen<input className="field-input" required placeholder="Contoh: Finance" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} /></label>
      <label className="field-label">Password<input className="field-input" type="password" required minLength={8} autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /><span className="mt-1 block text-xs font-normal text-slate-400">Minimal 8 karakter</span></label>
      <button disabled={busy} className="primary-button w-full">{busy ? 'Membuat akun...' : 'Daftar akun'}</button>
    </form>
  </AuthFrame>;
}
