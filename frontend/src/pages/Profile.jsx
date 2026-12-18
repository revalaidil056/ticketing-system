import ChangePassword from './ChangePassword';
import { useAuth } from '../context/AuthContext';

const roleLabels = { user: 'Pengguna', agent: 'Teknisi', admin: 'Administrator' };

export default function Profile() {
  const { user } = useAuth();
  return <div className="mx-auto max-w-3xl">
    <p className="text-sm text-slate-500">Akun Anda</p>
    <h1 className="page-title mb-6">Profil Saya</h1>
    <section className="surface-card">
      <div className="mb-5 flex items-center gap-4 border-b border-slate-100 pb-5">
        <div className="grid h-14 w-14 place-items-center rounded-2xl bg-blue-100 text-xl font-bold text-brand">{user.name?.slice(0, 1).toUpperCase()}</div>
        <div><h2 className="text-lg font-bold text-ink">{user.name}</h2><p className="text-sm text-slate-500">{roleLabels[user.role] || user.role}</p></div>
      </div>
      <dl className="grid gap-5 sm:grid-cols-2">
        <ProfileField label="Nama lengkap" value={user.name} />
        <ProfileField label="Email" value={user.email} />
        <ProfileField label="Departemen" value={user.department || 'Belum diisi'} />
        <ProfileField label="Role" value={roleLabels[user.role] || user.role} />
      </dl>
    </section>
    <section className="mt-6">
      <p className="mb-4 text-sm text-slate-500">Jaga keamanan akun dengan memperbarui password secara berkala.</p>
      <ChangePassword embedded />
    </section>
  </div>;
}

function ProfileField({ label, value }) {
  return <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</dt><dd className="mt-1 text-sm font-medium text-ink">{value}</dd></div>;
}
