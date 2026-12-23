import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api, { getErrorMessage } from '../api';
import { useAuth } from '../context/AuthContext';
import { StatusBadge } from './Dashboard';
import { ArrowLeft, ArrowRight, Download, Eye, Loader2, Lock, MessageSquare, Save, Search, Send } from '../components/Icons';

const pageSize = 25;
const tabLabels = [
  ['mine', 'Tugas Saya'],
  ['waiting', 'Menunggu Balasan'],
  ['active', 'Semua Aktif']
];

function shortTime(value) {
  if (!value) return '';
  return new Date(value).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' });
}

export default function Conversations() {
  const { user } = useAuth();
  const role = String(user?.role || '').trim().toLowerCase();
  const isAgent = role === 'agent';
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = searchParams.get('ticket') || '';
  const [tab, setTab] = useState(isAgent ? 'mine' : 'waiting');
  const [search, setSearch] = useState('');
  const [querySearch, setQuerySearch] = useState('');
  const [page, setPage] = useState(1);
  const [threads, setThreads] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 0 });
  const [summary, setSummary] = useState({ needs_reply_mine_count: 0, needs_reply_queue_count: 0 });
  const [activeTotal, setActiveTotal] = useState(0);
  const [ticket, setTicket] = useState(null);
  const [comments, setComments] = useState([]);
  const [mode, setMode] = useState('public');
  const [body, setBody] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuerySearch(search.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadSummary = useCallback(async () => {
    try {
      const { data } = await api.get('/tickets/summary');
      setSummary(data.data);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }, []);

  const loadThreads = useCallback(async () => {
    setLoadingList(true);
    try {
      const params = { page, limit: pageSize, sort: 'reply_desc', search: querySearch || undefined };
      if (tab === 'mine') {
        params.scope = 'mine';
        params.status = 'active';
      } else {
        params.scope = 'active';
        if (tab === 'waiting') params.needs_reply = 'true';
        else params.status = 'active';
      }
      const { data } = await api.get('/tickets', { params });
      setThreads(data.data);
      setPagination(data.pagination);
      setError('');
      if (tab === 'mine' && isAgent && !data.data.length) {
        const active = await api.get('/tickets', { params: { scope: 'active', status: 'active', limit: 1 } });
        setActiveTotal(active.data.pagination.total);
      } else {
        setActiveTotal(0);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoadingList(false);
    }
  }, [isAgent, page, querySearch, tab]);

  const loadThread = useCallback(async (id) => {
    if (!id) {
      setTicket(null);
      setComments([]);
      return;
    }
    setLoadingThread(true);
    try {
      const [ticketResponse, commentsResponse] = await Promise.all([
        api.get(`/tickets/conversations/${id}`),
        api.get(`/tickets/conversations/${id}/comments`)
      ]);
      setTicket(ticketResponse.data.data);
      setComments(commentsResponse.data.data);
      setError('');
    } catch (err) {
      setTicket(null);
      setComments([]);
      setError(getErrorMessage(err));
    } finally {
      setLoadingThread(false);
    }
  }, []);

  useEffect(() => { loadSummary(); }, [loadSummary]);
  useEffect(() => { loadThreads(); }, [loadThreads]);
  useEffect(() => { loadThread(selectedId); }, [loadThread, selectedId]);
  useEffect(() => {
    const refresh = (event) => {
      loadThreads();
      loadSummary();
      if (!event?.detail?.ticket_id || String(event.detail.ticket_id) === String(selectedId)) loadThread(selectedId);
    };
    window.addEventListener('internal-ticket-event', refresh);
    return () => window.removeEventListener('internal-ticket-event', refresh);
  }, [loadSummary, loadThread, loadThreads, selectedId]);

  const selectThread = (id) => {
    const next = new URLSearchParams(searchParams);
    next.set('ticket', String(id));
    setSearchParams(next);
  };
  const backToList = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('ticket');
    setSearchParams(next);
  };
  const changeTab = (nextTab) => {
    setTab(nextTab);
    setPage(1);
  };
  const changePage = (nextPage) => setPage(nextPage);

  const sendReply = async (event) => {
    event.preventDefault();
    if (!ticket || !body.trim()) return;
    setSending(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('body', body.trim());
      formData.append('is_internal', String(mode === 'internal'));
      await api.post(`/tickets/conversations/${ticket.id}/comments`, formData);
      setBody('');
      await Promise.all([loadThread(ticket.id), loadThreads()]);
      if (mode === 'public') {
        await loadSummary();
        window.dispatchEvent(new Event('conversation-counts-refresh'));
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const downloadConversationAttachment = async (attachment) => {
    try {
      const { data } = await api.get(`/tickets/${ticket.id}/attachments/${attachment.id}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = attachment.original_name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const assignedToOther = isAgent && (
    (ticket?.assigned_to && String(ticket.assigned_to) !== String(user.id)) ||
    (ticket?.assigned_technician_user_id && String(ticket.assigned_technician_user_id) !== String(user.id))
  );
  const showEmptyMineAction = isAgent && tab === 'mine' && !loadingList && !threads.length &&
    (summary.needs_reply_queue_count > 0 || activeTotal > 0);

  return <div className="min-w-0">
    <div className="mb-5">
      <h1 className="page-title">Percakapan</h1>
      <p className="mt-1 text-sm text-slate-500">Tindak lanjuti pesan pelapor tanpa meninggalkan antrean.</p>
    </div>
    {error && <div role="alert" className="mb-4 rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
    <div className="grid min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white lg:h-[calc(100vh-16rem)] lg:min-h-[32rem] lg:grid-cols-[360px_minmax(0,1fr)]">
      <aside className={`${selectedId ? 'hidden' : 'flex'} min-h-0 min-w-0 flex-col border-r border-slate-200 lg:flex`}>
        <div className="border-b border-slate-100 p-4">
          <label className="field-label mb-1.5" htmlFor="conversation-search">Cari Percakapan</label>
          <div className="relative">
            <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input id="conversation-search" className="field-input !mt-0 pl-9" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nomor, subjek, atau pemohon..." />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Filter percakapan">
            {tabLabels.map(([value, label]) => <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => changeTab(value)} className={`min-h-11 min-w-0 rounded-lg border px-1.5 py-2 text-[11px] font-semibold leading-tight transition sm:text-xs ${tab === value ? 'border-slate-200 bg-white text-[#07213E]' : 'border-transparent text-slate-600 hover:text-ink'}`}>{label}</button>)}
          </div>
          {tab === 'waiting' && <p className="num-tabular mt-2 text-xs text-slate-500">{summary.needs_reply_queue_count} menunggu balasan</p>}
        </div>
        <div className="sidebar-scroll min-h-[18rem] flex-1 scroll-smooth overflow-y-auto lg:min-h-0">
          {loadingList && <p className="p-5 text-sm text-slate-500">Memuat percakapan...</p>}
          {!loadingList && threads.map((item) => <button
            key={item.id}
            type="button"
            onClick={() => selectThread(item.id)}
            className={`block w-full min-w-0 border-b border-slate-100 border-l-4 px-4 py-3.5 text-left transition hover:bg-slate-50 ${item.needs_reply ? 'border-l-[#DCA83B]' : 'border-l-transparent'} ${String(selectedId) === String(item.id) ? 'bg-brand-tint/50' : ''}`}
          >
            <div className="flex min-w-0 items-center justify-between gap-2">
              <span className="code-ticket truncate text-xs text-brand">{item.ticket_number}</span>
              <time className="num-tabular shrink-0 text-[10px] text-slate-500">{shortTime(item.last_public_comment_at || item.updated_at)}</time>
            </div>
            <p className="mt-1 truncate text-sm font-semibold text-ink">{item.reporter_name || item.creator_name || 'Pemohon'}</p>
            <p className="mt-0.5 truncate text-xs text-slate-600">{item.subject}</p>
            <div className="mt-2 flex min-w-0 items-start gap-2">
              {item.needs_reply && <span className="shrink-0 rounded-full bg-[#07213E] px-2 py-0.5 text-[10px] font-semibold text-white">Balasan pelapor</span>}
              <p className="line-clamp-2 min-w-0 text-xs leading-5 text-slate-500">{item.last_public_comment_preview || 'Belum ada balasan publik.'}</p>
            </div>
          </button>)}
          {!loadingList && !threads.length && <div className="p-5 text-center">
            <p className="text-sm font-semibold text-ink">Tidak ada percakapan</p>
            <p className="mt-1 text-xs text-slate-500">{tab === 'waiting' ? 'Belum ada tiket yang menunggu balasan pelapor.' : 'Coba ubah pencarian atau filter.'}</p>
            {showEmptyMineAction && <div className="mt-4 border-t border-slate-200 pt-3">
              <p className="num-tabular text-xs text-slate-600">{summary.needs_reply_queue_count} tiket menunggu balasan di antrean.</p>
              <button type="button" onClick={() => changeTab('active')} className="mt-2 min-h-11 text-xs font-bold text-brand hover:underline">Lihat semua percakapan aktif</button>
            </div>}
          </div>}
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-slate-100 p-3">
          <span className="num-tabular text-xs text-slate-500">{pagination.total} tiket</span>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1 || loadingList} onClick={() => changePage(page - 1)} className="secondary-button !h-11 !px-2.5 !text-xs"><ArrowLeft size={14} aria-hidden="true" />Sebelumnya</button>
            <button type="button" disabled={!pagination.totalPages || page >= pagination.totalPages || loadingList} onClick={() => changePage(page + 1)} className="secondary-button !h-11 !px-2.5 !text-xs">Berikutnya<ArrowRight size={14} aria-hidden="true" /></button>
          </div>
        </div>
      </aside>

      <section className={`${selectedId ? 'flex' : 'hidden'} min-h-0 min-w-0 flex-col lg:flex`}>
        {!selectedId && <div className="hidden flex-1 items-center justify-center p-8 text-center lg:flex">
          <div><MessageSquare size={28} className="mx-auto text-[#07213E]" /><p className="mt-3 font-semibold text-ink">Pilih percakapan</p><p className="mt-1 text-sm text-slate-500">Pesan tiket akan tampil di sini.</p></div>
        </div>}
        {selectedId && loadingThread && <p className="p-6 text-sm text-slate-500">Memuat detail percakapan...</p>}
        {selectedId && !loadingThread && ticket && <>
          <header className="border-b border-slate-100 p-4 sm:p-5">
            <button type="button" onClick={backToList} className="btn-secondary !h-11 mb-3 px-2.5 text-xs lg:hidden"><ArrowLeft size={14} aria-hidden="true" />Kembali</button>
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="code-ticket text-xs text-brand">{ticket.ticket_number}</p>
                <h2 className="mt-1 break-words text-base font-bold text-ink sm:text-lg">{ticket.subject}</h2>
                <p className="mt-1 text-sm text-slate-600">{ticket.reporter_name || 'Pemohon'} <span className="mx-1 text-slate-300">·</span> PIC: {ticket.assigned_name || 'Belum ditugaskan'}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2"><StatusBadge status={ticket.status} /><Link to={`/tickets/${ticket.id}`} className="secondary-button !h-11 !px-3 !text-xs"><Eye size={14} aria-hidden="true" />Buka Detail Tiket</Link></div>
            </div>
          </header>
          <div className="sidebar-scroll min-h-[18rem] flex-1 scroll-smooth space-y-3 overflow-y-auto bg-slate-50/60 p-4 sm:p-5 lg:min-h-0">
            {!comments.length && <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">Belum ada pesan di percakapan ini.</p>}
            {comments.map((comment) => <article key={comment.id} className={`max-w-[92%] rounded-2xl border p-3.5 sm:max-w-[82%] ${comment.is_internal ? 'border-amber-200 bg-amber-50' : comment.author_type === 'reporter' ? 'border-slate-200 bg-white' : 'ml-auto border-brand/15 bg-brand-tint/60'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-ink">{comment.is_internal ? 'Catatan Internal' : comment.author_type === 'reporter' ? 'Pelapor' : 'Tim Helpdesk IT'}</p>
                <time className="num-tabular text-[10px] text-slate-500">{shortTime(comment.created_at)}</time>
              </div>
              {comment.is_internal && <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-amber-800">Hanya terlihat tim IT</p>}
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{comment.body}</p>
              {comment.attachments?.length > 0 && <ul className="mt-3 space-y-2">
                {comment.attachments.map((attachment) => <li key={attachment.id}>
                  <button type="button" className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-slate-200 bg-white/80 px-2.5 py-1.5 text-left text-xs font-medium text-brand hover:bg-white hover:underline" onClick={() => downloadConversationAttachment(attachment)}>
                    <Download size={14} /><span className="truncate">{attachment.original_name}</span><span className="num-tabular shrink-0 text-slate-500">({formatFileSize(attachment.size_bytes)})</span><span>Unduh</span>
                  </button>
                </li>)}
              </ul>}
            </article>)}
          </div>
          <div className="border-t border-slate-100 p-4 sm:p-5">
            {assignedToOther && <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900">Tiket ini dipegang oleh <strong>{ticket.assigned_name || 'PIC lain'}</strong>. Pastikan koordinasi sebelum membalas pelapor.</div>}
            {ticket.status === 'Closed'
              ? <p className="rounded-xl bg-slate-100 p-3 text-sm text-slate-600">Tiket sudah ditutup dan diarsipkan; percakapan tidak menerima balasan baru.</p>
              : <form onSubmit={sendReply}>
                  <div className="mb-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => setMode('public')} aria-pressed={mode === 'public'} className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${mode === 'public' ? 'bg-[#07213E] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}><MessageSquare size={14} aria-hidden="true" />Balas Pelapor</button>
                    <button type="button" onClick={() => setMode('internal')} aria-pressed={mode === 'internal'} className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${mode === 'internal' ? 'border-amber-200 bg-amber-50 text-amber-950' : 'border-transparent bg-slate-100 text-slate-700 hover:bg-slate-200'}`}><Lock size={14} aria-hidden="true" />Catatan Internal</button>
                  </div>
                  {mode === 'internal' && <p className="mb-2 text-xs font-medium text-amber-900">Hanya terlihat tim IT, tidak terlihat oleh pelapor.</p>}
                  <label className="field-label mb-1.5" htmlFor="conversation-reply">{mode === 'public' ? 'Tulis Balasan' : 'Catatan Internal'}</label>
                  <textarea id="conversation-reply" className="field-input !mt-0 min-h-28 resize-y" maxLength={10000} value={body} onChange={(event) => setBody(event.target.value)} onKeyDown={(event) => { if (event.ctrlKey && event.key === 'Enter') { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} placeholder={mode === 'public' ? 'Tulis balasan untuk pelapor...' : 'Tulis catatan untuk tim IT...'} />
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                    <span className="num-tabular text-xs text-slate-500">{body.length}/10000 · Ctrl+Enter untuk kirim</span>
                    <button type="submit" disabled={sending || !body.trim()} className={mode === 'public' ? 'btn-brand' : 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-amber-700 px-4 text-sm font-semibold text-white transition hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-60'}>{sending ? <Loader2 size={16} /> : mode === 'public' ? <Send size={16} aria-hidden="true" /> : <Save size={16} aria-hidden="true" />}{sending ? 'Mengirim...' : mode === 'public' ? 'Kirim Balasan' : 'Simpan Catatan'}</button>
                  </div>
                </form>}
          </div>
        </>}
        {selectedId && !loadingThread && !ticket && <div className="p-6 text-sm text-slate-600">Percakapan tidak dapat dimuat. <button type="button" onClick={backToList} className="font-semibold text-brand hover:underline">Kembali ke daftar</button></div>}
      </section>
    </div>
  </div>;
}

function formatFileSize(bytes) {
  if (!Number.isFinite(Number(bytes)) || Number(bytes) < 0) return '';
  return Number(bytes) < 1024 * 1024
    ? `${Math.max(1, Math.ceil(Number(bytes) / 1024))} KB`
    : `${(Number(bytes) / (1024 * 1024)).toFixed(1)} MB`;
}
