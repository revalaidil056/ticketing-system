import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { getErrorMessage, publicApi, submitPublicTicket } from '../api';
import PublicAnnouncements from '../components/PublicAnnouncements';
import { ArrowLeft, CheckCircle2, Loader2, Send, X } from '../components/Icons';

const attachmentTypes = '.png,.jpg,.jpeg,.webp,.pdf';

export default function PublicNewTicket() {
  const location = useLocation();
  const navigate = useNavigate();
  const [followUp, setFollowUp] = useState(() => location.state?.followUp || null);
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(() => ({
    reporter_name: '', reporter_email: '', reporter_contact: '',
    type: ['request', 'issue'].includes(location.state?.followUp?.ticket_type)
      ? location.state.followUp.ticket_type
      : 'issue',
    category_id: location.state?.followUp?.category_id ? String(location.state.followUp.category_id) : '',
    subject: location.state?.followUp?.subject || '',
    nama_aset: location.state?.followUp?.nama_aset || '',
    description: '',
    reporter_department: location.state?.followUp?.department || '',
    website: ''
  }));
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
    if (busy) return;
    setError('');
    if (attachment && attachment.size > 5 * 1024 * 1024) return setError('Ukuran lampiran maksimal 5 MB');
    const body = new FormData();
    Object.entries(form).forEach(([key, value]) => body.append(key, value));
    if (attachment) body.append('attachment', attachment);
    setBusy(true);
    try {
      const { data } = await submitPublicTicket(body, followUp);
      setRequestRef(data.data.request_ref);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  if (requestRef) return <section className="mx-auto max-w-2xl surface-card text-center">
    <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-700"><CheckCircle2 size={28} /></span>
    <p className="mt-5 text-sm font-semibold text-emerald-700">Pengajuan terkirim</p>
    <h1 className="page-title">Laporan menunggu validasi Admin</h1>
    <p className="mt-3 text-sm leading-6 text-slate-600">Simpan referensi pengajuan ini. Setelah Admin meninjau laporan, Anda akan menerima nomor tiket, kode lacak, dan tautan pemantauan.</p>
    <p className="code-ticket mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xl font-bold tracking-wide text-ink">{requestRef}</p>
    <Link to="/" className="btn-secondary mt-6"><ArrowLeft size={16} />Kembali ke Beranda</Link>
  </section>;
  return <div className="mx-auto max-w-3xl">
    <PublicAnnouncements />
    <p className="text-xs font-bold uppercase tracking-wider text-[#07213E]">Formulir publik</p><h1 className="page-title">Buat Laporan Baru</h1>
    <p className="mt-2 text-sm text-slate-600">Lengkapi detail pelapor dan kebutuhan. Laporan akan ditinjau sebelum nomor tiket dan kode lacak diterbitkan.</p>
    <form onSubmit={submit} className="surface-card mt-6 space-y-5">
      {followUp && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-brand-tint px-4 py-3 text-sm text-[#07213E]">
        <p>Laporan ini akan ditautkan sebagai lanjutan dari <b className="code-ticket">{followUp.parent_ticket_number}</b>.</p>
        <button type="button" className="btn-secondary !h-8 px-2.5 text-xs" onClick={() => {
          setFollowUp(null);
          navigate('/lapor', { replace: true, state: null });
        }}><X size={14} />Batalkan tautan</button>
      </div>}
      {error && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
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
      {form.type === 'issue' && <label className="field-label">Nama aset<input className="field-input" maxLength={255} value={form.nama_aset} onChange={set('nama_aset')} placeholder="Opsional" /></label>}
      <label className="field-label">Subjek<input className="field-input" required maxLength={255} value={form.subject} onChange={set('subject')} placeholder="Ringkasan kebutuhan atau kendala" /></label>
      <label className="field-label">{form.type === 'request' ? 'Detail permintaan' : 'Deskripsi gangguan'}<textarea className="field-input min-h-36 resize-y" required maxLength={10000} value={form.description} onChange={set('description')} placeholder="Jelaskan konteks dan informasi yang membantu tim IT..." /></label>
      <label className="field-label">Lampiran (opsional)<input className="field-input !h-auto py-2" type="file" accept={attachmentTypes} onChange={(event) => setAttachment(event.target.files?.[0] || null)} /><span className="mt-1.5 block text-xs font-normal text-slate-500">PNG, JPG, WEBP, atau PDF · Maksimal 5 MB</span></label>
      <div className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden" aria-hidden="true">
        <label htmlFor="website-field">Abaikan kolom ini</label><input id="website-field" tabIndex="-1" autoComplete="off" value={form.website} onChange={set('website')} />
      </div>
      <div className="flex justify-end gap-3 border-t border-slate-100 pt-5"><Link to="/" className="btn-secondary"><ArrowLeft size={16} />Batal</Link><button disabled={busy || categories.length === 0} className="btn-brand">{busy ? <Loader2 size={16} /> : <Send size={16} />}{busy ? 'Mengirim...' : 'Kirim Laporan'}</button></div>
    </form>
  </div>;
}
