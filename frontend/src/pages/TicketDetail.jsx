import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { getErrorMessage } from '../api';
import { StatusBadge } from './Dashboard';
import { useAuth } from '../context/AuthContext';
import { AlertTriangle, ArrowLeft, Download, Loader2, Lock, Save, Send } from '../components/Icons';

const fileTypes = '.png,.jpg,.jpeg,.webp,.pdf';
const actionLabels = {
  created: 'Tiket dibuat',
  status_changed: 'Status diperbarui',
  reopened: 'Tiket dibuka kembali',
  priority_changed: 'Prioritas diperbarui',
  assignment_changed: 'PIC diperbarui',
  category_changed: 'Kategori diperbarui',
  solution_note: 'Catatan solusi',
  comment: 'Balasan ditambahkan',
  internal_note: 'Internal note ditambahkan'
};

export default function TicketDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const role = String(user?.role || '').trim().toLowerCase();
  const isAdmin = role === 'admin';
  const isStaff = ['admin', 'agent'].includes(role);
  const [ticket, setTicket] = useState(null);
  const [comments, setComments] = useState([]);
  const [activity, setActivity] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [categories, setCategories] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [commentBody, setCommentBody] = useState('');
  const [internalNote, setInternalNote] = useState(false);
  const [commentFile, setCommentFile] = useState(null);
  const [updates, setUpdates] = useState({});
  const [error, setError] = useState('');
  const [updateError, setUpdateError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const requests = [
        api.get(`/tickets/${id}`),
        api.get(`/tickets/${id}/comments`),
        api.get(`/tickets/${id}/activity`),
        api.get(`/tickets/${id}/attachments`),
        api.get('/categories')
      ];
      if (isAdmin) requests.push(api.get('/admin/technicians', { params: { active_only: true } }));
      const responses = await Promise.all(requests);
      setTicket(responses[0].data.data);
      setComments(responses[1].data.data);
      setActivity(responses[2].data.data);
      setAttachments(responses[3].data.data);
      setCategories(responses[4].data.data);
      if (isAdmin) setTechnicians(responses[5].data.data);
      setError('');
    } catch (err) { setError(getErrorMessage(err)); }
  }, [id, isAdmin]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (ticket) setUpdates({
      status: ticket.status,
      priority: ticket.priority,
      category_id: ticket.category_id ? String(ticket.category_id) : '',
      assigned_to: ticket.assigned_to ? String(ticket.assigned_to) : '',
      assigned_technician_id: ticket.assigned_technician_id
        ? String(ticket.assigned_technician_id)
        : String(technicians.find((technician) => String(technician.user_id) === String(ticket.assigned_to))?.id || ''),
      reopen_reason: '',
      solution_note: ''
    });
  }, [ticket, technicians]);

  const unthreadedAttachments = useMemo(() => attachments.filter((item) => !item.comment_id), [attachments]);
  const submitComment = async (event) => {
    event.preventDefault(); setError(''); setNotice('');
    if (commentFile && commentFile.size > 5 * 1024 * 1024) return setError('Ukuran lampiran maksimal 5 MB');
    setBusy(true);
    const data = new FormData();
    data.append('body', commentBody);
    if (isStaff) data.append('is_internal', String(internalNote));
    if (commentFile) data.append('attachment', commentFile);
    try {
      await api.post(`/tickets/${id}/comments`, data);
      setCommentBody(''); setCommentFile(null); setInternalNote(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setNotice('Balasan berhasil dikirim.'); await load();
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setBusy(false); }
  };

  const saveUpdates = async (event) => {
    event.preventDefault(); setError(''); setUpdateError(''); setNotice(''); setBusy(true);
    try {
      const payload = {
        status: updates.status,
        priority: updates.priority,
        category_id: updates.category_id || null,
        reopen_reason: updates.reopen_reason,
        solution_note: updates.solution_note
      };
      if (isAdmin) {
        payload.assigned_technician_id = updates.assigned_technician_id || null;
      }
      await api.patch(`/tickets/${id}`, payload);
      setNotice('Informasi tiket berhasil diperbarui.'); await load();
    } catch (err) { setUpdateError(getErrorMessage(err)); }
    finally { setBusy(false); }
  };

  const downloadAttachment = async (attachment) => {
    try {
      const { data } = await api.get(`/tickets/${id}/attachments/${attachment.id}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url; link.download = attachment.original_name;
      document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    } catch (err) { setError(getErrorMessage(err)); }
  };

  if (error && !ticket) return <div role="alert" className="mx-auto max-w-2xl surface-card border-red-200 bg-red-50/40">
    <div className="flex items-start gap-2.5"><AlertTriangle size={20} className="mt-0.5 shrink-0 text-red-600" /><div><h1 className="text-base font-bold text-red-900">Gagal memuat tiket</h1><p className="mt-1 text-sm text-red-800">{error}</p></div></div>
    <Link to="/tickets" className="btn-secondary mt-4"><ArrowLeft size={16} />Kembali ke daftar tiket</Link>
  </div>;
  if (!ticket) return <div className="surface-card text-sm text-slate-600">Memuat detail tiket...</div>;
  const description = ticket.ticket_type === 'request' ? ticket.detail_permintaan : ticket.deskripsi_gangguan || ticket.description;

  return <div className="mx-auto max-w-5xl">
    <Link to="/tickets" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-brand"><ArrowLeft size={15} />Kembali ke riwayat</Link>
    <div className="surface-card mt-4">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
        <div><p className="text-xs font-semibold uppercase tracking-wider text-brand"><span className="code-ticket">{ticket.ticket_number}</span> · {ticket.ticket_type}</p><h1 className="mt-2 text-2xl font-bold text-ink">{ticket.subject}</h1><p className="num-tabular mt-2 text-sm text-slate-600">Dibuat {new Date(ticket.created_at).toLocaleString('id-ID')} oleh {ticket.creator_name || user.name}</p>{ticket.parent_ticket_id && ticket.parent_ticket_number && <Link to={`/tickets/${ticket.parent_ticket_id}`} className="mt-3 inline-flex rounded-full bg-brand-tint px-3 py-1.5 text-xs font-semibold text-[#07213E] hover:bg-brand/15">{ticket.validation_status === 'merged' ? 'Digabung ke' : 'Lanjutan dari'} <span className="code-ticket ml-1">{ticket.parent_ticket_number}</span></Link>}</div>
        <div className="flex flex-col items-end gap-2"><StatusBadge status={ticket.status} />{ticket.overdue && <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">Overdue SLA</span>}</div>
      </div>
      <div className="grid gap-5 border-b border-slate-100 py-6 sm:grid-cols-2 lg:grid-cols-3">
        <Info label="Departemen" value={ticket.department} />
        <Info label="Kategori" value={ticket.category_name} />
        {ticket.ticket_type === 'issue' && <Info label="Nama aset" value={ticket.nama_aset} />}
        <Info label="Prioritas" value={ticket.priority} />
        <Info label="PIC" value={ticket.assigned_name || 'Belum ditugaskan'} />
        <Info label="Batas SLA" value={ticket.due_at ? new Date(ticket.due_at).toLocaleString('id-ID') : 'Tidak tersedia'} tabular />
      </div>
      <div className="border-b border-slate-100 py-6"><p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{ticket.ticket_type === 'request' ? 'Detail permintaan' : 'Deskripsi gangguan'}</p><p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-700">{description || 'Tidak ada deskripsi.'}</p>
        {unthreadedAttachments.length > 0 && <AttachmentList items={unthreadedAttachments} onDownload={downloadAttachment} />}
      </div>
      {ticket.follow_up_tickets?.length > 0 && <section className="border-b border-slate-100 py-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#07213E]">Tiket Lanjutan</h2>
          <span className="num-tabular text-xs font-medium text-slate-500">{ticket.follow_up_tickets.length} tiket</span>
        </div>
        <div className="divide-y divide-slate-100">
          {ticket.follow_up_tickets.map((child) => <Link key={child.id} to={`/tickets/${child.id}`} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 transition-colors hover:bg-slate-50">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <span className="code-ticket shrink-0 text-xs text-[#07213E]">{child.ticket_number}</span>
              <span className="truncate text-sm font-medium text-ink">{child.subject}</span>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <StatusBadge status={child.status} />
              <time className="num-tabular text-xs text-slate-500">{new Date(child.created_at).toLocaleDateString('id-ID')}</time>
            </div>
          </Link>)}
        </div>
      </section>}
      {isAdmin && ticket.merged_tickets_count > 0 && <p className="num-tabular border-b border-slate-100 py-3 text-xs text-slate-500">{ticket.merged_tickets_count} pengajuan duplikat digabung ke tiket ini.</p>}
      {isStaff && <form onSubmit={saveUpdates} className="my-6 grid gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
        <h2 className="section-title sm:col-span-2 lg:col-span-3">Kelola tiket</h2>
        {updateError && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 sm:col-span-2 lg:col-span-3">{updateError}</div>}
        <label className="field-label">Status<select className="field-input" value={updates.status || ''} onChange={(e) => setUpdates({ ...updates, status: e.target.value })}>{['Open', 'In Progress', 'Resolved', 'Closed'].map((value) => <option key={value}>{value}</option>)}</select></label>
        <label className="field-label">Prioritas<select className="field-input" value={updates.priority || ''} onChange={(e) => setUpdates({ ...updates, priority: e.target.value })}>{['Low', 'Medium', 'High', 'Critical'].map((value) => <option key={value}>{value}</option>)}</select></label>
        <label className="field-label">Kategori<select className="field-input" value={updates.category_id || ''} onChange={(e) => setUpdates({ ...updates, category_id: e.target.value })}><option value="">Tanpa kategori</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
        {isAdmin
          ? <label className="field-label">PIC / Teknisi<select className="field-input" value={updates.assigned_technician_id || ''} onChange={(e) => setUpdates({ ...updates, assigned_technician_id: e.target.value })}><option value="">Belum ditugaskan</option>{technicians.map((technician) => <option key={technician.id} value={technician.id}>{technician.name}</option>)}</select></label>
          : <div className="field-label">
              <span className="block">PIC (agent)</span>
              <div aria-disabled="true" className="mt-2 flex h-10 cursor-not-allowed items-center justify-between gap-2 rounded-xl border border-slate-300 bg-slate-100 px-3 text-sm font-medium text-slate-700">
                <span className="truncate">{ticket.assigned_name || 'Belum ditentukan'}</span>
                <span className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600"><Lock size={11} />Terkunci</span>
              </div>
              <span className="mt-1 block text-xs font-normal text-slate-500">Hanya dapat diubah oleh Admin</span>
            </div>}
        {updates.status === 'Open' && ['Resolved', 'Closed'].includes(ticket.status) && <label className="field-label sm:col-span-2">Alasan reopen<textarea className="field-input" required value={updates.reopen_reason || ''} onChange={(e) => setUpdates({ ...updates, reopen_reason: e.target.value })} /></label>}
        <label className="field-label sm:col-span-2">Catatan solusi (opsional)<textarea className="field-input" value={updates.solution_note || ''} onChange={(e) => setUpdates({ ...updates, solution_note: e.target.value })} /></label>
        <div className="sm:col-span-2 lg:col-span-3"><button disabled={busy} className="primary-button">{busy ? <Loader2 size={16} /> : <Save size={16} />}{busy ? 'Menyimpan...' : 'Simpan perubahan'}</button></div>
      </form>}

      <section className="border-b border-slate-100 py-6">
        <div className="mb-4"><h2 className="section-title">Percakapan</h2><p className="mt-1 text-xs text-slate-500">Balasan diurutkan dari yang paling awal.</p></div>
        <div className="space-y-3">
          {comments.map((comment) => <article key={comment.id} className={`border-l-4 px-4 py-3 ${comment.is_internal ? 'border-amber-500 bg-amber-50/70' : 'border-slate-300 bg-slate-50/60'}`}>
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">{comment.author_name}<span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${comment.author_type === 'reporter' ? 'bg-brand text-white' : 'bg-brand-gold text-brand'}`}>{comment.author_type === 'reporter' ? 'Pelapor' : 'Tim Helpdesk IT'}</span>{comment.is_internal && <span className="rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">Internal note</span>}</p><time className="num-tabular text-xs text-slate-500">{new Date(comment.created_at).toLocaleString('id-ID')}</time></div>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{comment.body}</p>
            <AttachmentList items={attachments.filter((item) => String(item.comment_id) === String(comment.id))} onDownload={downloadAttachment} />
          </article>)}
          {!comments.length && <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50/40 py-8 text-center text-sm text-slate-500">Belum ada balasan.</p>}
        </div>
        <form onSubmit={submitComment} className="mt-5 space-y-3">
          {error && ticket && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
          {notice && <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
          <label className="field-label">Tulis balasan<textarea className="field-input min-h-24 resize-y" maxLength={10000} value={commentBody} onChange={(e) => setCommentBody(e.target.value)} placeholder="Tambahkan informasi atau balasan..." /></label>
          {isStaff && <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={internalNote} onChange={(e) => setInternalNote(e.target.checked)} /> Internal note (hanya terlihat oleh petugas)</label>}
          <div className="flex flex-wrap items-center justify-between gap-3"><label className="field-label">Lampiran<input ref={fileInputRef} className="ml-2 max-w-56 text-xs" type="file" accept={fileTypes} onChange={(e) => setCommentFile(e.target.files?.[0] || null)} /><span className="ml-2 text-xs font-normal text-slate-600">Maksimal 5 MB</span></label><button disabled={busy} className="primary-button">{busy ? <Loader2 size={16} /> : <Send size={16} />}{busy ? 'Mengirim...' : 'Kirim Balasan'}</button></div>
        </form>
      </section>

      <section className="pt-6">
        <h2 className="section-title">Riwayat aktivitas</h2>
        <ol className="mt-4 space-y-4">
          {activity.map((item) => <li key={item.id} className="relative flex gap-3">
            <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-brand" />
            <div className="min-w-0 flex-1 border-b border-slate-100 pb-3"><div className="flex flex-wrap justify-between gap-2"><p className="text-sm font-semibold text-ink">{actionLabels[item.action] || item.action.replaceAll('_', ' ')}{item.is_internal && <span className="ml-2 text-xs text-amber-800">Internal</span>}</p><time className="num-tabular text-xs text-slate-500">{new Date(item.created_at).toLocaleString('id-ID')}</time></div><p className="mt-1 text-xs text-slate-600">{item.actor_name || 'Sistem'}{item.old_value && item.new_value ? ` · ${item.old_value} → ${item.new_value}` : item.new_value ? ` · ${item.new_value}` : ''}</p>{item.note && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{item.note}</p>}</div>
          </li>)}
          {!activity.length && <li className="text-sm text-slate-500">Belum ada aktivitas.</li>}
        </ol>
      </section>
    </div>
  </div>;
}

function Info({ label, value, tabular = false }) { return <div><p className="text-xs font-semibold uppercase tracking-wider text-slate-600">{label}</p><p className={`mt-2 text-sm font-medium text-ink ${tabular ? 'num-tabular' : ''}`}>{value || 'Tidak tersedia'}</p></div>; }

function AttachmentList({ items, onDownload }) {
  if (!items.length) return null;
  return <ul className="mt-3 space-y-2">{items.map((item) => <li key={item.id}><button type="button" className="inline-flex items-center gap-1.5 text-left text-sm font-medium text-brand hover:underline" onClick={() => onDownload(item)}><Download size={14} />{item.original_name} <span className="num-tabular font-normal text-slate-500">({Math.ceil(item.size_bytes / 1024)} KB)</span></button></li>)}</ul>;
}
