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
    <section className="overflow-hidden rounded-[2rem] bg-brand px-6 py-11 text-white sm:px-12 sm:py-14">
      <p className="text-xs font-bold uppercase tracking-[.22em] text-brand-gold">XYZ Helpdesk · PT XYZ</p>
      <h1 className="mt-3 max-w-3xl text-3xl font-bold leading-tight tracking-tight sm:text-5xl">Bantuan IT, lebih mudah diakses.</h1>
      <p className="mt-4 max-w-2xl text-base leading-7 text-slate-200">Laporkan kendala atau ajukan layanan IT. Setelah divalidasi Admin, Anda akan menerima nomor tiket dan kode lacak untuk memantau progresnya.</p>
      <div className="mt-7 flex flex-wrap items-center gap-3">
        <Link to="/lapor" className="inline-flex h-11 items-center rounded-xl bg-brand-gold px-5 text-sm font-bold text-brand shadow-sm transition hover:brightness-105 active:scale-[0.98]">Buat Laporan Baru <span className="ml-2">→</span></Link>
        <Link to="/cek-status" className="inline-flex h-11 items-center rounded-xl border border-white/25 bg-white/10 px-5 text-sm font-semibold text-white transition hover:bg-white/15">Cek Status Tiket</Link>
      </div>
    </section>
    <div className="mt-7 grid gap-6 lg:grid-cols-2">
      <section className="surface-card flex flex-col justify-between">
        <div><p className="text-sm font-semibold text-brand">Punya kendala atau permintaan?</p><h2 className="mt-2 text-2xl font-bold text-ink">Ajukan Tiket Layanan</h2><p className="mt-2 text-sm leading-6 text-slate-600">Sampaikan detail perangkat, lokasi, atau kendala agar tim IT dapat menindaklanjuti dengan cepat.</p></div>
        <Link to="/lapor" className="primary-button mt-6 self-start">Buat Laporan Baru</Link>
      </section>
      <section className="surface-card">
        <p className="text-sm font-semibold text-brand">Pelacakan tiket</p><h2 className="mt-2 text-2xl font-bold text-ink">Cek Status Tiket</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">Masukkan nomor tiket dan kode lacak yang diberikan setelah laporan divalidasi.</p>
        <form onSubmit={check} className="mt-5 space-y-3">
          <label className="field-label">Nomor Tiket<input className="field-input code-ticket" value={ticket} onChange={(e) => setTicket(e.target.value)} placeholder="TKT-2026-0001" /></label>
          <label className="field-label">Kode Lacak<input className="field-input code-ticket" value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-XXXX" /></label>
          {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button className="primary-button w-full sm:w-auto">Lacak Tiket</button>
        </form>
      </section>
    </div>
    <section className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5">
      <div><h2 className="font-bold text-ink">Butuh panduan cepat?</h2><p className="mt-1 text-sm text-slate-600">Cari solusi mandiri di halaman FAQ sebelum mengajukan laporan.</p></div>
      <Link to="/faq" className="secondary-button">Buka FAQ</Link>
    </section>
  </div>;
}
