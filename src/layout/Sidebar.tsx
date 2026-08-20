import { NavLink } from 'react-router-dom';
import { IconDashboard, IconClipboard, IconInbox, IconUserCheck } from '../components/icons';

export function Sidebar() {
  return (
    <nav className="sidebar">
      <div className="sidebar-label">Navigation</div>
      <NavLink to="/dashboard" className={({ isActive }) => `sidebar-item${isActive ? ' active' : ''}`}>
        <IconDashboard /> <span className="label">Dashboard</span>
      </NavLink>
      <NavLink to="/" end className={({ isActive }) => `sidebar-item${isActive ? ' active' : ''}`}>
        <IconClipboard /> <span className="label">CPGs</span>
      </NavLink>
      <NavLink to="/cpg-requests" className={({ isActive }) => `sidebar-item${isActive ? ' active' : ''}`}>
        <IconInbox /> <span className="label">CPG Requests</span>
      </NavLink>
      <NavLink to="/cpg-approvers" className={({ isActive }) => `sidebar-item${isActive ? ' active' : ''}`}>
        <IconUserCheck /> <span className="label">CPG Approvers</span>
      </NavLink>
    </nav>
  );
}
