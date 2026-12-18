import { useEffect, useState } from 'react';
import { publicApi } from '../api';

const styles = {
  info: 'border-brand/20 bg-brand-tint text-brand',
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
  critical: 'border-red-200 bg-red-50 text-red-900'
};

export default function PublicAnnouncements() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    let active = true;
    publicApi.get('/announcements')
      .then(({ data }) => { if (active) setItems(data.data); })
      .catch((error) => console.error('Gagal mengambil pengumuman publik:', error.message));
    return () => { active = false; };
  }, []);
  if (!items.length) return null;
  return <section aria-label="Pengumuman" className="mb-6 space-y-3">
    {items.map((item) => <article key={item.id} className={`rounded-xl border p-4 ${styles[item.severity] || styles.info}`}>
      <h2 className="font-bold">{item.title}</h2><p className="mt-1 whitespace-pre-line text-sm">{item.message}</p>
    </article>)}
  </section>;
}
