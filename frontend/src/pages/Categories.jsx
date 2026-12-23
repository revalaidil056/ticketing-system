import { useCallback, useEffect, useState } from 'react';
import api, { getErrorMessage } from '../api';
import { Ban, Check, Plus } from '../components/Icons';

export default function Categories() {
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({ name: '', description: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try { const { data } = await api.get('/categories'); setCategories(data.data); setError(''); }
    catch (err) { setError(getErrorMessage(err)); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const create = async (event) => {
    event.preventDefault(); setError(''); setNotice('');
    try {
      await api.post('/categories', form); setForm({ name: '', description: '' });
      setNotice('Kategori berhasil ditambahkan.'); await load();
    } catch (err) { setError(getErrorMessage(err)); }
  };
  const toggle = async (category) => {
    try {
      await api.patch(`/categories/${category.id}`, { is_active: !category.is_active });
      setNotice('Status kategori diperbarui.'); await load();
    } catch (err) { setError(getErrorMessage(err)); }
  };
  return <div>
    <div className="mb-7"><h1 className="page-title">Master Kategori</h1><p className="mt-1 text-sm text-slate-600">Kategori aktif tersedia pada formulir dan filter tiket.</p></div>
    {error && <div role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}{notice && <div className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
    <form onSubmit={create} className="surface-card mb-5 grid gap-4 sm:grid-cols-2">
      <label className="field-label">Nama kategori<input className="field-input" maxLength={100} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      <label className="field-label">Deskripsi<input className="field-input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
      <div className="sm:col-span-2"><button className="primary-button"><Plus size={16} aria-hidden="true" />Tambah Kategori</button></div>
    </form>
    <section className="surface-card divide-y divide-slate-100">
      {categories.map((category) => <div key={category.id} className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"><div><p className="font-semibold text-ink">{category.name}</p><p className="mt-1 text-sm text-slate-600">{category.description || 'Tanpa deskripsi'}</p></div><button className="secondary-button" onClick={() => toggle(category)}>{category.is_active ? <Ban size={15} /> : <Check size={15} />}{category.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button></div>)}
      {loading && <p className="py-6 text-center text-sm text-slate-600">Memuat kategori...</p>}
      {!loading && !categories.length && <p className="py-6 text-center text-sm text-slate-600">Belum ada kategori.</p>}
    </section>
  </div>;
}
