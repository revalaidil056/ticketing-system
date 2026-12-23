import { useEffect, useState } from 'react';
import api, { getErrorMessage } from '../api';
import { StatusBadge } from './Dashboard';
import { Download, Loader2 } from '../components/Icons';

export default function Reports() {
  const [report, setReport] = useState([]);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    Promise.all([api.get('/reports/tickets'), api.get('/reports/statistics')])
      .then(([rows, summary]) => { setReport(rows.data.data); setStats(summary.data.data); })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);
  const download = async () => {
    setBusy(true); setError('');
    try {
      const { data } = await api.get('/reports/export', { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url; link.download = `laporan-tiket-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setBusy(false); }
  };
  return <div>
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><h1 className="page-title">Laporan Tiket</h1><p className="mt-1 text-sm text-slate-600">Ringkasan dan data seluruh tiket Helpdesk Pusdatin Kemenimipas.</p></div><button disabled={busy || loading} onClick={download} className="btn-brand">{busy ? <Loader2 size={16} /> : <Download size={16} />}{busy ? 'Menyiapkan Excel...' : 'Unduh Excel (.xlsx)'}</button></div>
    {error && <div role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
    <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[['Total Tiket', stats?.total], ['Aktif', stats?.active], ['Terselesaikan', stats?.resolved], ['Ditutup', stats?.closed]].map(([label, value]) => <div key={label} className="surface-card"><p className="text-sm font-medium text-slate-600">{label}</p><p className="num-tabular mt-3 text-3xl font-bold text-ink">{loading ? '...' : value ?? 0}</p></div>)}</div>
    <section className="surface-card"><div className="mb-5"><h2 className="section-title">Data Tiket</h2><p className="num-tabular mt-1 text-xs text-slate-600">{loading ? 'Memuat data...' : `${report.length} tiket tercatat`}</p></div><div className="overflow-x-auto"><table className="w-full min-w-[740px] text-left text-sm"><thead><tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600"><th className="py-2.5 pl-3 pr-4">Nomor</th><th className="py-2.5 pr-4">Subjek</th><th className="py-2.5 pr-4">Jenis</th><th className="py-2.5 pr-4">Pemohon</th><th className="py-2.5 pr-4">Status</th><th className="py-2.5 pr-3">Tanggal</th></tr></thead><tbody className="divide-y divide-slate-100">{report.map((t) => <tr key={t.ticket_number} className="transition hover:bg-slate-50/70"><td className="code-ticket py-3.5 pl-3 pr-4 text-[#07213E]">{t.ticket_number}</td><td className="py-3.5 pr-4 font-semibold text-ink">{t.subject}</td><td className="py-3.5 pr-4 capitalize text-slate-700">{t.ticket_type}</td><td className="py-3.5 pr-4 text-slate-700">{t.creator_name || 'Tidak tersedia'}</td><td className="py-3.5 pr-4"><StatusBadge status={t.status} /></td><td className="num-tabular py-3.5 pr-3 whitespace-nowrap text-slate-600">{new Date(t.created_at).toLocaleDateString('id-ID')}</td></tr>)}</tbody></table></div>{loading && <p className="py-8 text-center text-sm text-slate-600">Memuat data tiket...</p>}{!loading && !report.length && <p className="py-8 text-center text-sm text-slate-600">Belum ada tiket untuk ditampilkan.</p>}</section>
  </div>;
}
