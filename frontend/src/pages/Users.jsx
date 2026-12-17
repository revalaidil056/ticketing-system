import { useCallback, useEffect, useState } from 'react';
import api, { getErrorMessage } from '../api';

const blankForm = { name: '', email: '', department: '', password: '', role: 'user' };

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
    try { await api.patch(`/users/${id}`, changes); setNotice('Data user berhasil diperbarui.'); await load(); }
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
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm text-slate-500">Administrasi</p><h1 className="page-title">Manajemen user</h1><p className="mt-1 text-sm text-slate-500">Kelola akun, role, status, dan reset password sementara.</p></div><button onClick={() => setShowForm(!showForm)} className="primary-button">＋ Tambah user</button></div>
    {error && <div className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
    {notice && <div className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</div>}
    {showForm && <form onSubmit={addUser} className="surface-card mb-5 grid gap-4 sm:grid-cols-2">
      <h2 className="section-title sm:col-span-2">Tambah akun</h2>
      <label className="field-label">Nama lengkap<input className="field-input" maxLength={255} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      <label className="field-label">Email<input className="field-input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
      <label className="field-label">Departemen<input className="field-input" maxLength={100} value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} /></label>
      <label className="field-label">Role<select className="field-input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}><option value="user">User</option><option value="agent">Agent</option></select></label>
      <label className="field-label sm:col-span-2">Password awal<input className="field-input" type="password" minLength={8} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
      <div className="flex justify-end gap-3 sm:col-span-2"><button type="button" className="secondary-button" onClick={() => setShowForm(false)}>Batal</button><button disabled={busy} className="primary-button">{busy ? 'Menyimpan...' : 'Simpan user'}</button></div>
    </form>}
    <section className="surface-card">
      <input className="field-input mb-5 max-w-sm !mt-0" placeholder="Cari nama, email, departemen..." value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead><tr className="border-b border-slate-100 text-xs uppercase text-slate-400"><th className="pb-3">Nama</th><th className="pb-3">Email</th><th className="pb-3">Departemen</th><th className="pb-3">Role</th><th className="pb-3">Status</th><th className="pb-3">Tindakan</th></tr></thead><tbody>
        {users.map((person) => <tr key={person.id} className="border-b border-slate-50 last:border-0">
          <td className="py-4 font-semibold text-ink">{person.name}</td><td className="py-4 text-slate-600">{person.email}</td><td className="py-4 text-slate-600">{person.department || '—'}</td>
          <td className="py-4"><select aria-label={`Role ${person.name}`} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs" value={person.role} onChange={(e) => updateUser(person.id, { role: e.target.value })}><option value="user">User</option><option value="agent">Agent</option><option value="admin">Admin</option></select></td>
          <td className="py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${person.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{person.is_active ? 'Aktif' : 'Nonaktif'}</span></td>
          <td className="py-4"><div className="flex gap-2"><button className="secondary-button !px-2.5 !py-1.5 text-xs" onClick={() => resetPassword(person)}>Reset password</button>{person.is_active && <button className="secondary-button !px-2.5 !py-1.5 text-xs text-red-600" onClick={() => window.confirm(`Nonaktifkan ${person.name}?`) && updateUser(person.id, { is_active: false })}>Nonaktifkan</button>}</div></td>
        </tr>)}
      </tbody></table></div>
    </section>
  </div>;
}
