import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import Shell from './components/Shell';
import PublicLayout from './components/PublicLayout';
import { Login, Register } from './pages/AuthPages';
import AdminValidations from './pages/AdminValidations';
import AdminTechnicians from './pages/AdminTechnicians';
import AdminAssignments from './pages/AdminAssignments';
import AdminFaqs from './pages/AdminFaqs';
import AdminAnnouncements from './pages/AdminAnnouncements';
import AdminAuditLogs from './pages/AdminAuditLogs';
import ChangePassword from './pages/ChangePassword';
import Categories from './pages/Categories';
import Conversations from './pages/Conversations';
import Dashboard from './pages/Dashboard';
import Faq from './pages/Faq';
import Landing from './pages/Landing';
import NewTicket from './pages/NewTicket';
import PublicNewTicket from './pages/PublicNewTicket';
import Profile from './pages/Profile';
import Reports from './pages/Reports';
import TicketDetail from './pages/TicketDetail';
import Tickets from './pages/Tickets';
import TrackTicket from './pages/TrackTicket';
import Users from './pages/Users';

export default function App() {
  return <Routes>
    <Route path="/login" element={<Login />} />
    <Route path="/register" element={<Register />} />
    <Route element={<PublicLayout />}>
      <Route path="/" element={<Landing />} />
      <Route path="/lapor" element={<PublicNewTicket />} />
      <Route path="/cek-status" element={<TrackTicket />} />
      <Route path="/faq" element={<Faq />} />
    </Route>
    <Route element={<ProtectedRoute />}>
      <Route element={<Shell />}>
        <Route path="/internal" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route element={<ProtectedRoute disallowedRoles={['admin']} redirectTo="/tickets" />}>
          <Route path="/percakapan" element={<Conversations />} />
        </Route>
        <Route path="/tickets" element={<Tickets />} />
        <Route element={<ProtectedRoute disallowedRoles={['admin']} />}>
          <Route path="/tickets/new" element={<NewTicket />} />
        </Route>
        <Route path="/tickets/:id" element={<TicketDetail />} />
        <Route path="/password" element={<ChangePassword />} />
        <Route path="/change-password" element={<ChangePassword />} />
        <Route path="/profile" element={<Profile />} />
        <Route element={<ProtectedRoute adminOnly />}>
          <Route path="/users" element={<Users />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/admin/validations" element={<AdminValidations />} />
          <Route path="/admin/technicians" element={<AdminTechnicians />} />
          <Route path="/admin/assignments" element={<AdminAssignments />} />
          <Route path="/admin/faqs" element={<AdminFaqs />} />
          <Route path="/admin/announcements" element={<AdminAnnouncements />} />
          <Route path="/admin/audit-logs" element={<AdminAuditLogs />} />
        </Route>
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}
