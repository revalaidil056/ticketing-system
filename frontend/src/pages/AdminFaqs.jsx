import { useCallback, useEffect, useState } from 'react';
import api, { getErrorMessage } from '../api';
import { Ban, Loader2, Pencil, Plus, Save, X } from '../components/Icons';

const blank = { category: '', question: '', answer: '', sort_order: 0, is_active: true };

export default function AdminFaqs() {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try { const { data } = await api.get('/admin/faqs'); setItems(data.data); setError(''); }
    catch (err) { setError(getErrorMessage(err)); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!open) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [open]);
  const edit = (item) => { setError(''); setEditing(item); setForm({ ...item }); setOpen(true); };
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      if (editing) await api.put(`/admin/faqs/${editing.id}`, form);
      else await api.post('/admin/faqs', form);
      setOpen(false); await load();
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setBusy(false); }
  };
  const deactivate = async (item) => {
    if (!window.confirm(`Nonaktifkan FAQ "${item.question}"?`)) return;
    try { await api.delete(`/admin/faqs/${item.id}`); await load(); }
    catch (err) { setError(getErrorMessage(err)); }
  };
  return <div>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><h1 className="page-title">Kelola FAQ</h1><p className="mt-1 text-sm text-slate-600">Konten FAQ aktif tersedia di halaman publik.</p></div><button onClick={() => { setEditing(null); setForm(blank); setError(''); setOpen(true); }} className="primary-button"><Plus size={16} aria-hidden="true" />Tambah FAQ</button></div>
    {error && !open && <div role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
    <section className="surface-card"><div className="overflow-x-auto"><table className="w-full min-w-[800px] text-left text-sm"><thead><tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600"><th className="py-2.5 pl-3 pr-4">Urutan</th><th className="py-2.5 pr-4">Kategori / Pertanyaan</th><th className="py-2.5 pr-4">Jawaban</th><th className="py-2.5 pr-4">Status</th><th className="py-2.5 pr-3">Tindakan</th></tr></thead><tbody className="divide-y divide-slate-100">
      {items.map((item) => <tr key={item.id} className="align-top transition hover:bg-slate-50/70"><td className="num-tabular py-4 pl-3 pr-4 font-medium text-slate-700">{item.sort_order}</td><td className="py-4 pr-4"><p className="text-xs font-semibold text-[#07213E]">{item.category}</p><p className="mt-1 font-semibold text-ink">{item.question}</p></td><td className="max-w-sm py-4 pr-4 text-slate-600"><p className="line-clamp-3 whitespace-pre-line">{item.answer}</p></td><td className="py-4 pr-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.is_active ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{item.is_active ? 'Aktif' : 'Nonaktif'}</span></td><td className="py-4 pr-3"><div className="flex flex-wrap gap-2"><button onClick={() => edit(item)} className="btn-secondary !h-11 !px-3 text-xs"><Pencil size={14} aria-hidden="true" />Edit</button>{item.is_active && <button onClick={() => deactivate(item)} className="btn-danger !h-11 !px-3 text-xs"><Ban size={14} aria-hidden="true" />Nonaktifkan</button>}</div></td></tr>)}
    </tbody></table></div>{loading && <p className="py-10 text-center text-sm text-slate-600">Memuat FAQ...</p>}{!loading && !items.length && <p className="py-10 text-center text-sm text-slate-600">Belum ada FAQ.</p>}</section>
    {open && <div className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-slate-900/50 p-4" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <form onSubmit={submit} className="surface-card my-auto w-full max-w-2xl space-y-4 shadow-xl" role="dialog" aria-modal="true" aria-label="Form FAQ">
        <div className="flex items-center justify-between"><h2 className="section-title">{editing ? 'Edit FAQ' : 'Tambah FAQ'}</h2><button type="button" aria-label="Tutup" onClick={() => setOpen(false)} className="grid h-11 w-11 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-ink"><X size={16} aria-hidden="true" /></button></div>
        <label className="field-label">Kategori<input className="field-input" required maxLength={100} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></label>
        <label className="field-label">Pertanyaan<input className="field-input" required maxLength={255} value={form.question} onChange={(e) => setForm({ ...form, question: e.target.value })} /></label>
        <label className="field-label">Jawaban<textarea className="field-input min-h-32 resize-y" required value={form.answer} onChange={(e) => setForm({ ...form, answer: e.target.value })} /></label>
        <div className="grid gap-4 sm:grid-cols-2"><label className="field-label">Urutan<input className="field-input" type="number" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })} /></label><label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Aktif</label></div>
        {error && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setOpen(false)} className="btn-secondary"><X size={16} />Batal</button><button disabled={busy} className="btn-brand">{busy ? <Loader2 size={16} /> : <Save size={16} />}{busy ? 'Menyimpan...' : 'Simpan'}</button></div>
      </form>
    </div>}
  </div>;
}
