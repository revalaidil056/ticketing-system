import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api, { getErrorMessage } from '../api';

const allowedAttachmentTypes = '.png,.jpg,.jpeg,.webp,.pdf';

export default function NewTicket() {
  const [params] = useSearchParams();
  const type = params.get('type') === 'request' ? 'request' : 'issue';
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({
    subject: '', department: '', detail_permintaan: '', nama_aset: '',
    deskripsi_gangguan: '', category_id: '', priority: 'Medium'
  });
  const [attachment, setAttachment] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get('/categories')
      .then(({ data }) => setCategories(data.data))
      .catch((err) => setError(getErrorMessage(err)));
  }, []);
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const submit = async (event) => {
    event.preventDefault(); setError(''); setBusy(true);
    if (attachment && attachment.size > 5 * 1024 * 1024) {
      setError('Ukuran lampiran maksimal 5 MB'); setBusy(false); return;
    }
    const data = new FormData();
    Object.entries({ ...form, ticket_type: type }).forEach(([key, value]) => data.append(key, value));
    if (attachment) data.append('attachment', attachment);
    try {
      const response = await api.post('/tickets', data);
      navigate(`/tickets/${response.data.data.id}`, { state: { created: true } });
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setBusy(false); }
  };
  return <div className="mx-auto max-w-3xl">
    <Link to="/tickets" className="text-sm font-semibold text-slate-500 hover:text-brand">← Kembali ke riwayat</Link>
    <div className="mb-6 mt-5"><p className="text-sm text-brand">{type === 'request' ? 'Permintaan layanan' : 'Laporan gangguan'}</p><h1 className="page-title">{type === 'request' ? 'Buat ticket request' : 'Buat ticket issue'}</h1><p className="mt-1 text-sm text-slate-500">Tiket request dan issue mengikuti alur status yang sama, dimulai dari Open.</p></div>
    <form onSubmit={submit} className="surface-card space-y-5">
      {error && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      <label className="field-label">Subjek<input className="field-input" required maxLength={255} placeholder="Ringkasan kebutuhan atau kendala" value={form.subject} onChange={set('subject')} /></label>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="field-label">Departemen<input className="field-input" required maxLength={100} placeholder="Nama departemen" value={form.department} onChange={set('department')} /></label>
        <label className="field-label">Kategori<select className="field-input" required value={form.category_id} onChange={set('category_id')}><option value="">Pilih kategori</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
      </div>
      <label className="field-label">Prioritas<select className="field-input" value={form.priority} onChange={set('priority')}>{['Low', 'Medium', 'High', 'Critical'].map((value) => <option key={value}>{value}</option>)}</select><span className="mt-1 block text-xs font-normal text-slate-400">Target SLA dihitung otomatis dari prioritas.</span></label>
      {type === 'request' ? <label className="field-label">Detail permintaan<textarea className="field-input min-h-36 resize-y" required maxLength={10000} placeholder="Jelaskan layanan yang Anda butuhkan..." value={form.detail_permintaan} onChange={set('detail_permintaan')} /></label> : <>
        <label className="field-label">Nama aset<input className="field-input" required maxLength={255} placeholder="Contoh: Laptop Dell Latitude" value={form.nama_aset} onChange={set('nama_aset')} /></label>
        <label className="field-label">Deskripsi gangguan<textarea className="field-input min-h-36 resize-y" required maxLength={10000} placeholder="Jelaskan gejala dan langkah yang sudah dicoba..." value={form.deskripsi_gangguan} onChange={set('deskripsi_gangguan')} /></label>
      </>}
      <label className="field-label">Lampiran (opsional)<input className="field-input" type="file" accept={allowedAttachmentTypes} onChange={(event) => setAttachment(event.target.files?.[0] || null)} /><span className="mt-1 block text-xs font-normal text-slate-400">PNG, JPG, WEBP, atau PDF · Maksimal 5 MB</span></label>
      {attachment && <p className="text-xs text-slate-500">Dipilih: {attachment.name}</p>}
      <div className="flex justify-end gap-3 border-t border-slate-100 pt-5"><Link to="/tickets" className="secondary-button">Batal</Link><button disabled={busy || categories.length === 0} className="primary-button">{busy ? 'Mengirim...' : 'Kirim tiket'}</button></div>
    </form>
  </div>;
}
