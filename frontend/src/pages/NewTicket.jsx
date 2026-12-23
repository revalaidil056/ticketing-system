import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api, { getErrorMessage } from '../api';
import { ArrowLeft, Loader2, Send } from '../components/Icons';

const allowedAttachmentTypes = '.png,.jpg,.jpeg,.webp,.pdf';

export default function NewTicket() {
  const [params, setParams] = useSearchParams();
  const type = params.get('type') === 'issue' ? 'issue' : 'request';
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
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
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setCategoriesLoading(false));
  }, []);
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const chooseType = (nextType) => {
    const nextParams = new URLSearchParams(params);
    nextParams.set('type', nextType);
    setParams(nextParams, { replace: true });
  };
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
    <Link to="/tickets" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-brand"><ArrowLeft size={15} />Kembali ke riwayat</Link>
    <div className="mb-6 mt-5"><h1 className="page-title">Buat Tiket Baru</h1><p className="mt-1 text-sm text-slate-600">Pilih jenis tiket. Semua tiket mengikuti alur status yang sama dan dimulai dari Open.</p></div>
    <form onSubmit={submit} className="surface-card space-y-5">
      {error && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      <div>
        <p className="field-label">Jenis tiket</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-2" role="group" aria-label="Pilih jenis tiket">
          <button type="button" aria-pressed={type === 'request'} onClick={() => chooseType('request')} className={`rounded-xl border p-4 text-left transition ${type === 'request' ? 'border-brand bg-brand-tint ring-2 ring-brand/15' : 'border-slate-200 hover:bg-slate-50'}`}>
            <span className="block font-semibold text-ink">Permintaan Layanan</span><span className="mt-1 block text-sm font-normal text-slate-600">Akses, instalasi, atau layanan IT yang dibutuhkan.</span>
          </button>
          <button type="button" aria-pressed={type === 'issue'} onClick={() => chooseType('issue')} className={`rounded-xl border p-4 text-left transition ${type === 'issue' ? 'border-brand bg-brand-tint ring-2 ring-brand/15' : 'border-slate-200 hover:bg-slate-50'}`}>
            <span className="block font-semibold text-ink">Laporkan Gangguan</span><span className="mt-1 block text-sm font-normal text-slate-600">Kerusakan atau kendala pada perangkat dan layanan IT.</span>
          </button>
        </div>
      </div>
      <label className="field-label">Subjek<input className="field-input" required maxLength={255} placeholder="Ringkasan kebutuhan atau kendala" value={form.subject} onChange={set('subject')} /></label>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="field-label">Departemen<input className="field-input" required maxLength={100} placeholder="Nama departemen" value={form.department} onChange={set('department')} /></label>
          <label className="field-label">Kategori<select className="field-input" required value={form.category_id} onChange={set('category_id')}><option value="">{categoriesLoading ? 'Memuat kategori...' : 'Pilih kategori'}</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
      </div>
      <label className="field-label">Prioritas<select className="field-input" value={form.priority} onChange={set('priority')}>{['Low', 'Medium', 'High', 'Critical'].map((value) => <option key={value}>{value}</option>)}</select><span className="mt-1 block text-xs font-normal text-slate-500">Target SLA dihitung otomatis dari prioritas.</span></label>
      {type === 'request' ? <label className="field-label">Detail permintaan<textarea className="field-input min-h-36 resize-y" required maxLength={10000} placeholder="Jelaskan layanan yang Anda butuhkan..." value={form.detail_permintaan} onChange={set('detail_permintaan')} /></label> : <>
        <label className="field-label">Nama aset<input className="field-input" required maxLength={255} placeholder="Contoh: Laptop Dell Latitude" value={form.nama_aset} onChange={set('nama_aset')} /></label>
        <label className="field-label">Deskripsi gangguan<textarea className="field-input min-h-36 resize-y" required maxLength={10000} placeholder="Jelaskan gejala dan langkah yang sudah dicoba..." value={form.deskripsi_gangguan} onChange={set('deskripsi_gangguan')} /></label>
      </>}
      <label className="field-label">Lampiran (opsional)<input className="field-input" type="file" accept={allowedAttachmentTypes} onChange={(event) => setAttachment(event.target.files?.[0] || null)} /><span className="mt-1 block text-xs font-normal text-slate-500">PNG, JPG, WEBP, atau PDF, maksimal 5 MB</span></label>
      {attachment && <p className="text-xs text-slate-500">Dipilih: {attachment.name}</p>}
      <div className="flex justify-end gap-3 border-t border-slate-100 pt-5"><Link to="/tickets" className="btn-secondary"><ArrowLeft size={16} aria-hidden="true" />Batal</Link><button disabled={busy || categoriesLoading || categories.length === 0} className="btn-brand">{busy ? <Loader2 size={16} /> : <Send size={16} aria-hidden="true" />}{busy ? 'Mengirim...' : categoriesLoading ? 'Memuat kategori...' : 'Kirim Tiket'}</button></div>
    </form>
  </div>;
}
