import { useState } from 'react';
import api, { getErrorMessage } from '../api';
import { Loader2, Save } from '../components/Icons';

export default function ChangePassword({ embedded = false }) {
  const [form, setForm] = useState({ current_password: '', new_password: '', confirm_password: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault(); setError(''); setNotice(''); setBusy(true);
    try { const { data } = await api.put('/auth/change-password', form); setNotice(data.message); setForm({ current_password: '', new_password: '', confirm_password: '' }); }
    catch (err) { setError(getErrorMessage(err)); }
    finally { setBusy(false); }
  };
  return <div className={embedded ? '' : 'mx-auto max-w-2xl'}>{!embedded && <><p className="text-sm text-slate-500">Pengaturan akun</p><h1 className="page-title mb-6">Ubah password</h1></>}{embedded && <h2 className="section-title mb-4">Ubah password</h2>}<form onSubmit={submit} className="surface-card space-y-5">
    {error && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}{notice && <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
    <label className="field-label">Password saat ini<input className="field-input" type="password" required value={form.current_password} onChange={(e) => setForm({ ...form, current_password: e.target.value })} /></label>
    <label className="field-label">Password baru<input className="field-input" type="password" required minLength={8} value={form.new_password} onChange={(e) => setForm({ ...form, new_password: e.target.value })} /></label>
    <label className="field-label">Konfirmasi password baru<input className="field-input" type="password" required minLength={8} value={form.confirm_password} onChange={(e) => setForm({ ...form, confirm_password: e.target.value })} /></label>
    <button disabled={busy} className="primary-button">{busy ? <Loader2 size={16} /> : <Save size={16} />}{busy ? 'Menyimpan...' : 'Perbarui password'}</button>
  </form></div>;
}
