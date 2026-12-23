import { useCallback, useEffect, useState } from 'react';
import api, { getErrorMessage } from '../api';
import { Ban, Check, Loader2, Pencil, Plus, Save, X } from '../components/Icons';

const emptyForm = { name: '', phone_wa: '', contact_info: '', specialization: '', user_id: '' };
const normalizePhone = (value) => {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  return digits;
};

export default function AdminTechnicians() {
  const [technicians, setTechnicians] = useState([]);
  const [agents, setAgents] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [techs, users] = await Promise.all([api.get('/admin/technicians'), api.get('/users/agents')]);
      setTechnicians(techs.data.data);
      setAgents(users.data.data);
      setError('');
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!showForm) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setShowForm(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [showForm]);

  const openForm = (tech = null) => {
    setError('');
    setEditing(tech);
    setForm(tech ? {
      name: tech.name, phone_wa: tech.phone_wa || '', contact_info: tech.contact_info || '',
      specialization: tech.specialization || '', user_id: tech.user_id ? String(tech.user_id) : ''
    } : emptyForm);
    setShowForm(true);
  };
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      const payload = { ...form, user_id: form.user_id || null };
      if (editing) await api.put(`/admin/technicians/${editing.id}`, { ...payload, is_active: editing.is_active });
      else await api.post('/admin/technicians', payload);
      setShowForm(false); await load();
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setBusy(false); }
  };
  const toggle = async (tech) => {
    try {
      await api.patch(`/admin/technicians/${tech.id}`, { is_active: !tech.is_active });
      await load();
    } catch (err) { setError(getErrorMessage(err)); }
  };
  const deactivate = async (tech) => {
    if (!window.confirm(`Nonaktifkan teknisi ${tech.name}?`)) return;
    try {
      await api.delete(`/admin/technicians/${tech.id}`);
      await load();
    } catch (err) { setError(getErrorMessage(err)); }
  };

  return <div>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><h1 className="page-title">Teknisi / PIC</h1><p className="mt-1 text-sm text-slate-600">Kelola teknisi, kanal kontak, dan beban tugas aktif.</p></div><button onClick={() => openForm()} className="primary-button"><Plus size={16} aria-hidden="true" />Tambah Teknisi</button></div>
    {error && !showForm && <div role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
    <section className="surface-card overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm">
      <thead><tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500"><th className="py-2.5 pl-3 pr-4">Nama / Spesialisasi</th><th className="py-2.5 pr-4">Akun Agent</th><th className="py-2.5 pr-4">Beban aktif</th><th className="py-2.5 pr-4">Kontak internal</th><th className="py-2.5 pr-4">Status</th><th className="py-2.5 pr-3">Tindakan</th></tr></thead>
      <tbody className="divide-y divide-slate-100">{technicians.map((tech) => <tr key={tech.id} className="transition hover:bg-slate-50/70">
        <td className="py-4 pl-3 pr-4"><p className="font-semibold text-ink">{tech.name}</p><p className="mt-1 text-xs text-slate-600">{tech.specialization || 'Tidak tersedia'}</p></td>
        <td className="py-4 pr-4 text-slate-700">{tech.user_email || 'Tanpa akun'}</td>
        <td className="num-tabular py-4 pr-4 text-slate-700">{tech.open_count + tech.in_progress_count} aktif <span className="text-xs text-slate-500">({tech.open_count} Open, {tech.in_progress_count} In Progress)</span></td>
        <td className="num-tabular py-4 pr-4 text-slate-700">{tech.phone_wa || tech.contact_info || 'Tidak tersedia'}{tech.phone_wa && <a className="ml-2 inline-flex min-h-11 items-center font-semibold text-brand hover:underline" href={`https://wa.me/${normalizePhone(tech.phone_wa)}`} target="_blank" rel="noreferrer">Hubungi via WhatsApp</a>}</td>
        <td className="py-4 pr-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${tech.is_active ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{tech.is_active ? 'Aktif' : 'Nonaktif'}</span></td>
        <td className="py-4"><div className="flex flex-wrap items-center gap-2"><button onClick={() => openForm(tech)} className="secondary-button !h-11 !px-3 text-xs"><Pencil size={14} aria-hidden="true" />Edit</button>{tech.is_active ? <button onClick={() => deactivate(tech)} className="secondary-button !h-11 !border-red-200 !px-3 text-xs !text-red-700 hover:!bg-red-50"><Ban size={14} aria-hidden="true" />Nonaktifkan</button> : <button onClick={() => toggle(tech)} className="secondary-button !h-11 !px-3 text-xs"><Check size={14} aria-hidden="true" />Aktifkan</button>}</div></td>
      </tr>)}</tbody>
    </table>{loading && <p className="py-10 text-center text-sm text-slate-600">Memuat data teknisi...</p>}{!loading && !technicians.length && <p className="py-10 text-center text-sm text-slate-600">Belum ada data teknisi.</p>}</section>
    {showForm && <div className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-slate-900/50 p-4" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && setShowForm(false)}>
      <form onSubmit={submit} className="surface-card my-auto w-full max-w-xl space-y-4 shadow-xl" role="dialog" aria-modal="true" aria-label="Form teknisi">
        <div className="flex items-center justify-between"><h2 className="section-title">{editing ? 'Edit Teknisi' : 'Tambah Teknisi'}</h2><button type="button" aria-label="Tutup" onClick={() => setShowForm(false)} className="grid h-11 w-11 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-ink"><X size={16} aria-hidden="true" /></button></div>
        <label className="field-label">Nama teknisi<input className="field-input" required maxLength={255} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <div className="grid gap-4 sm:grid-cols-2"><label className="field-label">Nomor WhatsApp (internal)<input className="field-input" value={form.phone_wa} onChange={(e) => setForm({ ...form, phone_wa: e.target.value })} /></label><label className="field-label">Kontak internal<input className="field-input" value={form.contact_info} onChange={(e) => setForm({ ...form, contact_info: e.target.value })} /></label></div>
        <label className="field-label">Spesialisasi<input className="field-input" value={form.specialization} onChange={(e) => setForm({ ...form, specialization: e.target.value })} /></label>
        <label className="field-label">Tautkan akun Agent<select className="field-input" value={form.user_id} onChange={(e) => setForm({ ...form, user_id: e.target.value })}><option value="">Tanpa akun</option>{agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name} · {agent.email}</option>)}</select></label>
        {error && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        <div className="flex justify-end gap-2 pt-2"><button type="button" className="btn-secondary" onClick={() => setShowForm(false)}><X size={16} />Batal</button><button disabled={busy} className="btn-brand">{busy ? <Loader2 size={16} /> : <Save size={16} />}{busy ? 'Menyimpan...' : 'Simpan'}</button></div>
      </form>
    </div>}
  </div>;
}
