import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Search } from '../components/Icons';

const container = 'mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8';

export default function Landing() {
  const navigate = useNavigate();
  const [ticket, setTicket] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const check = (event) => {
    event.preventDefault();
    if (!ticket.trim() || !code.trim()) return setError('Nomor tiket dan kode lacak wajib diisi.');
    navigate('/cek-status', { state: { ticket: ticket.trim(), code: code.trim() } });
  };
  return (
    <div>
      <section className="bg-[#07213E] hero-grid-surface text-white py-10 sm:py-12 lg:py-14 flex-1 flex items-center">
        <div className={`${container}`}>
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-7">
              <h1 className="motion-enter-up text-3xl font-bold leading-[1.12] tracking-[-0.025em] text-white sm:text-4xl lg:text-[42px]">Layanan Bantuan Teknologi Informasi</h1>
              <p className="motion-enter-up motion-delay-1 mt-4 max-w-xl text-base leading-relaxed text-slate-200">Laporkan kendala perangkat, jaringan, atau ajukan layanan TI. Setiap laporan melalui validasi Admin sebelum nomor tiket dan kode lacak diterbitkan.</p>
              <div className="motion-enter-up motion-delay-2 mt-7 flex flex-wrap items-center gap-5">
                <Link to="/lapor" className="rounded-lg bg-[#DCA83B] text-[#07213E] font-semibold px-5 py-3 inline-flex items-center gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_2px_10px_rgba(0,0,0,0.22)] hover:brightness-[1.03] motion-safe:hover:-translate-y-[1px] motion-safe:active:translate-y-0 transition-[transform,background-color,box-shadow] duration-150 ease-out">
                  <Plus size={16} aria-hidden="true" />Buat Laporan
                </Link>
              </div>
            </div>
            <div className="lg:col-span-5">
              <section className="motion-enter-up motion-delay-1 rounded-xl bg-white p-6 text-slate-900 border border-slate-200/70 shadow-[0_2px_10px_rgba(7,33,62,0.12),0_18px_40px_rgba(0,0,0,0.24)]">
                <h2 className="text-lg font-bold tracking-[-0.015em] text-[#07213E]">Cek Status Tiket</h2>
                <p className="mt-1 text-sm text-slate-600">Masukkan nomor tiket dan kode lacak yang Anda terima setelah validasi Admin.</p>
                <form onSubmit={check} className="mt-5 space-y-4">
                  <label className="block text-sm font-medium text-slate-700">
                    Nomor Tiket
                    <input className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono uppercase tracking-wider text-slate-900 placeholder:font-mono placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA83B] focus-visible:border-[#07213E] transition-[border-color,box-shadow] duration-150 ease-out" value={ticket} onChange={(e) => setTicket(e.target.value)} placeholder="TKT-2026-0001" />
                  </label>
                  <label className="block text-sm font-medium text-slate-700">
                    Kode Lacak
                    <input className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono uppercase tracking-wider text-slate-900 placeholder:font-mono placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA83B] focus-visible:border-[#07213E] transition-[border-color,box-shadow] duration-150 ease-out" value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-XXXX" />
                  </label>
                  {error && <p role="alert" className="motion-enter-fade rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
                  <button className="w-full rounded-lg bg-[#07213E] px-4 py-3 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_2px_6px_rgba(7,33,62,0.18)] hover:bg-[#0B2D52] motion-safe:hover:-translate-y-[1px] motion-safe:active:translate-y-0 transition-[transform,background-color,box-shadow] duration-150 ease-out disabled:pointer-events-none inline-flex items-center justify-center gap-2" type="submit">
                    <Search size={16} aria-hidden="true" />Lacak Status Tiket
                  </button>
                </form>
              </section>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}