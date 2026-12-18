import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { confirmPublicTicket, getErrorMessage, postPublicTicketComment, publicApi } from '../api';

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
  const [params, setParams] = useSearchParams();
  const [ticketNumber, setTicketNumber] = useState(params.get('ticket') || '');
  const [code, setCode] = useState(params.get('code') || '');
  const [ticket, setTicket] = useState(null);
  const hasTicket = Boolean(ticket);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [commentBusy, setCommentBusy] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [live, setLive] = useState(false);
  const [commentBody, setCommentBody] = useState('');
  const [confirmNote, setConfirmNote] = useState('');

  const load = useCallback(async (number = ticketNumber, trackingCode = code) => {
    const { data } = await publicApi.get('/tickets/track', { params: { ticket: number, code: trackingCode } });
    setTicket(data.data);
    setError('');
    return data.data;
  }, [ticketNumber, code]);

  useEffect(() => {
    const number = params.get('ticket') || '';
    const trackingCode = params.get('code') || '';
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
  }, [params, load]);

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

  const submitLookup = (event) => {
    event.preventDefault();
    setError('');
    if (!ticketNumber.trim() || !code.trim()) return setError('Nomor tiket dan kode lacak wajib diisi.');
    setTicket(null);
    setParams(new URLSearchParams({ ticket: ticketNumber.trim(), code: code.trim() }));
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
    <p className="text-sm font-semibold text-brand">Pelacakan tiket</p><h1 className="page-title">Cek Status Tiket</h1>
    <p className="mt-2 text-sm text-slate-600">Masukkan nomor tiket dan kode lacak yang Anda terima setelah validasi.</p>
    <form onSubmit={submitLookup} className="surface-card mt-6 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <label className="field-label">Nomor Tiket<input className="field-input h-10 code-ticket" value={ticketNumber} onChange={(e) => setTicketNumber(e.target.value)} placeholder="TKT-2026-0001" /></label>
      <label className="field-label">Kode Lacak<input className="field-input h-10 code-ticket" value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-XXXX" /></label>
      <button disabled={busy} className="primary-button h-10">{busy ? 'Memeriksa...' : 'Lacak Tiket'}</button>
    </form>
    {error && <div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
    {ticket && <section className="surface-card mt-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand"><span className="code-ticket">{ticket.ticket_number}</span> · {ticket.type} · {ticket.category || 'Tanpa kategori'}</p>
          <h2 className="mt-2 text-2xl font-bold text-ink">{ticket.subject}</h2>
          {ticket.parent_ticket_number && <p className="mt-2 inline-flex rounded-full bg-brand-tint px-3 py-1 text-xs font-semibold text-brand">Lanjutan dari <span className="ml-1 code-ticket">{ticket.parent_ticket_number}</span></p>}
        </div>
        <div className="flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800"><span className={`h-2 w-2 rounded-full ${live ? 'bg-emerald-600' : 'bg-amber-500'}`} />{live ? 'Live · terhubung' : 'Menghubungkan · pembaruan tiap 15 dtk'}</div>
      </div>
      <div className="my-7 grid grid-cols-4">
        {steps.map((step, index) => {
          const current = steps.indexOf(ticket.status);
          const done = index <= current;
          const activeStep = index === current;
          return <div key={step} className="relative text-center">
            {index > 0 && <span className={`absolute left-0 right-1/2 top-3 h-0.5 ${index <= current ? 'bg-brand' : 'bg-slate-200'}`} />}
            {index < steps.length - 1 && <span className={`absolute left-1/2 right-0 top-3 h-0.5 ${index < current ? 'bg-brand' : 'bg-slate-200'}`} />}
            <span className={`num-tabular relative mx-auto grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${done ? 'bg-brand text-white' : 'bg-slate-200 text-slate-600'} ${activeStep ? 'ring-4 ring-brand-gold/30' : ''}`}>{done ? '✓' : index + 1}</span>
            <span className={`mt-2 block text-[11px] sm:text-sm ${activeStep ? 'font-bold text-brand' : 'font-medium text-slate-600'}`}>{step}</span>
          </div>;
        })}
      </div>
      <div className="grid gap-5 border-y border-slate-100 py-5 sm:grid-cols-3">
        <Info label="PIC / Teknisi" value={ticket.assignee} />
        <Info label="Batas SLA" value={ticket.due_at ? new Date(ticket.due_at).toLocaleString('id-ID') : 'Belum ditentukan'} tabular />
        <Info label="Pembaruan terakhir" value={ticket.updated_at ? new Date(ticket.updated_at).toLocaleString('id-ID') : '—'} tabular />
      </div>
      <div className="py-5"><h3 className="text-sm font-bold text-ink">Deskripsi</h3><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-600">{ticket.description || 'Tidak ada deskripsi.'}</p></div>
      <div className="border-t border-slate-100 pt-5"><h3 className="text-sm font-bold text-ink">Aktivitas & komentar publik</h3>
        <ol className="mt-4 space-y-3">{uniqueActivities(ticket.activities).map((item) => {
          const isComment = item.kind === 'comment';
          const isReporter = item.author_type === 'reporter';
          if (isComment) {
            return <li key={`${item.kind}-${item.id}`} className={`rounded-xl border p-4 ${isReporter ? 'border-brand/15 bg-brand-tint/60' : 'border-brand-gold/30 bg-brand-gold-soft/70'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${isReporter ? 'bg-brand text-white' : 'bg-brand-gold text-brand'}`}>
                    {isReporter ? 'Pelapor' : 'Tim Helpdesk IT'}
                  </span>
                </div>
                <time className="num-tabular text-xs text-slate-500">{new Date(item.created_at).toLocaleString('id-ID')}</time>
              </div>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-ink">{item.text}</p>
            </li>;
          }
          return <li key={`${item.kind}-${item.id}`} className="flex gap-3 px-1">
            <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-slate-300" />
            <div className="min-w-0 flex-1 border-b border-slate-100 pb-3">
              <div className="flex flex-wrap justify-between gap-2">
                <p className="text-xs font-semibold text-slate-700">{item.actor_name || 'Pembaruan sistem'}</p>
                <time className="num-tabular text-xs text-slate-500">{new Date(item.created_at).toLocaleString('id-ID')}</time>
              </div>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-600">{item.note || ([item.old_value, item.new_value].filter(Boolean).join(' → ')) || item.action}</p>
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
          <div className="flex justify-end"><button disabled={commentBusy || commentBody.trim().length < 2} className="btn-brand primary-button h-10">{commentBusy ? 'Mengirim...' : 'Kirim Balasan'}</button></div>
        </form>
      </section>}

      {ticket.status === 'Resolved' && <section className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
        <h3 className="text-sm font-bold text-emerald-950">Apakah kendala sudah teratasi?</h3>
        <p className="mt-1 text-sm text-emerald-900">Konfirmasi hasil penanganan. Jika masih bermasalah, sertakan catatan agar tim dapat melanjutkan pemeriksaan.</p>
        <label className="mt-4 block text-xs font-semibold text-slate-700">Catatan jika masih bermasalah
          <textarea className="brand-input field-input mt-1.5 min-h-24 w-full resize-y" maxLength={1000} value={confirmNote} onChange={(event) => setConfirmNote(event.target.value)} placeholder="Jelaskan masalah yang masih terjadi (minimal 10 karakter)" />
        </label>
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          <button type="button" disabled={confirmBusy || confirmNote.trim().length < 10} onClick={() => confirmStatus('not_resolved')} className="secondary-button h-10">Masih Bermasalah</button>
          <button type="button" disabled={confirmBusy} onClick={() => confirmStatus('close')} className="btn-brand primary-button h-10">{confirmBusy ? 'Menyimpan...' : 'Sudah Beres'}</button>
        </div>
      </section>}

      {ticket.status === 'Closed' && <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-sm text-slate-700">Jika kendala muncul kembali, buat laporan lanjutan yang tertaut ke tiket ini.</p>
        <button type="button" onClick={createFollowUp} className="btn-brand primary-button h-10">Buat Laporan Lanjutan</button>
      </div>}
    </section>}
  </div>;
}

function Info({ label, value, tabular = false }) {
  return <div><p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p><p className={`mt-2 text-sm font-medium text-ink ${tabular ? 'num-tabular' : ''}`}>{value || '—'}</p></div>;
}
