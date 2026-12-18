import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PublicAnnouncements from '../components/PublicAnnouncements';

export default function Landing() {
  const navigate = useNavigate();
  const [ticket, setTicket] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const check = (event) => {
    event.preventDefault();
    if (!ticket.trim() || !code.trim()) return setError('Nomor tiket dan kode lacak wajib diisi.');
    navigate(`/cek-status?ticket=${encodeURIComponent(ticket.trim())}&code=${encodeURIComponent(code.trim())}`);
  };
  return <div>
    <PublicAnnouncements />
    <section className="overflow-hidden rounded-[2rem] bg-[#10264a] px-6 py-12 text-white sm:px-12 sm:py-16">
      <p className="text-sm font-semibold uppercase tracking-[.2em] text-blue-200">XYZ Helpdesk</p>
      <h1 className="mt-4 max-w-3xl text-4xl font-bold leading-tight tracking-tight sm:text-5xl">Bantuan IT, lebih mudah diakses.</h1>
      <p className="mt-5 max-w-2xl text-base leading-7 text-blue-100/80">Laporkan kendala atau ajukan layanan. Tim kami akan meninjau laporan dan memberikan tautan untuk memantau penanganannya.</p>
      <Link to="/lapor" className="mt-8 inline-flex rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#10264a] transition hover:bg-blue-50">Buat Laporan Baru <span className="ml-2">→</span></Link>
    </section>
    <div className="mt-7 grid gap-6 lg:grid-cols-2">
      <section className="surface-card flex flex-col justify-between">
        <div><p className="text-sm font-semibold text-brand">Punya kendala?</p><h2 className="mt-2 text-2xl font-bold text-ink">Ceritakan kebutuhan Anda</h2><p className="mt-2 text-sm leading-6 text-slate-500">Sampaikan informasi yang diperlukan agar tim IT dapat membantu dengan tepat.</p></div>
        <Link to="/lapor" className="primary-button mt-6 self-start">Buat Laporan Baru</Link>
      </section>
      <section className="surface-card">
        <p className="text-sm font-semibold text-brand">Pelacakan tiket</p><h2 className="mt-2 text-2xl font-bold text-ink">Cek Status Tiket</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500">Gunakan nomor tiket dan kode lacak yang diberikan setelah laporan divalidasi.</p>
        <form onSubmit={check} className="mt-5 space-y-3">
          <label className="field-label">Nomor Tiket<input className="field-input" value={ticket} onChange={(e) => setTicket(e.target.value)} placeholder="TKT-2026-0001" /></label>
          <label className="field-label">Kode Lacak<input className="field-input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-XXXX" /></label>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button className="primary-button w-full sm:w-auto">Lacak Tiket</button>
        </form>
      </section>
    </div>
    <section className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5">
      <div><h2 className="font-bold text-ink">Butuh panduan cepat?</h2><p className="mt-1 text-sm text-slate-500">Cari jawaban di halaman FAQ sebelum mengajukan laporan.</p></div>
      <Link to="/faq" className="secondary-button">Buka FAQ</Link>
    </section>
  </div>;
}
