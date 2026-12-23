import { useCallback, useEffect, useState } from 'react';
import api, {
  createPasswordChangeRequest,
  getErrorMessage,
  getMyPasswordChangeRequest
} from '../api';
import { useAuth } from '../context/AuthContext';
import { Loader2, RefreshCw, Save, Send } from '../components/Icons';

const emptyPasswordForm = { current_password: '', new_password: '', confirm_password: '' };

function formatDate(value) {
  if (!value) return 'Tidak tersedia';
  return new Date(value).toLocaleString('id-ID');
}

export default function ChangePassword({ embedded = false }) {
  const { user } = useAuth();
  const isAgent = user?.role === 'agent';
  const isAdmin = user?.role === 'admin';
  const [form, setForm] = useState(emptyPasswordForm);
  const [reason, setReason] = useState('');
  const [request, setRequest] = useState(null);
  const [requestLoading, setRequestLoading] = useState(true);
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestError, setRequestError] = useState('');
  const [requestNotice, setRequestNotice] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const refreshRequest = useCallback(async () => {
    setRequestLoading(true);
    setRequestError('');
    try {
      const { data } = await getMyPasswordChangeRequest();
      setRequest(data.data);
    } catch (err) {
      setRequestError(getErrorMessage(err));
    } finally {
      setRequestLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAgent) refreshRequest();
    else setRequestLoading(false);
  }, [isAgent, refreshRequest]);

  useEffect(() => {
    if (!isAgent || request?.status !== 'approved' || !request.expires_at) return undefined;
    const remaining = Date.parse(request.expires_at) - Date.now();
    const timer = window.setTimeout(refreshRequest, Math.max(remaining, 0));
    return () => window.clearTimeout(timer);
  }, [isAgent, request, refreshRequest]);

  const submitRequest = async (event) => {
    event.preventDefault();
    setRequestBusy(true);
    setRequestError('');
    setRequestNotice('');
    try {
      await createPasswordChangeRequest({ reason: reason.trim() });
      setReason('');
      setRequestNotice('Permintaan berhasil dikirim kepada Admin.');
      await refreshRequest();
    } catch (err) {
      setRequestError(getErrorMessage(err));
    } finally {
      setRequestBusy(false);
    }
  };

  const submitPassword = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const { data } = await api.put('/auth/change-password', form);
      setNotice(data.message);
      setForm(emptyPasswordForm);
      if (isAgent) await refreshRequest();
    } catch (err) {
      setError(getErrorMessage(err));
      if (isAgent) await refreshRequest();
    } finally {
      setBusy(false);
    }
  };

  const activeApproval = isAgent &&
    request?.status === 'approved' &&
    Number.isFinite(Date.parse(request.expires_at)) &&
    Date.parse(request.expires_at) > Date.now();
  const shownStatus = request?.status === 'approved' && !activeApproval ? 'expired' : request?.status;
  const titleClass = embedded ? 'section-title mb-4' : 'page-title mb-6';

  if (!isAdmin && !isAgent) {
    return <div role="alert" className="surface-card text-sm text-slate-700">Akun tidak memiliki akses untuk mengubah password.</div>;
  }

  if (isAgent) {
    return <div className={embedded ? '' : 'mx-auto max-w-2xl'}>
      {embedded ? <h2 className={titleClass}>Ubah Password</h2> : <h1 className={titleClass}>Ubah Password</h1>}
      {requestLoading && <div className="surface-card flex items-center gap-2 text-sm text-slate-600"><Loader2 size={16} aria-hidden="true" />Memuat status permintaan...</div>}
      {!requestLoading && requestError && <div role="alert" className="surface-card border-red-200 bg-red-50/50">
        <p className="text-sm text-red-800">{requestError}</p>
        <button type="button" onClick={refreshRequest} className="btn-secondary mt-4"><RefreshCw size={15} aria-hidden="true" />Coba Lagi</button>
      </div>}
      {!requestLoading && !requestError && <>
        {requestNotice && <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{requestNotice}</p>}
        <section className="surface-card mb-5">
          <h3 className="section-title">
            {shownStatus === 'pending' ? 'Menunggu persetujuan Admin' :
              activeApproval ? 'Izin disetujui' :
                shownStatus === 'rejected' ? 'Permintaan ditolak' :
                  shownStatus === 'used' ? 'Izin sudah digunakan' :
                    shownStatus === 'expired' ? 'Izin kedaluwarsa' : 'Belum ada permintaan'}
          </h3>
          {request && <div className="mt-3 space-y-2 text-sm text-slate-700">
            <p><span className="font-semibold">Alasan:</span> {request.reason}</p>
            {shownStatus === 'pending' && <p className="num-tabular text-slate-600">Diajukan {formatDate(request.created_at)}</p>}
            {activeApproval && <p className="num-tabular text-slate-600">Izin berlaku sampai {formatDate(request.expires_at)}. Izin hanya dapat digunakan satu kali.</p>}
            {shownStatus === 'rejected' && request.review_note && <p><span className="font-semibold">Catatan Admin:</span> {request.review_note}</p>}
            {shownStatus === 'rejected' && request.reviewed_at && <p className="num-tabular text-slate-600">Ditinjau {formatDate(request.reviewed_at)}</p>}
            {shownStatus === 'used' && request.used_at && <p className="num-tabular text-slate-600">Digunakan {formatDate(request.used_at)}</p>}
            {shownStatus === 'expired' && request.expires_at && <p className="num-tabular text-slate-600">Masa izin berakhir {formatDate(request.expires_at)}</p>}
          </div>}
        </section>
        {shownStatus === 'pending' ? null : activeApproval ? <form onSubmit={submitPassword} className="surface-card space-y-5">
          <h3 className="section-title">Ubah Password</h3>
          {error && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
          {notice && <div role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
          <label className="field-label">Password Lama<input className="field-input" type="password" autoComplete="current-password" required value={form.current_password} onChange={(event) => setForm({ ...form, current_password: event.target.value })} /></label>
          <label className="field-label">Password Baru<input className="field-input" type="password" autoComplete="new-password" required minLength={8} value={form.new_password} onChange={(event) => setForm({ ...form, new_password: event.target.value })} /></label>
          <label className="field-label">Konfirmasi Password Baru<input className="field-input" type="password" autoComplete="new-password" required minLength={8} value={form.confirm_password} onChange={(event) => setForm({ ...form, confirm_password: event.target.value })} /></label>
          <button disabled={busy} className="primary-button">{busy ? <Loader2 size={16} /> : <Save size={16} aria-hidden="true" />}{busy ? 'Menyimpan...' : 'Ubah Password'}</button>
        </form> : <form onSubmit={submitRequest} className="surface-card space-y-5">
          <h3 className="section-title">Ajukan Ganti Password</h3>
          <label className="field-label">Alasan<textarea className="field-input min-h-28 resize-y" required minLength={5} maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
          {requestError && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{requestError}</div>}
          <button disabled={requestBusy} className="primary-button">{requestBusy ? <Loader2 size={16} /> : <Send size={16} aria-hidden="true" />}{requestBusy ? 'Mengirim...' : 'Ajukan Ganti Password'}</button>
        </form>}
      </>}
    </div>;
  }

  return <div className={embedded ? '' : 'mx-auto max-w-2xl'}>
    {embedded ? <h2 className={titleClass}>Ubah Password</h2> : <h1 className={titleClass}>Ubah Password</h1>}
    <form onSubmit={submitPassword} className="surface-card space-y-5">
      {error && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {notice && <div role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
      <label className="field-label">Password Lama<input className="field-input" type="password" autoComplete="current-password" required value={form.current_password} onChange={(event) => setForm({ ...form, current_password: event.target.value })} /></label>
      <label className="field-label">Password Baru<input className="field-input" type="password" autoComplete="new-password" required minLength={8} value={form.new_password} onChange={(event) => setForm({ ...form, new_password: event.target.value })} /></label>
      <label className="field-label">Konfirmasi Password Baru<input className="field-input" type="password" autoComplete="new-password" required minLength={8} value={form.confirm_password} onChange={(event) => setForm({ ...form, confirm_password: event.target.value })} /></label>
      <button disabled={busy} className="primary-button">{busy ? <Loader2 size={16} /> : <Save size={16} aria-hidden="true" />}{busy ? 'Menyimpan...' : 'Perbarui Password'}</button>
    </form>
  </div>;
}
