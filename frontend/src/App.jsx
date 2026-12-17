import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import Shell from './components/Shell';
import { Login, Register } from './pages/AuthPages';
import ChangePassword from './pages/ChangePassword';
import Categories from './pages/Categories';
import Dashboard from './pages/Dashboard';
import NewTicket from './pages/NewTicket';
import Reports from './pages/Reports';
import TicketDetail from './pages/TicketDetail';
import Tickets from './pages/Tickets';
import Users from './pages/Users';

export default function App() {
  return <Routes>
    <Route path="/login" element={<Login />} />
    <Route path="/register" element={<Register />} />
    <Route element={<ProtectedRoute />}>
      <Route element={<Shell />}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/tickets" element={<Tickets />} />
        <Route element={<ProtectedRoute disallowedRoles={['agent']} />}>
          <Route path="/tickets/new" element={<NewTicket />} />
        </Route>
        <Route path="/tickets/:id" element={<TicketDetail />} />
        <Route path="/password" element={<ChangePassword />} />
        <Route element={<ProtectedRoute adminOnly />}>
          <Route path="/users" element={<Users />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/categories" element={<Categories />} />
        </Route>
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/dashboard" replace />} />
  </Routes>;
}
