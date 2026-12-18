import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getErrorMessage, publicApi } from '../api';
import PublicAnnouncements from '../components/PublicAnnouncements';

const attachmentTypes = '.png,.jpg,.jpeg,.webp,.pdf';

export default function PublicNewTicket() {
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({
    reporter_name: '', reporter_email: '', reporter_department: '', reporter_contact: '',
    type: 'issue', category_id: '', subject: '', description: '', website: ''
  });
  const [attachment, setAttachment] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [requestRef, setRequestRef] = useState('');
  useEffect(() => {
    publicApi.get('/categories')
      .then(({ data }) => setCategories(data.data))
      .catch((err) => setError(getErrorMessage(err)));
  }, []);
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (attachment && attachment.size > 5 * 1024 * 1024) return setError('Ukuran lampiran maksimal 5 MB');
    const body = new FormData();
    Object.entries(form).forEach(([key, value]) => body.append(key, value));
    if (attachment) body.append('attachment', attachment);
    setBusy(true);
    try {
      const { data } = await publicApi.post('/tickets', body);
      setRequestRef(data.data.request_ref);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  if (requestRef) return <section className="mx-auto max-w-2xl surface-card text-center">
    <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-2xl text-emerald-600">✓</span>
    <p className="mt-5 text-sm font-semibold text-emerald-700">Pengajuan terkirim</p>
    <h1 className="page-title">Laporan menunggu validasi Admin</h1>
    <p className="mt-3 text-sm leading-6 text-slate-500">Simpan referensi pengajuan ini. Setelah Admin meninjau laporan, Anda akan menerima nomor tiket, kode lacak, dan tautan pemantauan.</p>
    <p className="mt-6 rounded-xl bg-slate-50 p-4 text-xl font-bold tracking-wide text-ink">{requestRef}</p>
    <Link to="/" className="secondary-button mt-6">Kembali ke Beranda</Link>
  </section>;
  return <div className="mx-auto max-w-3xl">
    <PublicAnnouncements />
    <p className="text-sm font-semibold text-brand">Formulir publik</p><h1 className="page-title">Buat Laporan Baru</h1>
    <p className="mt-2 text-sm text-slate-500">Lengkapi detail pelapor dan kebutuhan. Laporan akan ditinjau sebelum nomor tiket dan kode lacak diterbitkan.</p>
    <form onSubmit={submit} className="surface-card mt-6 space-y-5">
      {error && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="field-label">Nama pelapor<input className="field-input" required maxLength={255} autoComplete="name" value={form.reporter_name} onChange={set('reporter_name')} /></label>
        <label className="field-label">Email<input className="field-input" required type="email" maxLength={255} autoComplete="email" value={form.reporter_email} onChange={set('reporter_email')} /></label>
        <label className="field-label">Departemen<input className="field-input" required maxLength={100} value={form.reporter_department} onChange={set('reporter_department')} /></label>
        <label className="field-label">Kontak WA / ekstensi (opsional)<input className="field-input" maxLength={100} value={form.reporter_contact} onChange={set('reporter_contact')} /></label>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="field-label">Jenis laporan<select className="field-input" value={form.type} onChange={set('type')}><option value="issue">Issue / Gangguan</option><option value="request">Request / Permintaan</option></select></label>
        <label className="field-label">Kategori<select className="field-input" required value={form.category_id} onChange={set('category_id')}><option value="">Pilih kategori</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
      </div>
      <label className="field-label">Subjek<input className="field-input" required maxLength={255} value={form.subject} onChange={set('subject')} placeholder="Ringkasan kebutuhan atau kendala" /></label>
      <label className="field-label">{form.type === 'request' ? 'Detail permintaan' : 'Deskripsi gangguan'}<textarea className="field-input min-h-36 resize-y" required maxLength={10000} value={form.description} onChange={set('description')} placeholder="Jelaskan konteks dan informasi yang membantu tim IT..." /></label>
      <label className="field-label">Lampiran (opsional)<input className="field-input" type="file" accept={attachmentTypes} onChange={(event) => setAttachment(event.target.files?.[0] || null)} /><span className="mt-1 block text-xs font-normal text-slate-400">PNG, JPG, WEBP, atau PDF · Maksimal 5 MB</span></label>
      <div className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden" aria-hidden="true">
        <label htmlFor="website-field">Abaikan kolom ini</label><input id="website-field" tabIndex="-1" autoComplete="off" value={form.website} onChange={set('website')} />
      </div>
      <div className="flex justify-end gap-3 border-t border-slate-100 pt-5"><Link to="/" className="secondary-button">Batal</Link><button disabled={busy || categories.length === 0} className="primary-button">{busy ? 'Mengirim...' : 'Kirim Laporan'}</button></div>
    </form>
  </div>;
}
