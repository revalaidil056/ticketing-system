import { useCallback, useEffect, useState } from 'react';
import api, {
  getErrorMessage,
  getPasswordChangeRequests,
  reviewPasswordChangeRequest
} from '../api';
import { Ban, KeyRound, Loader2, Plus, Save, Search, X } from '../components/Icons';

const supportedRoles = ['admin', 'agent'];
const blankForm = { name: '', email: '', department: '', password: '', role: 'agent' };
const requestStatusStyles = {
  pending: 'bg-amber-50 text-amber-800',
  approved: 'bg-emerald-50 text-emerald-800',
  rejected: 'bg-red-50 text-red-800',
  used: 'bg-slate-100 text-slate-700',
  expired: 'bg-slate-100 text-slate-700'
};
const requestStatusLabels = {
  pending: 'Menunggu',
  approved: 'Disetujui',
  rejected: 'Ditolak',
  used: 'Digunakan',
  expired: 'Kedaluwarsa'
};

export default function Users() {
  const [activeTab, setActiveTab] = useState('users');
  const [users, setUsers] = useState([]);
  const [passwordRequests, setPasswordRequests] = useState([]);
  const [passwordRequestsLoading, setPasswordRequestsLoading] = useState(true);
  const [passwordRequestsError, setPasswordRequestsError] = useState('');
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(blankForm);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/users', { params: { search: search || undefined } });
      setUsers(data.data); setError('');
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setLoading(false); }
  }, [search]);
  useEffect(() => { load(); }, [load]);

  const loadPasswordRequests = useCallback(async () => {
    setPasswordRequestsLoading(true);
    try {
      const { data } = await getPasswordChangeRequests();
      setPasswordRequests(data.data);
      setPasswordRequestsError('');
    } catch (err) {
      setPasswordRequestsError(getErrorMessage(err));
    } finally {
      setPasswordRequestsLoading(false);
    }
  }, []);
  useEffect(() => { loadPasswordRequests(); }, [loadPasswordRequests]);
  useEffect(() => {
    if (!reviewTarget) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape' && !reviewBusy) setReviewTarget(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [reviewTarget, reviewBusy]);

  const addUser = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      await api.post('/users', form);
      setForm(blankForm); setShowForm(false); setNotice('Akun berhasil dibuat.'); await load();
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setBusy(false); }
  };
  const updateUser = async (id, changes) => {
    setError(''); setNotice('');
    try { await api.patch(`/users/${id}`, changes); setNotice('Data akun berhasil diperbarui.'); await load(); }
    catch (err) { setError(getErrorMessage(err)); }
  };
  const resetPassword = async (user) => {
    if (!window.confirm(`Buat password sementara baru untuk ${user.name}?`)) return;
    setError(''); setNotice('');
    try {
      const { data } = await api.post(`/users/${user.id}/reset-password`);
      window.alert(`Password sementara (tampilkan sekali):\n\n${data.data.temporary_password}`);
      setNotice(`Password ${user.email} berhasil direset. Sampaikan password sementara dengan aman.`);
    } catch (err) { setError(getErrorMessage(err)); }
  };

  const submitReview = async (event) => {
    event.preventDefault();
    if (!reviewTarget) return;
    setReviewBusy(true);
    setReviewError('');
    try {
      const { data } = await reviewPasswordChangeRequest(
        reviewTarget.id,
        reviewTarget.action,
        { review_note: reviewNote.trim() || undefined }
      );
      setNotice(reviewTarget.action === 'approve' ? 'Permintaan password disetujui.' : 'Permintaan password ditolak.');
      setReviewTarget(null);
      setReviewNote('');
      await loadPasswordRequests();
      window.dispatchEvent(new Event('password-requests-refresh'));
      return data;
    } catch (err) {
      setReviewError(getErrorMessage(err));
    } finally {
      setReviewBusy(false);
    }
  };
  const pendingRequestCount = passwordRequests.filter((request) => request.status === 'pending').length;

  return <div>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><h1 className="page-title">Manajemen User</h1><p className="mt-1 text-sm text-slate-600">Kelola akun, status, reset password, dan permintaan perubahan password.</p></div>{activeTab === 'users' && <button onClick={() => setShowForm(!showForm)} className="primary-button"><Plus size={16} aria-hidden="true" />Tambah User</button>}</div>
    <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Bagian manajemen user">
      <button type="button" role="tab" aria-selected={activeTab === 'users'} onClick={() => setActiveTab('users')} className={`inline-flex min-h-11 items-center rounded-lg border px-4 text-sm font-semibold ${activeTab === 'users' ? 'border-slate-200 bg-white text-[#07213E]' : 'border-transparent text-slate-600 hover:bg-slate-100'}`}>Daftar User</button>
      <button type="button" role="tab" aria-selected={activeTab === 'requests'} onClick={() => setActiveTab('requests')} className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-4 text-sm font-semibold ${activeTab === 'requests' ? 'border-slate-200 bg-white text-[#07213E]' : 'border-transparent text-slate-600 hover:bg-slate-100'}`}>Permintaan Password{pendingRequestCount > 0 && <span className="num-tabular rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-800">{pendingRequestCount}</span>}</button>
    </div>
    {error && <div role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
    {notice && <div className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
    {activeTab === 'users' && showForm && <form onSubmit={addUser} className="surface-card mb-5 grid gap-4 sm:grid-cols-2">
      <h2 className="section-title sm:col-span-2">Tambah akun</h2>
      <label className="field-label">Nama lengkap<input className="field-input" maxLength={255} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      <label className="field-label">Email<input className="field-input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
      <label className="field-label">Departemen<input className="field-input" maxLength={100} value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} /></label>
      <label className="field-label">Role<select className="field-input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}><option value="agent">Agent</option><option value="admin">Admin</option></select></label>
      <label className="field-label sm:col-span-2">Password awal<input className="field-input" type="password" minLength={8} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
      <div className="flex justify-end gap-3 sm:col-span-2"><button type="button" className="btn-secondary" onClick={() => setShowForm(false)}><X size={16} />Batal</button><button disabled={busy} className="btn-brand">{busy ? <Loader2 size={16} /> : <Save size={16} />}{busy ? 'Menyimpan...' : 'Simpan Akun'}</button></div>
    </form>}
    {activeTab === 'users' && <section className="surface-card">
      <div className="mb-5 max-w-sm">
        <label htmlFor="user-search" className="field-label mb-1.5">Cari Akun</label>
        <div className="relative"><Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
        <input id="user-search" className="field-input !mt-0 pl-9" placeholder="Cari nama, email, departemen..." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      </div>
      <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead><tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500"><th className="py-2.5 pl-3 pr-4">Nama</th><th className="py-2.5 pr-4">Email</th><th className="py-2.5 pr-4">Departemen</th><th className="py-2.5 pr-4">Role</th><th className="py-2.5 pr-4">Status</th><th className="py-2.5 pr-3">Tindakan</th></tr></thead><tbody className="divide-y divide-slate-100">
        {users.map((person) => {
          const supportedRole = supportedRoles.includes(person.role);
          return <tr key={person.id} className="transition hover:bg-slate-50/70">
          <td className="py-4 pl-3 pr-4 font-semibold text-ink">{person.name}</td><td className="py-4 pr-4 text-slate-700">{person.email}</td><td className="py-4 pr-4 text-slate-700">{person.department || 'Tidak tersedia'}</td>
          <td className="py-4 pr-4"><select aria-label={`Role ${person.name}`} className="field-input !mt-0 h-10 w-auto min-w-28 pr-9 text-xs" value={supportedRole ? person.role : ''} onChange={(e) => updateUser(person.id, { role: e.target.value })}><option value="" disabled>{supportedRole ? 'Pilih role' : 'Tetapkan role'}</option><option value="agent">Agent</option><option value="admin">Admin</option></select>{!supportedRole && <p className="mt-1 max-w-36 text-[11px] leading-4 text-amber-800">Akun lama: tetapkan role yang didukung sebelum mengubah akun.</p>}</td>
          <td className="py-4 pr-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${person.is_active ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{person.is_active ? 'Aktif' : 'Nonaktif'}</span></td>
          <td className="py-4 pr-3"><div className="flex flex-wrap gap-2"><button disabled={!supportedRole} className="btn-secondary !h-11 !px-3 text-xs" onClick={() => resetPassword(person)}><KeyRound size={14} aria-hidden="true" />Reset Password</button>{person.is_active && <button disabled={!supportedRole} className="btn-danger !h-11 !px-3 text-xs" onClick={() => window.confirm(`Nonaktifkan ${person.name}?`) && updateUser(person.id, { is_active: false })}><Ban size={14} aria-hidden="true" />Nonaktifkan</button>}</div></td>
        </tr>;
        })}
      </tbody></table></div>
      {loading && <p className="py-10 text-center text-sm text-slate-600">Memuat akun...</p>}
      {!loading && !users.length && <p className="py-10 text-center text-sm text-slate-600">Tidak ada akun yang cocok.</p>}
    </section>}
    {activeTab === 'requests' && <section className="surface-card">
      <div className="mb-4">
        <h2 className="section-title">Permintaan Password</h2>
        <p className="mt-1 text-sm text-slate-600">Persetujuan berlaku selama 60 menit dan hanya dapat digunakan satu kali.</p>
      </div>
      {passwordRequestsError && <div role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{passwordRequestsError}<button type="button" onClick={loadPasswordRequests} className="ml-3 min-h-11 font-semibold underline">Coba Lagi</button></div>}
      {passwordRequestsLoading && <p className="py-8 text-center text-sm text-slate-600">Memuat permintaan password...</p>}
      {!passwordRequestsLoading && !passwordRequestsError && passwordRequests.length === 0 && <div className="py-10 text-center"><p className="font-semibold text-ink">Belum ada permintaan password</p><p className="mt-1 text-sm text-slate-600">Permintaan Agent akan muncul di sini.</p></div>}
      {!passwordRequestsLoading && passwordRequests.length > 0 && <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] text-left text-sm">
          <thead><tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
            <th className="py-2.5 pl-3 pr-4">Agent</th><th className="py-2.5 pr-4">Alasan</th><th className="py-2.5 pr-4">Waktu Pengajuan</th><th className="py-2.5 pr-4">Status</th><th className="py-2.5 pr-4">Batas Waktu</th><th className="py-2.5 pr-3">Tindakan</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">{passwordRequests.map((request) => <tr key={request.id} className="align-top hover:bg-slate-50/70">
            <td className="py-4 pl-3 pr-4"><p className="font-semibold text-ink">{request.user_name}</p><p className="mt-1 text-xs text-slate-600">{request.user_email}</p></td>
            <td className="max-w-sm whitespace-pre-wrap py-4 pr-4 text-slate-700">{request.reason}</td>
            <td className="num-tabular whitespace-nowrap py-4 pr-4 text-slate-600">{new Date(request.created_at).toLocaleString('id-ID')}</td>
            <td className="py-4 pr-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${requestStatusStyles[request.status] || 'bg-slate-100 text-slate-700'}`}>{requestStatusLabels[request.status] || request.status}</span>{request.review_note && <p className="mt-2 max-w-48 text-xs text-slate-600">Catatan: {request.review_note}</p>}</td>
            <td className="num-tabular whitespace-nowrap py-4 pr-4 text-slate-600">{request.expires_at ? new Date(request.expires_at).toLocaleString('id-ID') : 'Tidak tersedia'}</td>
            <td className="py-4 pr-3">{request.status === 'pending' ? <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => { setReviewError(''); setReviewNote(''); setReviewTarget({ ...request, action: 'approve' }); }} className="btn-brand !h-11 !px-3 text-xs">Setujui</button>
              <button type="button" onClick={() => { setReviewError(''); setReviewNote(''); setReviewTarget({ ...request, action: 'reject' }); }} className="btn-danger !h-11 !px-3 text-xs">Tolak</button>
            </div> : <span className="text-xs text-slate-500">{request.reviewer_name ? `Ditinjau oleh ${request.reviewer_name}` : 'Tidak ada tindakan'}</span>}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    </section>}
    {reviewTarget && <div className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-slate-900/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !reviewBusy) setReviewTarget(null); }}>
      <form onSubmit={submitReview} className="surface-card my-auto w-full max-w-lg space-y-4 shadow-xl" role="dialog" aria-modal="true" aria-label={reviewTarget.action === 'approve' ? 'Setujui permintaan password' : 'Tolak permintaan password'}>
        <div className="flex items-start justify-between gap-4"><div><h2 className="section-title">{reviewTarget.action === 'approve' ? 'Setujui Permintaan Password' : 'Tolak Permintaan Password'}</h2><p className="mt-1 text-sm text-slate-600">{reviewTarget.user_name} ({reviewTarget.user_email})</p></div><button type="button" aria-label="Tutup" disabled={reviewBusy} onClick={() => setReviewTarget(null)} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-slate-100"><X size={16} aria-hidden="true" /></button></div>
        <p className="text-sm text-slate-700">{reviewTarget.action === 'approve' ? 'Izin berlaku selama 60 menit dan hanya bisa digunakan satu kali.' : 'Permintaan ini akan ditolak.'}</p>
        <label className="field-label">Catatan Admin (opsional)<textarea className="field-input min-h-24 resize-y" maxLength={500} value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} /></label>
        {reviewError && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{reviewError}</div>}
        <div className="flex flex-wrap justify-end gap-2"><button type="button" disabled={reviewBusy} className="btn-secondary" onClick={() => setReviewTarget(null)}>Batal</button><button disabled={reviewBusy} className={reviewTarget.action === 'approve' ? 'btn-brand' : 'btn-danger'}>{reviewBusy ? <Loader2 size={16} /> : null}{reviewBusy ? 'Menyimpan...' : reviewTarget.action === 'approve' ? 'Setujui' : 'Tolak'}</button></div>
      </form>
    </div>}
  </div>;
}
