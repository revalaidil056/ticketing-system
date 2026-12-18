import { useCallback, useEffect, useState } from 'react';
import api, { getErrorMessage } from '../api';
import { Ban, KeyRound, Loader2, Plus, Save, Search, X } from '../components/Icons';

const supportedRoles = ['admin', 'agent'];
const blankForm = { name: '', email: '', department: '', password: '', role: 'agent' };

export default function Users() {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(blankForm);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/users', { params: { search: search || undefined } });
      setUsers(data.data); setError('');
    } catch (err) { setError(getErrorMessage(err)); }
  }, [search]);
  useEffect(() => { load(); }, [load]);

  const addUser = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      await api.post('/users', form);
      setForm(blankForm); setShowForm(false); setNotice('Akun berhasil dibuat.'); await load();
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setBusy(false); }
  };
  const updateUser = async (id, changes) => {
    setError(''); setNotice('');
    try { await api.patch(`/users/${id}`, changes); setNotice('Data akun berhasil diperbarui.'); await load(); }
    catch (err) { setError(getErrorMessage(err)); }
  };
  const resetPassword = async (user) => {
    if (!window.confirm(`Buat password sementara baru untuk ${user.name}?`)) return;
    setError(''); setNotice('');
    try {
      const { data } = await api.post(`/users/${user.id}/reset-password`);
      window.alert(`Password sementara (tampilkan sekali):\n\n${data.data.temporary_password}`);
      setNotice(`Password ${user.email} berhasil direset. Sampaikan password sementara dengan aman.`);
    } catch (err) { setError(getErrorMessage(err)); }
  };

  return <div>
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm text-slate-500">Administrasi</p><h1 className="page-title">Manajemen Akun</h1><p className="mt-1 text-sm text-slate-500">Kelola akun Admin dan Agent, status, serta reset password sementara.</p></div><button onClick={() => setShowForm(!showForm)} className="primary-button"><Plus size={16} />Tambah Akun</button></div>
    {error && <div role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
    {notice && <div className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
    {showForm && <form onSubmit={addUser} className="surface-card mb-5 grid gap-4 sm:grid-cols-2">
      <h2 className="section-title sm:col-span-2">Tambah akun</h2>
      <label className="field-label">Nama lengkap<input className="field-input" maxLength={255} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      <label className="field-label">Email<input className="field-input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
      <label className="field-label">Departemen<input className="field-input" maxLength={100} value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} /></label>
      <label className="field-label">Role<select className="field-input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}><option value="agent">Agent</option><option value="admin">Admin</option></select></label>
      <label className="field-label sm:col-span-2">Password awal<input className="field-input" type="password" minLength={8} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
      <div className="flex justify-end gap-3 sm:col-span-2"><button type="button" className="btn-secondary" onClick={() => setShowForm(false)}><X size={16} />Batal</button><button disabled={busy} className="btn-brand">{busy ? <Loader2 size={16} /> : <Save size={16} />}{busy ? 'Menyimpan...' : 'Simpan Akun'}</button></div>
    </form>}
    <section className="surface-card">
      <div className="relative mb-5 max-w-sm">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input className="field-input !mt-0 pl-9" aria-label="Cari user" placeholder="Cari nama, email, departemen..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead><tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500"><th className="py-2.5 pl-3 pr-4">Nama</th><th className="py-2.5 pr-4">Email</th><th className="py-2.5 pr-4">Departemen</th><th className="py-2.5 pr-4">Role</th><th className="py-2.5 pr-4">Status</th><th className="py-2.5 pr-3">Tindakan</th></tr></thead><tbody className="divide-y divide-slate-100">
        {users.map((person) => {
          const supportedRole = supportedRoles.includes(person.role);
          return <tr key={person.id} className="transition hover:bg-slate-50/70">
          <td className="py-4 pl-3 pr-4 font-semibold text-ink">{person.name}</td><td className="py-4 pr-4 text-slate-700">{person.email}</td><td className="py-4 pr-4 text-slate-700">{person.department || '—'}</td>
          <td className="py-4 pr-4"><select aria-label={`Role ${person.name}`} className="field-input !mt-0 h-10 w-auto min-w-28 pr-9 text-xs" value={supportedRole ? person.role : ''} onChange={(e) => updateUser(person.id, { role: e.target.value })}><option value="" disabled>{supportedRole ? 'Pilih role' : 'Tetapkan role'}</option><option value="agent">Agent</option><option value="admin">Admin</option></select>{!supportedRole && <p className="mt-1 max-w-36 text-[11px] leading-4 text-amber-800">Akun lama: tetapkan role yang didukung sebelum mengubah akun.</p>}</td>
          <td className="py-4 pr-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${person.is_active ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{person.is_active ? 'Aktif' : 'Nonaktif'}</span></td>
          <td className="py-4 pr-3"><div className="flex gap-2"><button disabled={!supportedRole} className="btn-secondary !h-9 !px-3 text-xs" onClick={() => resetPassword(person)}><KeyRound size={14} />Reset password</button>{person.is_active && <button disabled={!supportedRole} className="btn-danger !h-9 !px-3 text-xs" onClick={() => window.confirm(`Nonaktifkan ${person.name}?`) && updateUser(person.id, { is_active: false })}><Ban size={14} />Nonaktifkan</button>}</div></td>
        </tr>;
        })}
      </tbody></table></div>
      {!users.length && <p className="py-10 text-center text-sm text-slate-500">Tidak ada akun yang cocok.</p>}
    </section>
  </div>;
}
