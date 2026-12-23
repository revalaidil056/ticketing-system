import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api, { getErrorMessage } from '../api';
import { Check } from './Icons';

export default function NotificationBell() {
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const { data } = await api.get('/notifications');
      setNotifications(data.data.notifications);
      setUnreadCount(data.data.unreadCount);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh, location.pathname, location.search]);

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const interval = setInterval(refreshWhenVisible, 45000);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [refresh]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const markAllRead = async () => {
    setBusy(true);
    try {
      await api.patch('/notifications/read-all');
      setNotifications((current) => current.map((item) => ({ ...item, is_read: true })));
      setUnreadCount(0);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const openNotification = async (notification) => {
    if (busy) return;
    setBusy(true);
    try {
      if (!notification.is_read) await api.patch(`/notifications/${notification.id}/read`);
      setNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, is_read: true } : item));
      if (!notification.is_read) setUnreadCount((count) => Math.max(0, count - 1));
      setError('');
      setOpen(false);
      if (notification.type === 'reporter_reply' && notification.ticket_id) navigate(`/tickets/${notification.ticket_id}`);
      else if (notification.target_url) navigate(notification.target_url);
      else if (notification.ticket_id) navigate(`/tickets/${notification.ticket_id}`);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return <div className="relative">
    <button type="button" aria-label={`Notifikasi, ${unreadCount} belum dibaca`} aria-expanded={open} onClick={() => setOpen((value) => !value)} className="relative grid h-11 w-11 place-items-center rounded-lg border border-slate-200/80 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-[#07213E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA83B] focus-visible:ring-offset-2 sm:h-9 sm:w-9">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
        <path d="M10 21h4" />
      </svg>
      {unreadCount > 0 && <span className="num-tabular absolute -right-1.5 -top-1.5 min-w-5 rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-5 text-white">{unreadCount > 99 ? '99+' : unreadCount}</span>}
    </button>
    {open && <section aria-label="Daftar notifikasi" className="absolute right-0 top-11 z-30 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-xl">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <div><h2 className="text-sm font-bold text-ink">Notifikasi</h2><p className="num-tabular text-xs text-slate-500">{unreadCount} belum dibaca</p></div>
        <button type="button" disabled={busy || unreadCount === 0} onClick={markAllRead} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-semibold text-[#07213E] hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DCA83B] disabled:cursor-not-allowed disabled:opacity-50"><Check size={14} />Tandai semua dibaca</button>
      </div>
      {error && <p role="alert" className="border-b border-red-100 bg-red-50 px-4 py-2 text-xs text-red-700">{error}</p>}
      <ul className="sidebar-scroll max-h-[min(26rem,70vh)] overflow-y-auto">
        {notifications.map((notification) => <li key={notification.id}>
          <button type="button" disabled={busy} onClick={() => openNotification(notification)} className={`w-full border-b border-slate-100 px-4 py-3 text-left transition hover:bg-slate-50 disabled:opacity-60 ${notification.is_read ? '' : 'bg-brand-tint/60'}`}>
            <span className="flex items-start gap-3"><span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${notification.is_read ? 'bg-slate-300' : 'bg-brand-gold'}`} /><span className="min-w-0"><span className="block text-sm font-semibold text-ink">{notification.title}</span><span className="mt-1 block text-xs leading-5 text-slate-600">{notification.message}</span><time className="num-tabular mt-1 block text-[11px] text-slate-500">{new Date(notification.created_at).toLocaleString('id-ID')}</time></span></span>
          </button>
        </li>)}
        {!notifications.length && <li className="px-4 py-8 text-center text-sm text-slate-500">Belum ada notifikasi.</li>}
      </ul>
    </section>}
  </div>;
}
