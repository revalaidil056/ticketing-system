import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PublicAnnouncements from '../components/PublicAnnouncements';
import { ArrowRight, HelpCircle, Plus, Search } from '../components/Icons';

const steps = [
  { num: '01', title: 'Kirim Pengajuan (REQ)', desc: 'Isi formulir laporan atau permintaan layanan TI untuk mendapatkan nomor referensi REQ.' },
  { num: '02', title: 'Validasi Admin & Kode Lacak', desc: 'Admin memverifikasi laporan Anda dan menerbitkan Nomor Tiket serta Kode Lacak resmi.' },
  { num: '03', title: 'Pantau & Balas Real-Time', desc: 'Lacak progres penanganan, kirim balasan dua arah, dan konfirmasi penyelesaian.' }
];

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
    <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#07213E] px-6 py-10 text-white sm:px-10 sm:py-12">
      <div className="flex items-center gap-3.5">
        <img src="/logo-kemenimipas.png" alt="Logo Kemenimipas" className="h-12 w-12 shrink-0 rounded-full object-contain ring-1 ring-[#DCA83B]/40" />
        <div>
          <p className="text-xs font-bold uppercase tracking-[.2em] text-[#DCA83B]">Pusat Data dan Informasi</p>
          <p className="text-sm font-semibold text-slate-200">Helpdesk Pusdatin Kemenimipas</p>
        </div>
      </div>
      <h1 className="mt-5 max-w-3xl text-3xl font-bold leading-tight tracking-tight sm:text-4xl">Layanan Bantuan Teknologi Informasi</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-200 sm:text-base">Laporkan kendala perangkat, jaringan, atau ajukan layanan TI. Setiap laporan melalui validasi Admin sebelum nomor tiket dan kode lacak diterbitkan.</p>
      <div className="mt-7 flex flex-wrap items-center gap-3">
        <Link to="/lapor" className="btn-gold h-11 px-5"><Plus size={16} />Buat Laporan <ArrowRight size={16} /></Link>
        <Link to="/cek-status" className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/10 px-5 text-sm font-medium text-white transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA83B]"><Search size={16} />Lacak Status Tiket</Link>
      </div>
    </section>

    <section className="mt-6 rounded-xl border border-slate-200/80 bg-white p-5 shadow-soft sm:p-6" aria-label="Alur layanan">
      <p className="text-xs font-bold uppercase tracking-wider text-[#07213E]">Alur Layanan</p>
      <div className="mt-4 grid gap-5 divide-y divide-slate-100 md:grid-cols-3 md:divide-x md:divide-y-0">
        {steps.map((item, idx) => (
          <div key={item.num} className={idx > 0 ? 'pt-4 md:pl-5 md:pt-0' : ''}>
            <span className="num-tabular inline-flex h-6 items-center rounded bg-[#07213E] px-2 text-xs font-bold text-[#DCA83B]">{item.num}</span>
            <h2 className="mt-2.5 text-sm font-bold text-ink">{item.title}</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">{item.desc}</p>
          </div>
        ))}
      </div>
    </section>

    <div className="mt-6 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
      <section className="surface-card">
        <p className="text-xs font-bold uppercase tracking-wider text-[#07213E]">Pelacakan cepat</p>
        <h2 className="mt-1.5 text-xl font-bold text-ink">Cek Status Tiket</h2>
        <p className="mt-1.5 text-sm text-slate-600">Masukkan nomor tiket dan kode lacak yang Anda terima setelah validasi.</p>
        <form onSubmit={check} className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="field-label">Nomor Tiket<input className="field-input code-ticket" value={ticket} onChange={(e) => setTicket(e.target.value)} placeholder="TKT-2026-0001" /></label>
          <label className="field-label">Kode Lacak<input className="field-input code-ticket" value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-XXXX" /></label>
          {error && <p role="alert" className="sm:col-span-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <div className="sm:col-span-2 pt-1">
            <button className="btn-brand w-full sm:w-auto"><Search size={16} />Lacak Status Tiket</button>
          </div>
        </form>
      </section>
      <section className="surface-card flex flex-col justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#07213E]">Panduan mandiri</p>
          <h2 className="mt-1.5 text-xl font-bold text-ink">Pertanyaan Umum (FAQ)</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Periksa panduan troubleshooting singkat sebelum membuat laporan baru agar kendala lebih cepat tertangani.</p>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link to="/faq" className="btn-secondary"><HelpCircle size={16} />Buka FAQ <ArrowRight size={16} /></Link>
        </div>
      </section>
    </div>
  </div>;
}
