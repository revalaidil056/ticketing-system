import { useCallback, useEffect, useState } from 'react';
import api, { getErrorMessage } from '../api';

const tabs = [
  ['pending', 'Menunggu Validasi'],
  ['approved', 'Sudah Divalidasi'],
  ['rejected', 'Ditolak']
];

export default function AdminValidations() {
  const [status, setStatus] = useState('pending');
  const [tickets, setTickets] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');
  const [result, setResult] = useState(null);
  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/admin/ticket-validations', { params: { status } });
      setTickets(data.data);
      setPendingCount(data.pendingCount);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }, [status]);
  useEffect(() => { load(); }, [load]);

  const approve = async (ticket) => {
    setBusyId(ticket.id);
    setError('');
    try {
      const { data } = await api.patch(`/admin/ticket-validations/${ticket.id}/approve`);
      setResult(data.data);
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally { setBusyId(null); }
  };
  const reject = async (event) => {
    event.preventDefault();
    if (!rejecting) return;
    setBusyId(rejecting.id);
    setError('');
    try {
      await api.patch(`/admin/ticket-validations/${rejecting.id}/reject`, { rejection_reason: reason });
      setRejecting(null);
      setReason('');
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally { setBusyId(null); }
  };
  const download = async (ticket, attachment) => {
    try {
      const { data } = await api.get(`/admin/ticket-validations/${ticket.id}/attachments/${attachment.id}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = attachment.original_name;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) { setError(getErrorMessage(err)); }
  };
  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setError('');
    } catch {
      setError('Gagal menyalin teks. Periksa izin clipboard browser.');
    }
  };
  const trackingUrl = (ticket) => ticket.ticket_number && ticket.tracking_code
    ? `${window.location.origin}/cek-status?ticket=${encodeURIComponent(ticket.ticket_number)}&code=${encodeURIComponent(ticket.tracking_code)}`
    : '';
  const approvedMessage = (item) => `XYZ Helpdesk\nNomor Tiket: ${item.ticket_number}\nKode Lacak: ${item.tracking_code}\nLink Real-Time: ${item.tracking_url}`;
  const storedMessage = (ticket) => `XYZ Helpdesk\nNomor Tiket: ${ticket.ticket_number}\nKode Lacak: ${ticket.tracking_code}\nLink Real-Time: ${trackingUrl(ticket)}`;
  const waLink = (contact, message) => {
    const digits = String(contact || '').replace(/\D/g, '');
    return digits.length >= 8 ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}` : '';
  };

  return <div>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-sm text-slate-500">Administrasi</p><h1 className="page-title">Validasi Tiket</h1><p className="mt-1 text-sm text-slate-500">Tinjau laporan publik sebelum tiket masuk ke antrean tim IT.</p></div>
      <span className="rounded-full bg-amber-50 px-3 py-1.5 text-sm font-semibold text-amber-800">{pendingCount} menunggu</span>
    </div>
    {error && <div className="mb-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>}
    <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Status validasi">
      {tabs.map(([value, label]) => <button key={value} role="tab" aria-selected={status === value} onClick={() => setStatus(value)} className={`rounded-full px-4 py-2 text-sm font-semibold transition ${status === value ? 'bg-brand text-white' : 'bg-white text-slate-600 hover:bg-slate-100'}`}>{label}{value === 'pending' ? ` (${pendingCount})` : ''}</button>)}
    </div>
    <div className="space-y-5">
      {tickets.map((ticket) => <article key={ticket.id} className="surface-card">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div><p className="text-xs font-bold uppercase tracking-wider text-brand">{ticket.request_ref} · {ticket.ticket_type} · {ticket.category_name || 'Tanpa kategori'}</p><h2 className="mt-2 text-xl font-bold text-ink">{ticket.subject}</h2><p className="mt-1 text-xs text-slate-400">Diajukan {new Date(ticket.created_at).toLocaleString('id-ID')}</p></div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${ticket.validation_status === 'pending' ? 'bg-amber-50 text-amber-800' : ticket.validation_status === 'approved' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{ticket.validation_status === 'pending' ? 'Menunggu' : ticket.validation_status === 'approved' ? 'Disetujui' : 'Ditolak'}</span>
        </div>
        <div className="grid gap-4 py-5 sm:grid-cols-2 lg:grid-cols-4">
          <Info label="Pelapor" value={ticket.reporter_name} /><Info label="Email" value={ticket.reporter_email} />
          <Info label="Departemen" value={ticket.reporter_department || ticket.department} /><Info label="Kontak WA / ekstensi" value={ticket.reporter_contact || '—'} />
        </div>
        <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{ticket.ticket_type === 'request' ? 'Detail permintaan' : 'Deskripsi gangguan'}</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{ticket.detail_permintaan || ticket.deskripsi_gangguan || ticket.description}</p></div>
        {ticket.nama_aset && <Info label="Nama aset" value={ticket.nama_aset} />}
        {ticket.attachments?.length > 0 && <div className="mt-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Lampiran</p><ul className="mt-2 flex flex-wrap gap-2">{ticket.attachments.map((file) => <li key={file.id}><button onClick={() => download(ticket, file)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-brand hover:bg-blue-50">⇩ {file.original_name} ({Math.ceil(file.size_bytes / 1024)} KB)</button></li>)}</ul></div>}
        {ticket.rejection_reason && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700"><b>Alasan penolakan:</b> {ticket.rejection_reason}</p>}
        {ticket.validation_status === 'approved' && ticket.tracking_code && <div className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50/60 p-4">
          <p className="text-sm font-bold text-emerald-900">Tiket telah diterbitkan</p><div className="mt-2 grid gap-2 text-sm sm:grid-cols-2"><Info label="Nomor tiket" value={ticket.ticket_number} /><Info label="Kode lacak" value={ticket.tracking_code} /></div>
          <p className="mt-3 break-all text-xs text-slate-600">{trackingUrl(ticket)}</p>
          <div className="mt-3 flex flex-wrap gap-2"><button onClick={() => copy(storedMessage(ticket))} className="secondary-button !py-2">Salin Pesan Siap Kirim</button>{waLink(ticket.reporter_contact, storedMessage(ticket)) && <a className="primary-button !py-2" target="_blank" rel="noreferrer" href={waLink(ticket.reporter_contact, storedMessage(ticket))}>Kirim via WhatsApp</a>}<a className="secondary-button !py-2" href={trackingUrl(ticket)} target="_blank" rel="noreferrer">Buka Link Real-Time</a></div>
        </div>}
        {ticket.validation_status === 'pending' && <div className="mt-5 flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4">
          <button onClick={() => { setRejecting(ticket); setReason(''); }} disabled={busyId === ticket.id} className="secondary-button !border-red-200 !text-red-700">Tolak</button>
          <button onClick={() => approve(ticket)} disabled={busyId === ticket.id} className="primary-button">{busyId === ticket.id ? 'Memproses...' : 'Validasi & Terbitkan Kode'}</button>
        </div>}
      </article>)}
      {!tickets.length && <div className="surface-card py-12 text-center"><p className="font-semibold text-ink">Tidak ada pengajuan pada tab ini</p><p className="mt-1 text-sm text-slate-400">Pengajuan baru akan muncul di daftar validasi.</p></div>}
    </div>

    {rejecting && <Modal title="Tolak pengajuan tiket" onClose={() => setRejecting(null)}>
      <form onSubmit={reject} className="space-y-4"><p className="text-sm text-slate-600">Pengajuan <b>{rejecting.request_ref}</b> akan ditandai ditolak. Masukkan alasan penolakan.</p>
        <label className="field-label">Alasan<textarea required maxLength={2000} className="field-input min-h-28 resize-y" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        <div className="flex justify-end gap-2"><button type="button" className="secondary-button" onClick={() => setRejecting(null)}>Batal</button><button disabled={busyId === rejecting.id} className="primary-button !bg-red-600 hover:!bg-red-700">{busyId === rejecting.id ? 'Memproses...' : 'Konfirmasi Tolak'}</button></div>
      </form>
    </Modal>}
    {result && <Modal title="Tiket berhasil divalidasi" onClose={() => setResult(null)}>
      <div className="space-y-4"><Info label="Nomor Tiket" value={result.ticket_number} /><Info label="Kode Lacak" value={result.tracking_code} /><div><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Link Real-Time</p><a className="mt-1 block break-all text-sm font-medium text-brand underline" href={result.tracking_url} target="_blank" rel="noreferrer">{result.tracking_url}</a></div>
        <div className="flex flex-wrap gap-2"><button onClick={() => copy(approvedMessage(result))} className="primary-button">Salin Pesan Siap Kirim</button>{waLink(result.reporter_contact, approvedMessage(result)) && <a className="secondary-button" target="_blank" rel="noreferrer" href={waLink(result.reporter_contact, approvedMessage(result))}>Kirim via WhatsApp</a>}</div>
      </div>
    </Modal>}
  </div>;
}

function Info({ label, value }) {
  return <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p><p className="mt-1 break-words text-sm font-medium text-ink">{value || '—'}</p></div>;
}

function Modal({ title, children, onClose }) {
  return <div className="fixed inset-0 z-30 grid place-items-center bg-slate-900/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
      <div className="mb-5 flex items-center justify-between gap-4"><h2 className="text-lg font-bold text-ink">{title}</h2><button aria-label="Tutup" onClick={onClose} className="text-xl text-slate-400 hover:text-ink">×</button></div>{children}
    </section>
  </div>;
}
