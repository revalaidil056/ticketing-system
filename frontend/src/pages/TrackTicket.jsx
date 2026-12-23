import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { confirmPublicTicket, getErrorMessage, getPublicAttachmentUrl, postPublicTicketComment, publicApi } from '../api';
import { AlertTriangle, Check, CheckCircle2, Download, FileText, Loader2, Plus, RotateCcw, Search, Send, X } from '../components/Icons';

const steps = ['Open', 'In Progress', 'Resolved', 'Closed'];

function uniqueActivities(items = []) {
  const byId = new Map();
  for (const item of items) {
    if (item?.id === undefined || item?.id === null) continue;
    byId.set(`${item.kind || 'activity'}:${item.id}`, item);
  }
  return [...byId.values()].sort((a, b) =>
    new Date(a.created_at) - new Date(b.created_at) ||
    String(a.id).localeCompare(String(b.id), undefined, { numeric: true })
  );
}

function mergeTicket(current, incoming) {
  if (!current || current.ticket_number !== incoming.ticket_number) {
    return { ...incoming, activities: uniqueActivities(incoming.activities) };
  }
  return {
    ...incoming,
    activities: uniqueActivities([...(current.activities || []), ...(incoming.activities || [])])
  };
}

export default function TrackTicket() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const initialState = location.state || {};
  const [ticketNumber, setTicketNumber] = useState(initialState.ticket || params.get('ticket') || '');
  const [code, setCode] = useState(initialState.code || params.get('code') || '');
  const skipStateRef = useRef(false);
  const ticketNumberRef = useRef(initialState.ticket || params.get('ticket') || '');
  const codeRef = useRef(initialState.code || params.get('code') || '');
  const [ticket, setTicket] = useState(null);
  const hasTicket = Boolean(ticket);
  useEffect(() => { ticketNumberRef.current = ticketNumber; }, [ticketNumber]);
  useEffect(() => { codeRef.current = code; }, [code]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [commentBusy, setCommentBusy] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [live, setLive] = useState(false);
  const [commentBody, setCommentBody] = useState('');
  const [confirmNote, setConfirmNote] = useState('');
  const [lightboxAttachment, setLightboxAttachment] = useState(null);

  const load = useCallback(async (number = ticketNumberRef.current, trackingCode = codeRef.current) => {
    const { data } = await publicApi.get('/tickets/track', { params: { ticket: number, code: trackingCode } });
    setTicket(data.data);
    setError('');
    return data.data;
  }, []);

  useEffect(() => {
    if (skipStateRef.current) {
      skipStateRef.current = false;
      setTicketNumber('');
      setCode('');
      setTicket(null);
      setError('');
      return undefined;
    }
    const stateTicket = location.state?.ticket;
    const stateCode = location.state?.code;
    const number = stateTicket || params.get('ticket') || '';
    const trackingCode = stateCode || params.get('code') || '';
    setTicketNumber(number);
    setCode(trackingCode);
    if (!number || !trackingCode) {
      setTicket(null);
      return undefined;
    }
    let active = true;
    setBusy(true);
    load(number, trackingCode).catch((err) => {
      if (active) setError(getErrorMessage(err));
    }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [params, location.state, load]);

  useEffect(() => {
    if (!hasTicket || !ticketNumber || !code) return undefined;
    const query = new URLSearchParams({ ticket: ticketNumber, code });
    const stream = new EventSource(`/api/public/tickets/track/stream?${query.toString()}`);
    let connected = false;
    stream.onopen = () => { connected = true; setLive(true); };
    stream.addEventListener('ticket', (event) => {
      try {
        const incoming = JSON.parse(event.data);
        setTicket((current) => mergeTicket(current, incoming));
        setError('');
      } catch {
        setError('Pembaruan real-time tidak dapat dibaca.');
      }
    });
    stream.onerror = () => { connected = false; setLive(false); };
    const poll = window.setInterval(() => {
      if (!connected) load().catch((err) => setError(getErrorMessage(err)));
    }, 15000);
    return () => {
      window.clearInterval(poll);
      stream.close();
      setLive(false);
    };
  }, [hasTicket, ticketNumber, code, load]);

  useEffect(() => {
    if (!lightboxAttachment) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setLightboxAttachment(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxAttachment]);

  const submitLookup = (event) => {
    event.preventDefault();
    setError('');
    if (!ticketNumber.trim() || !code.trim()) return setError('Nomor tiket dan kode lacak wajib diisi.');
    setTicket(null);
    navigate('/cek-status', { replace: true, state: { ticket: ticketNumber.trim(), code: code.trim() } });
  };

  const resetLookup = () => {
    skipStateRef.current = true;
    setTicket(null);
    setError('');
    setTicketNumber('');
    setCode('');
    setParams(new URLSearchParams());
  };

  const submitComment = async (event) => {
    event.preventDefault();
    if (commentBusy) return;
    const body = commentBody.trim();
    if (body.length < 2 || body.length > 1000) {
      setError('Balasan wajib 2 sampai 1.000 karakter.');
      return;
    }
    setError('');
    setCommentBusy(true);
    try {
      const { data } = await postPublicTicketComment({
        ticket_number: ticketNumber,
        tracking_code: code,
        body
      });
      setTicket((current) => current && mergeTicket(current, {
        ...current,
        activities: [data.data]
      }));
      setCommentBody('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setCommentBusy(false);
    }
  };

  const confirmStatus = async (action) => {
    if (confirmBusy) return;
    const note = confirmNote.trim();
    if (action === 'not_resolved' && (note.length < 10 || note.length > 1000)) {
      setError('Catatan wajib 10 sampai 1.000 karakter.');
      return;
    }
    setError('');
    setConfirmBusy(true);
    try {
      const payload = { ticket_number: ticketNumber, tracking_code: code, action };
      if (action === 'not_resolved') payload.note = note;
      const { data } = await confirmPublicTicket(payload);
      setTicket((current) => mergeTicket(current, data.data));
      setConfirmNote('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setConfirmBusy(false);
    }
  };

  const createFollowUp = () => {
    navigate('/lapor', {
      state: {
        followUp: {
          parent_ticket_number: ticket.ticket_number,
          parent_tracking_code: code,
          subject: ticket.subject,
          ticket_type: ticket.type,
          category_id: ticket.category_id,
          nama_aset: ticket.nama_aset,
          department: ticket.department
        }
      }
    });
  };

  const canReply = ticket && ['Open', 'In Progress', 'Resolved'].includes(ticket.status);

  return <div className="mx-auto max-w-4xl">
    <h1 className="page-title">Cek Status Tiket</h1>
    <p className="mt-2 text-sm text-slate-600">Masukkan nomor tiket dan kode lacak yang Anda terima setelah validasi.</p>
    {!ticket && <form onSubmit={submitLookup} className="surface-card mt-6 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <label className="field-label">Nomor Tiket<input className="field-input h-10 code-ticket" value={ticketNumber} onChange={(e) => setTicketNumber(e.target.value)} placeholder="TKT-2026-0001" /></label>
      <label className="field-label">Kode Lacak<input className="field-input h-10 code-ticket" value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-XXXX" /></label>
      <button disabled={busy} className="primary-button h-10">{busy ? <Loader2 size={16} /> : <Search size={16} />}{busy ? 'Memeriksa...' : 'Lacak Tiket'}</button>
    </form>}
    {ticket && <div className="mt-4 flex flex-wrap items-center justify-end gap-3"><Link to="/" className="text-sm font-medium text-slate-600 hover:text-[#07213E] transition-colors">Kembali ke Beranda</Link><button type="button" onClick={resetLookup} className="secondary-button h-10">Cek Tiket Lain</button></div>}
    {error && <div role="alert" className="mt-5 flex flex-wrap items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      <div className="flex items-start gap-2.5"><AlertTriangle size={18} className="mt-0.5 shrink-0 text-red-600" /><span>{error}</span></div>
      <button type="button" onClick={() => { setError(''); setTicketNumber(''); setCode(''); setParams(new URLSearchParams()); }} className="btn-secondary !h-8 px-3 text-xs"><RotateCcw size={14} />Reset Pencarian</button>
    </div>}
    {!ticket && !busy && !error && <div className="mt-6 rounded-xl border border-slate-200/80 bg-white p-8 text-center">
      <Search size={24} aria-hidden="true" className="mx-auto text-slate-500" />
      <p className="mt-3 text-sm font-semibold text-ink">Belum ada tiket yang ditampilkan</p>
      <p className="mt-1 text-sm text-slate-500">Masukkan Nomor Tiket dan Kode Lacak di atas untuk melihat progres dan percakapan.</p>
    </div>}
    {ticket && <section className="surface-card mt-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#07213E]"><span className="code-ticket">{ticket.ticket_number}</span> · {ticket.type} · {ticket.category || 'Tanpa kategori'}</p>
          <h2 className="mt-2 text-2xl font-bold text-ink">{ticket.subject}</h2>
          {ticket.parent_ticket_number && <p className="mt-2 inline-flex rounded-full bg-brand-tint px-3 py-1 text-xs font-semibold text-[#07213E]">Lanjutan dari <span className="ml-1 code-ticket">{ticket.parent_ticket_number}</span></p>}
        </div>
        <div className="flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800"><span className={`h-2 w-2 rounded-full ${live ? 'bg-emerald-600' : 'bg-amber-500'}`} />{live ? 'Live · terhubung' : 'Menghubungkan · pembaruan tiap 15 dtk'}</div>
      </div>
      <div className="my-7 grid grid-cols-4">
        {steps.map((step, index) => {
          const current = steps.indexOf(ticket.status);
          const done = index <= current;
          const activeStep = index === current;
          return <div key={step} className="relative text-center">
            {index > 0 && <span className={`absolute left-0 right-1/2 top-3 h-0.5 ${index <= current ? 'bg-[#07213E]' : 'bg-slate-200'}`} />}
            {index < steps.length - 1 && <span className={`absolute left-1/2 right-0 top-3 h-0.5 ${index < current ? 'bg-[#07213E]' : 'bg-slate-200'}`} />}
            <span className={`num-tabular relative mx-auto grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${done ? 'bg-[#07213E] text-white' : 'bg-slate-200 text-slate-600'} ${activeStep ? 'ring-4 ring-[#DCA83B]/40' : ''}`}>{done ? <Check size={13} /> : index + 1}</span>
            <span className={`mt-2 block text-[11px] sm:text-sm ${activeStep ? 'font-bold text-[#07213E]' : 'font-medium text-slate-600'}`}>{step}</span>
          </div>;
        })}
      </div>
      <div className="grid gap-5 border-y border-slate-100 py-5 sm:grid-cols-3">
        <Info label="PIC / Teknisi" value={ticket.assignee} />
        <Info label="Batas SLA" value={ticket.due_at ? new Date(ticket.due_at).toLocaleString('id-ID') : 'Belum ditentukan'} tabular />
        <Info label="Pembaruan terakhir" value={ticket.updated_at ? new Date(ticket.updated_at).toLocaleString('id-ID') : '-'} tabular />
      </div>
      <div className="py-5"><h3 className="text-sm font-bold text-ink">Deskripsi</h3><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-600">{ticket.description || 'Tidak ada deskripsi.'}</p></div>
      <div className="border-t border-slate-100 pt-5"><h3 className="text-sm font-bold text-ink">Aktivitas &amp; komentar publik</h3>
        <ol className="mt-4 space-y-2.5">{uniqueActivities(ticket.activities).map((item) => {
          const isComment = item.kind === 'comment';
          const isReporter = item.author_type === 'reporter';
          if (isComment) {
            return <li key={`${item.kind}-${item.id}`} className={`rounded-xl border p-4 ${isReporter ? 'border-slate-200 bg-slate-50/90' : 'border-amber-200 bg-amber-50/70'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${isReporter ? 'bg-[#07213E] text-white' : 'bg-[#DCA83B] text-[#07213E]'}`}>
                  {isReporter ? 'Pelapor' : 'Tim Helpdesk IT'}
                </span>
                <time className="num-tabular text-xs text-slate-500">{new Date(item.created_at).toLocaleString('id-ID')}</time>
              </div>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-ink">{item.text}</p>
              {item.attachments?.length > 0 && <ul className="mt-3 space-y-3">
                {item.attachments.map((attachment) => <li key={attachment.id} className="flex flex-wrap items-center gap-3">
                  {attachment.is_image
                    ? <button type="button" onClick={() => setLightboxAttachment(attachment)} aria-label={`Perbesar ${attachment.original_name}`}>
                        <img src={getPublicAttachmentUrl(attachment.id, ticketNumber, code)} alt={attachment.original_name} loading="lazy" referrerPolicy="no-referrer" className="max-w-[260px] rounded-lg border border-slate-200 object-cover cursor-zoom-in" />
                      </button>
                    : <span className="inline-flex max-w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
                        <FileText size={15} /><span className="truncate">{attachment.original_name}</span><span className="num-tabular shrink-0 text-slate-500">{formatFileSize(attachment.file_size)}</span>
                      </span>}
                  <a href={getPublicAttachmentUrl(attachment.id, ticketNumber, code, true)} referrerPolicy="no-referrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-[#07213E] hover:bg-slate-50"><Download size={14} />Unduh</a>
                </li>)}
              </ul>}
            </li>;
          }
          return <li key={`${item.kind}-${item.id}`} className="flex items-start gap-2.5 px-1 py-1 text-xs">
            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-slate-300" />
            <div className="min-w-0 flex-1 border-b border-slate-100 pb-2">
              <div className="flex flex-wrap justify-between gap-2">
                <p className="font-medium text-slate-600">{item.actor_name || 'Pembaruan sistem'}</p>
                <time className="num-tabular text-slate-500">{new Date(item.created_at).toLocaleString('id-ID')}</time>
              </div>
              <p className="mt-0.5 whitespace-pre-wrap break-words text-slate-500">{item.note || ([item.old_value, item.new_value].filter(Boolean).join(' → ')) || item.action}</p>
            </div>
          </li>;
        })}
          {!ticket.activities.length && <li className="text-sm text-slate-500">Belum ada aktivitas publik.</li>}
        </ol>
      </div>

      {canReply && <section className="mt-6 border-t border-slate-100 pt-5">
        <form onSubmit={submitComment} className="space-y-3">
          <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-bold text-ink">Kirim Balasan</h3><span className="num-tabular text-xs text-slate-500">{commentBody.length}/1000</span></div>
          <textarea className="brand-input field-input min-h-28 w-full resize-y" maxLength={1000} value={commentBody} onChange={(event) => setCommentBody(event.target.value)} placeholder="Tulis informasi tambahan untuk tim helpdesk..." />
          <div className="flex justify-end"><button disabled={commentBusy || commentBody.trim().length < 2} className="btn-brand primary-button h-10">{commentBusy ? <Loader2 size={16} /> : <Send size={16} />}{commentBusy ? 'Mengirim...' : 'Kirim Balasan'}</button></div>
        </form>
      </section>}

      {ticket.status === 'Resolved' && <section className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
        <h3 className="text-sm font-bold text-emerald-950">Apakah kendala sudah teratasi?</h3>
        <p className="mt-1 text-sm text-emerald-900">Konfirmasi hasil penanganan. Jika masih bermasalah, sertakan catatan agar tim dapat melanjutkan pemeriksaan.</p>
        <label className="mt-4 block text-xs font-semibold text-slate-700">Catatan jika masih bermasalah
          <textarea className="brand-input field-input mt-1.5 min-h-24 w-full resize-y" maxLength={1000} value={confirmNote} onChange={(event) => setConfirmNote(event.target.value)} placeholder="Jelaskan masalah yang masih terjadi (minimal 10 karakter)" />
        </label>
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          <button type="button" disabled={confirmBusy || confirmNote.trim().length < 10} onClick={() => confirmStatus('not_resolved')} className="secondary-button h-10"><RotateCcw size={15} />Masih Bermasalah</button>
          <button type="button" disabled={confirmBusy} onClick={() => confirmStatus('close')} className="btn-brand primary-button h-10">{confirmBusy ? <Loader2 size={16} /> : <CheckCircle2 size={16} />}{confirmBusy ? 'Menyimpan...' : 'Sudah Beres'}</button>
        </div>
      </section>}

      {ticket.status === 'Closed' && <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-sm text-slate-700">Jika kendala muncul kembali, buat laporan lanjutan yang tertaut ke tiket ini.</p>
        <button type="button" onClick={createFollowUp} className="btn-brand primary-button h-10"><Plus size={16} />Buat Laporan Lanjutan</button>
      </div>}
    </section>}
    {lightboxAttachment && <div role="dialog" aria-modal="true" aria-label="Pratinjau lampiran" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setLightboxAttachment(null)}>
      <button type="button" autoFocus aria-label="Tutup pratinjau" className="absolute right-4 top-4 grid min-h-[44px] min-w-[44px] place-items-center rounded-full bg-white/10 p-2 text-white hover:bg-white/20" onClick={() => setLightboxAttachment(null)}><X size={22} aria-hidden="true" /></button>
      <img src={getPublicAttachmentUrl(lightboxAttachment.id, ticketNumber, code)} alt={lightboxAttachment.original_name} referrerPolicy="no-referrer" className="max-h-[90vh] max-w-full rounded-lg object-contain" onClick={(event) => event.stopPropagation()} />
    </div>}
  </div>;
}

function Info({ label, value, tabular = false }) {
  return <div><p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p><p className={`mt-2 text-sm font-medium text-ink ${tabular ? 'num-tabular' : ''}`}>{value || '-'}</p></div>;
}

function formatFileSize(bytes) {
  if (!Number.isFinite(Number(bytes)) || Number(bytes) < 0) return '';
  return Number(bytes) < 1024 * 1024
    ? `${Math.max(1, Math.ceil(Number(bytes) / 1024))} KB`
    : `${(Number(bytes) / (1024 * 1024)).toFixed(1)} MB`;
}
