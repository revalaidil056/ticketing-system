import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { getErrorMessage } from '../api';
import { StatusBadge } from './Dashboard';
import { useAuth } from '../context/AuthContext';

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
  const isStaff = ['admin', 'agent'].includes(user.role);
  const [ticket, setTicket] = useState(null);
  const [comments, setComments] = useState([]);
  const [activity, setActivity] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [categories, setCategories] = useState([]);
  const [agents, setAgents] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [commentBody, setCommentBody] = useState('');
  const [internalNote, setInternalNote] = useState(false);
  const [commentFile, setCommentFile] = useState(null);
  const [updates, setUpdates] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const requests = [
        api.get(`/tickets/${id}`),
        api.get(`/tickets/${id}/comments`),
        api.get(`/tickets/${id}/activity`),
        api.get(`/tickets/${id}/attachments`),
        api.get('/categories')
      ];
      if (isStaff) requests.push(api.get('/users/agents'));
      if (user.role === 'admin') requests.push(api.get('/admin/technicians', { params: { active_only: true } }));
      const responses = await Promise.all(requests);
      setTicket(responses[0].data.data);
      setComments(responses[1].data.data);
      setActivity(responses[2].data.data);
      setAttachments(responses[3].data.data);
      setCategories(responses[4].data.data);
      if (isStaff) setAgents(responses[5].data.data);
      if (user.role === 'admin') setTechnicians(responses[6].data.data);
      setError('');
    } catch (err) { setError(getErrorMessage(err)); }
  }, [id, isStaff]);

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
  const selectableAgents = user.role === 'admin' ? agents : agents.filter((agent) => agent.id === user.id);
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
      setNotice('Balasan berhasil dikirim.'); await load();
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setBusy(false); }
  };

  const saveUpdates = async (event) => {
    event.preventDefault(); setError(''); setNotice(''); setBusy(true);
    try {
      const payload = {
        status: updates.status,
        priority: updates.priority,
        category_id: updates.category_id || null,
        reopen_reason: updates.reopen_reason,
        solution_note: updates.solution_note
      };
      if (user.role === 'admin') {
        payload.assigned_technician_id = updates.assigned_technician_id || null;
      } else if (updates.assigned_to) {
        payload.assigned_to = updates.assigned_to || null;
      }
      await api.patch(`/tickets/${id}`, payload);
      setNotice('Informasi tiket berhasil diperbarui.'); await load();
    } catch (err) { setError(getErrorMessage(err)); }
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

  if (error && !ticket) return <div className="surface-card text-sm text-red-700">{error} <Link to="/tickets" className="font-semibold text-brand">Kembali</Link></div>;
  if (!ticket) return <div className="surface-card text-sm text-slate-500">Memuat detail tiket...</div>;
  const description = ticket.ticket_type === 'request' ? ticket.detail_permintaan : ticket.deskripsi_gangguan || ticket.description;

  return <div className="mx-auto max-w-5xl">
    <Link to="/tickets" className="text-sm font-semibold text-slate-500 hover:text-brand">← Kembali ke riwayat</Link>
    <div className="surface-card mt-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
        <div><p className="text-xs font-semibold uppercase tracking-wider text-brand">{ticket.ticket_number} · {ticket.ticket_type}</p><h1 className="mt-2 text-2xl font-bold text-ink">{ticket.subject}</h1><p className="mt-2 text-sm text-slate-500">Dibuat {new Date(ticket.created_at).toLocaleString('id-ID')} oleh {ticket.creator_name || user.name}</p></div>
        <div className="flex flex-col items-end gap-2"><StatusBadge status={ticket.status} />{ticket.overdue && <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">Overdue SLA</span>}</div>
      </div>
      <div className="grid gap-5 border-b border-slate-100 py-6 sm:grid-cols-2 lg:grid-cols-3">
        <Info label="Departemen" value={ticket.department} />
        <Info label="Kategori" value={ticket.category_name} />
        {ticket.ticket_type === 'issue' && <Info label="Nama aset" value={ticket.nama_aset} />}
        <Info label="Prioritas" value={ticket.priority} />
        <Info label="PIC" value={ticket.assigned_name || 'Belum ditugaskan'} />
        <Info label="Batas SLA" value={ticket.due_at ? new Date(ticket.due_at).toLocaleString('id-ID') : '—'} />
      </div>
      <div className="border-b border-slate-100 py-6"><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{ticket.ticket_type === 'request' ? 'Detail permintaan' : 'Deskripsi gangguan'}</p><p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-700">{description || 'Tidak ada deskripsi.'}</p>
        {unthreadedAttachments.length > 0 && <AttachmentList items={unthreadedAttachments} onDownload={downloadAttachment} />}
      </div>
      {isStaff && <form onSubmit={saveUpdates} className="grid gap-4 border-b border-slate-100 py-6 sm:grid-cols-2 lg:grid-cols-3">
        <h2 className="section-title sm:col-span-2 lg:col-span-3">Kelola tiket</h2>
        <label className="field-label">Status<select className="field-input" value={updates.status || ''} onChange={(e) => setUpdates({ ...updates, status: e.target.value })}>{['Open', 'In Progress', 'Resolved', 'Closed'].map((value) => <option key={value}>{value}</option>)}</select></label>
        <label className="field-label">Prioritas<select className="field-input" value={updates.priority || ''} onChange={(e) => setUpdates({ ...updates, priority: e.target.value })}>{['Low', 'Medium', 'High', 'Critical'].map((value) => <option key={value}>{value}</option>)}</select></label>
        <label className="field-label">Kategori<select className="field-input" value={updates.category_id || ''} onChange={(e) => setUpdates({ ...updates, category_id: e.target.value })}><option value="">Tanpa kategori</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
        {user.role === 'admin'
          ? <label className="field-label">PIC / Teknisi<select className="field-input" value={updates.assigned_technician_id || ''} onChange={(e) => setUpdates({ ...updates, assigned_technician_id: e.target.value })}><option value="">Belum ditugaskan</option>{technicians.map((technician) => <option key={technician.id} value={technician.id}>{technician.name}</option>)}</select></label>
          : <label className="field-label">PIC (agent)<select className="field-input" value={updates.assigned_to || ''} onChange={(e) => setUpdates({ ...updates, assigned_to: e.target.value })}><option value="">Belum ditugaskan</option>{selectableAgents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}</select></label>}
        {updates.status === 'Open' && ['Resolved', 'Closed'].includes(ticket.status) && <label className="field-label sm:col-span-2">Alasan reopen<textarea className="field-input" required value={updates.reopen_reason || ''} onChange={(e) => setUpdates({ ...updates, reopen_reason: e.target.value })} /></label>}
        <label className="field-label sm:col-span-2">Catatan solusi (opsional)<textarea className="field-input" value={updates.solution_note || ''} onChange={(e) => setUpdates({ ...updates, solution_note: e.target.value })} /></label>
        <div className="sm:col-span-2 lg:col-span-3"><button disabled={busy} className="primary-button">{busy ? 'Menyimpan...' : 'Simpan perubahan'}</button></div>
      </form>}

      <section className="border-b border-slate-100 py-6">
        <div className="mb-4"><h2 className="section-title">Percakapan</h2><p className="mt-1 text-xs text-slate-400">Balasan diurutkan dari yang paling awal.</p></div>
        <div className="space-y-4">
          {comments.map((comment) => <article key={comment.id} className={`rounded-xl p-4 ${comment.is_internal ? 'border border-amber-200 bg-amber-50/60' : 'bg-slate-50'}`}>
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold text-ink">{comment.author_name}{comment.is_internal && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">Internal note</span>}</p><time className="text-xs text-slate-400">{new Date(comment.created_at).toLocaleString('id-ID')}</time></div>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{comment.body}</p>
            <AttachmentList items={attachments.filter((item) => String(item.comment_id) === String(comment.id))} onDownload={downloadAttachment} />
          </article>)}
          {!comments.length && <p className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-400">Belum ada balasan.</p>}
        </div>
        <form onSubmit={submitComment} className="mt-5 space-y-3">
          {error && ticket && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
          {notice && <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</div>}
          <label className="field-label">Tulis balasan<textarea className="field-input min-h-24 resize-y" maxLength={10000} value={commentBody} onChange={(e) => setCommentBody(e.target.value)} placeholder="Tambahkan informasi atau balasan..." /></label>
          {isStaff && <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={internalNote} onChange={(e) => setInternalNote(e.target.checked)} /> Internal note (hanya terlihat oleh petugas)</label>}
          <div className="flex flex-wrap items-center justify-between gap-3"><label className="text-sm text-slate-600">Lampiran<input className="ml-2 max-w-56 text-xs" type="file" accept={fileTypes} onChange={(e) => setCommentFile(e.target.files?.[0] || null)} /><span className="ml-2 text-xs text-slate-400">maks. 5 MB</span></label><button disabled={busy} className="primary-button">{busy ? 'Mengirim...' : 'Kirim balasan'}</button></div>
        </form>
      </section>

      <section className="pt-6">
        <h2 className="section-title">Riwayat aktivitas</h2>
        <ol className="mt-4 space-y-4">
          {activity.map((item) => <li key={item.id} className="relative flex gap-3">
            <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-brand" />
            <div className="min-w-0 flex-1 border-b border-slate-50 pb-3"><div className="flex flex-wrap justify-between gap-2"><p className="text-sm font-semibold text-ink">{actionLabels[item.action] || item.action.replaceAll('_', ' ')}{item.is_internal && <span className="ml-2 text-xs text-amber-700">Internal</span>}</p><time className="text-xs text-slate-400">{new Date(item.created_at).toLocaleString('id-ID')}</time></div><p className="mt-1 text-xs text-slate-500">{item.actor_name || 'Sistem'}{item.old_value && item.new_value ? ` · ${item.old_value} → ${item.new_value}` : item.new_value ? ` · ${item.new_value}` : ''}</p>{item.note && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{item.note}</p>}</div>
          </li>)}
          {!activity.length && <li className="text-sm text-slate-400">Belum ada aktivitas.</li>}
        </ol>
      </section>
    </div>
  </div>;
}

function Info({ label, value }) { return <div><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{label}</p><p className="mt-2 text-sm font-medium text-ink">{value || '—'}</p></div>; }

function AttachmentList({ items, onDownload }) {
  if (!items.length) return null;
  return <ul className="mt-3 space-y-2">{items.map((item) => <li key={item.id}><button type="button" className="text-left text-sm font-medium text-brand hover:underline" onClick={() => onDownload(item)}>⇩ {item.original_name} <span className="font-normal text-slate-400">({Math.ceil(item.size_bytes / 1024)} KB)</span></button></li>)}</ul>;
}
