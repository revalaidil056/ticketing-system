import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { getErrorMessage, publicApi } from '../api';
import { Plus, Search } from '../components/Icons';

export default function Faq() {
  const [allFaqs, setAllFaqs] = useState([]);
  const [faqs, setFaqs] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [openId, setOpenId] = useState(null);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    publicApi.get('/faqs')
      .then(({ data }) => {
        setAllFaqs(data.data);
        setFaqs(data.data);
        setCategories([...new Set(data.data.map((faq) => faq.category))]);
        setReady(true);
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!ready) return undefined;
    if (!search.trim() && !category) {
      setFaqs(allFaqs);
      setError('');
      setLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const searchText = search.trim().toLowerCase();
        const { data } = await publicApi.get('/faqs', { signal: controller.signal });
        const filtered = data.data.filter((faq) =>
          (!category || faq.category === category) &&
          (!searchText || `${faq.question} ${faq.answer} ${faq.category}`.toLowerCase().includes(searchText))
        );
        setFaqs(filtered);
        setError('');
      } catch (err) {
        if (!controller.signal.aborted && !axios.isCancel(err)) setError(getErrorMessage(err));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, category, ready, allFaqs]);

  return <div className="mx-auto max-w-4xl">
    <p className="text-sm font-semibold text-brand">Pusat Bantuan</p>
    <h1 className="page-title">Panduan & FAQ</h1>
    <p className="mt-2 text-sm text-slate-600">Temukan langkah awal untuk kendala dan permintaan layanan IT.</p>

    <section className="surface-card mt-6">
      <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
        <label className="sr-only" htmlFor="faq-search">Cari panduan</label>
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input id="faq-search" className="field-input !mt-0 pl-9" type="search" placeholder="Cari pertanyaan atau solusi..." value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        <label className="sr-only" htmlFor="faq-category">Filter kategori</label>
        <select id="faq-category" className="field-input !mt-0 sm:max-w-60" value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="">Semua kategori</option>
          {categories.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </div>
      {error && <div role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      <div className="mt-5 divide-y divide-slate-100">
        {faqs.map((faq) => <article key={faq.id} className="py-1">
          <h2>
            <button type="button" aria-expanded={openId === faq.id} onClick={() => setOpenId(openId === faq.id ? null : faq.id)} className="flex w-full items-start justify-between gap-4 rounded-xl px-1 py-4 text-left transition hover:bg-slate-50/70">
              <span><span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-brand">{faq.category}</span><span className="font-semibold text-ink">{faq.question}</span></span>
              <span aria-hidden="true" className="mt-1 text-lg text-slate-500">{openId === faq.id ? '−' : '+'}</span>
            </button>
          </h2>
          {openId === faq.id && <p className="whitespace-pre-line pb-5 pl-1 pr-8 text-sm leading-6 text-slate-600">{faq.answer}</p>}
        </article>)}
        {!loading && faqs.length === 0 && !error && <p className="py-10 text-center text-sm text-slate-500">Tidak ada panduan yang cocok dengan pencarian ini.</p>}
        {loading && <p className="py-6 text-center text-sm text-slate-500">Memuat panduan...</p>}
      </div>
    </section>

    <section className="mt-6 flex flex-col gap-4 rounded-2xl border border-brand/15 bg-brand-tint p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div><h2 className="font-bold text-ink">Belum menemukan solusi?</h2><p className="mt-1 text-sm text-slate-600">Buat laporan baru agar tim IT dapat membantu Anda.</p></div>
      <Link to="/lapor" className="primary-button shrink-0"><Plus size={16} />Buat Laporan Baru</Link>
    </section>
  </div>;
}
