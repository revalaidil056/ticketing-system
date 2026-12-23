import { useCallback, useEffect, useState } from 'react';
import api, { getErrorMessage } from '../api';
import { Ban, Loader2, Pencil, Plus, Save, X } from '../components/Icons';

const blank = { title: '', message: '', severity: 'info', is_active: true, show_on_public: true, starts_at: '', ends_at: '' };
const localDateTime = (value) => {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export default function AdminAnnouncements() {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try { const { data } = await api.get('/admin/announcements'); setItems(data.data); setError(''); }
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
  const edit = (item) => {
    setError('');
    setEditing(item);
    setForm({ ...item, starts_at: localDateTime(item.starts_at), ends_at: localDateTime(item.ends_at) });
    setOpen(true);
  };
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const payload = { ...form, starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null, ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null };
      if (editing) await api.put(`/admin/announcements/${editing.id}`, payload);
      else await api.post('/admin/announcements', payload);
      setOpen(false); await load();
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setBusy(false); }
  };
  const deactivate = async (item) => {
    if (!window.confirm(`Nonaktifkan pengumuman "${item.title}"?`)) return;
    try { await api.delete(`/admin/announcements/${item.id}`); await load(); }
    catch (err) { setError(getErrorMessage(err)); }
  };
  return <div>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><h1 className="page-title">Pengumuman</h1><p className="mt-1 text-sm text-slate-600">Kelola banner informasi internal dan halaman publik.</p></div><button onClick={() => { setEditing(null); setForm(blank); setError(''); setOpen(true); }} className="primary-button"><Plus size={16} aria-hidden="true" />Tambah Pengumuman</button></div>
    {error && !open && <div role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
    <section className="surface-card"><div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead><tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600"><th className="py-2.5 pl-3 pr-4">Judul / Pesan</th><th className="py-2.5 pr-4">Severity</th><th className="py-2.5 pr-4">Periode</th><th className="py-2.5 pr-4">Visibilitas</th><th className="py-2.5 pr-4">Status</th><th className="py-2.5 pr-3">Tindakan</th></tr></thead><tbody className="divide-y divide-slate-100">
      {items.map((item) => <tr key={item.id} className="align-top transition hover:bg-slate-50/70"><td className="py-4 pl-3 pr-4"><p className="font-semibold text-ink">{item.title}</p><p className="mt-1 max-w-sm whitespace-pre-line text-xs text-slate-600">{item.message}</p></td><td className="py-4 pr-4 capitalize"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.severity === 'critical' ? 'bg-red-50 text-red-800' : item.severity === 'warning' ? 'bg-amber-50 text-amber-800' : 'bg-brand-tint text-[#07213E]'}`}>{item.severity}</span></td><td className="num-tabular py-4 pr-4 text-xs text-slate-600">{item.starts_at ? new Date(item.starts_at).toLocaleString('id-ID') : 'Segera'} sampai {item.ends_at ? new Date(item.ends_at).toLocaleString('id-ID') : 'Tanpa batas'}</td><td className="py-4 pr-4 text-slate-700">{item.show_on_public ? 'Publik' : 'Internal'}</td><td className="py-4 pr-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.is_active ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{item.is_active ? 'Aktif' : 'Nonaktif'}</span></td><td className="py-4 pr-3"><div className="flex flex-wrap gap-2"><button onClick={() => edit(item)} className="btn-secondary !h-11 !px-3 text-xs"><Pencil size={14} aria-hidden="true" />Edit</button>{item.is_active && <button onClick={() => deactivate(item)} className="btn-danger !h-11 !px-3 text-xs"><Ban size={14} aria-hidden="true" />Nonaktifkan</button>}</div></td></tr>)}
    </tbody></table></div>{loading && <p className="py-10 text-center text-sm text-slate-600">Memuat pengumuman...</p>}{!loading && !items.length && <p className="py-10 text-center text-sm text-slate-600">Belum ada pengumuman.</p>}</section>
    {open && <div className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-slate-900/50 p-4" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <form onSubmit={submit} className="surface-card my-auto w-full max-w-2xl space-y-4 shadow-xl" role="dialog" aria-modal="true" aria-label="Form pengumuman">
        <div className="flex items-center justify-between"><h2 className="section-title">{editing ? 'Edit Pengumuman' : 'Tambah Pengumuman'}</h2><button type="button" aria-label="Tutup" onClick={() => setOpen(false)} className="grid h-11 w-11 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-ink"><X size={16} aria-hidden="true" /></button></div>
        <label className="field-label">Judul<input className="field-input" required maxLength={255} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
        <label className="field-label">Pesan<textarea className="field-input min-h-28 resize-y" required value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></label>
        <label className="field-label">Severity<select className="field-input" value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}><option value="info">Info</option><option value="warning">Warning</option><option value="critical">Critical</option></select></label>
        <div className="grid gap-4 sm:grid-cols-2"><label className="field-label">Mulai<input className="field-input" type="datetime-local" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} /></label><label className="field-label">Berakhir<input className="field-input" type="datetime-local" value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} /></label></div>
        <div className="flex flex-wrap gap-5 text-sm text-slate-700"><label className="flex items-center gap-2"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Aktif</label><label className="flex items-center gap-2"><input type="checkbox" checked={form.show_on_public} onChange={(e) => setForm({ ...form, show_on_public: e.target.checked })} /> Tampilkan publik</label></div>
        {error && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setOpen(false)} className="btn-secondary"><X size={16} />Batal</button><button disabled={busy} className="btn-brand">{busy ? <Loader2 size={16} /> : <Save size={16} />}{busy ? 'Menyimpan...' : 'Simpan'}</button></div>
      </form>
    </div>}
  </div>;
}
