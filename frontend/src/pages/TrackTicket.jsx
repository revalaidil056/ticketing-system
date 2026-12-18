import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getErrorMessage, publicApi } from '../api';

const steps = ['Open', 'In Progress', 'Resolved', 'Closed'];

export default function TrackTicket() {
  const [params, setParams] = useSearchParams();
  const [ticketNumber, setTicketNumber] = useState(params.get('ticket') || '');
  const [code, setCode] = useState(params.get('code') || '');
  const [ticket, setTicket] = useState(null);
  const hasTicket = Boolean(ticket);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);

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
        setTicket(JSON.parse(event.data));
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

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (!ticketNumber.trim() || !code.trim()) return setError('Nomor tiket dan kode lacak wajib diisi.');
    setBusy(true);
    const next = new URLSearchParams({ ticket: ticketNumber.trim(), code: code.trim() });
    setParams(next);
    try { await load(ticketNumber.trim(), code.trim()); }
    catch (err) { setTicket(null); setError(getErrorMessage(err)); }
    finally { setBusy(false); }
  };

  return <div className="mx-auto max-w-4xl">
    <p className="text-sm font-semibold text-brand">Pelacakan tiket</p><h1 className="page-title">Cek Status Tiket</h1>
    <p className="mt-2 text-sm text-slate-500">Masukkan nomor tiket dan kode lacak yang Anda terima setelah validasi.</p>
    <form onSubmit={submit} className="surface-card mt-6 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <label className="field-label">Nomor Tiket<input className="field-input" value={ticketNumber} onChange={(e) => setTicketNumber(e.target.value)} /></label>
      <label className="field-label">Kode Lacak<input className="field-input" value={code} onChange={(e) => setCode(e.target.value)} /></label>
      <button disabled={busy} className="primary-button">{busy ? 'Memeriksa...' : 'Lacak Tiket'}</button>
    </form>
    {error && <div className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>}
    {ticket && <section className="surface-card mt-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
        <div><p className="text-xs font-bold uppercase tracking-wider text-brand">{ticket.ticket_number} · {ticket.type} · {ticket.category || 'Tanpa kategori'}</p><h2 className="mt-2 text-2xl font-bold text-ink">{ticket.subject}</h2></div>
        <div className="flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700"><span className={`h-2 w-2 rounded-full ${live ? 'bg-emerald-500' : 'bg-amber-400'}`} />{live ? 'Live · terhubung' : 'Menghubungkan · pembaruan cadangan tiap 15 detik'}</div>
      </div>
      <div className="my-7 grid grid-cols-4">
        {steps.map((step, index) => {
          const current = steps.indexOf(ticket.status);
          const done = index <= current;
          return <div key={step} className="relative text-center">
            {index > 0 && <span className={`absolute left-0 right-1/2 top-3 h-0.5 ${index <= current ? 'bg-brand' : 'bg-slate-200'}`} />}
            {index < steps.length - 1 && <span className={`absolute left-1/2 right-0 top-3 h-0.5 ${index < current ? 'bg-brand' : 'bg-slate-200'}`} />}
            <span className={`relative mx-auto grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${done ? 'bg-brand text-white' : 'bg-slate-200 text-slate-500'}`}>{done ? '✓' : index + 1}</span>
            <span className="mt-2 block text-[11px] font-medium text-slate-600 sm:text-sm">{step}</span>
          </div>;
        })}
      </div>
      <div className="grid gap-5 border-y border-slate-100 py-5 sm:grid-cols-3">
        <Info label="PIC / Teknisi" value={ticket.assignee} />
        <Info label="Batas SLA" value={ticket.due_at ? new Date(ticket.due_at).toLocaleString('id-ID') : 'Belum ditentukan'} />
        <Info label="Pembaruan terakhir" value={ticket.updated_at ? new Date(ticket.updated_at).toLocaleString('id-ID') : '—'} />
      </div>
      <div className="py-5"><h3 className="text-sm font-bold text-ink">Deskripsi</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{ticket.description || 'Tidak ada deskripsi.'}</p></div>
      <div className="border-t border-slate-100 pt-5"><h3 className="text-sm font-bold text-ink">Aktivitas & komentar publik</h3>
        <ol className="mt-4 space-y-4">{ticket.activities.map((item) => <li key={`${item.kind}-${item.id}`} className="flex gap-3">
          <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-brand" />
          <div className="min-w-0 flex-1 border-b border-slate-50 pb-3"><div className="flex flex-wrap justify-between gap-2"><p className="text-sm font-semibold text-ink">{item.kind === 'comment' ? item.author_name || 'Balasan' : item.actor_name || 'Pembaruan tiket'}</p><time className="text-xs text-slate-400">{new Date(item.created_at).toLocaleString('id-ID')}</time></div><p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{item.text || item.note || ([item.old_value, item.new_value].filter(Boolean).join(' → ')) || item.action}</p></div>
        </li>)}
          {!ticket.activities.length && <li className="text-sm text-slate-400">Belum ada aktivitas publik.</li>}
        </ol>
      </div>
    </section>}
  </div>;
}

function Info({ label, value }) {
  return <div><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{label}</p><p className="mt-2 text-sm font-medium text-ink">{value || '—'}</p></div>;
}
