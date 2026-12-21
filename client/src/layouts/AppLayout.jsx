import { useState } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderGit2,
  GitPullRequest,
  PlusCircle,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import BrandMark from '../components/BrandMark.jsx';
import { RoleBadge } from '../components/Badges.jsx';
import { getInitials } from '../utils/formatters.js';

function getPageLabel(pathname) {
  if (pathname === '/dashboard') return 'Dashboard';
  if (pathname === '/projects') return 'Projects';
  if (pathname.startsWith('/projects/')) return 'Project Details';
  if (pathname === '/changes/new') return 'Submit Change Request';
  if (pathname.startsWith('/changes/')) return 'Change Review';
  if (pathname === '/changes') return 'Change Requests';
  return 'Workspace';
}

export default function AppLayout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const closeDrawer = () => setDrawerOpen(false);

  return (
    <div className="app-shell">
      {drawerOpen && <div className="mobile-backdrop" onClick={closeDrawer} />}

      <aside className={`sidebar ${drawerOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <Link to="/dashboard" style={{ textDecoration: 'none' }} onClick={closeDrawer}>
            <BrandMark light />
          </Link>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={closeDrawer}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          <div className="nav-section-label">Workspace</div>
          <NavLink to="/dashboard" className="nav-item" onClick={closeDrawer}>
            <LayoutDashboard size={16} />
            Dashboard
          </NavLink>
          <NavLink to="/projects" className="nav-item" onClick={closeDrawer}>
            <FolderGit2 size={16} />
            Projects
          </NavLink>
          <NavLink to="/changes" end className="nav-item" onClick={closeDrawer}>
            <GitPullRequest size={16} />
            {user?.role === 'reviewer' ? 'Review Queue' : 'Change Requests'}
          </NavLink>

          {user?.role === 'developer' && (
            <>
              <div className="nav-section-label" style={{ marginTop: 12 }}>
                Actions
              </div>
              <NavLink to="/changes/new" className="nav-item" onClick={closeDrawer}>
                <PlusCircle size={16} />
                New Change Request
              </NavLink>
            </>
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="user-card">
            <div className="user-avatar">{getInitials(user?.name)}</div>
            <div className="user-meta">
              <div className="user-name">{user?.name}</div>
              <div className="user-role">{user?.role} account</div>
            </div>
          </div>
          <button type="button" className="sidebar-logout" onClick={handleLogout}>
            <LogOut size={14} />
            Sign Out
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={18} />
            </button>
            <div className="topbar-crumb">
              <span>ReviewFlow</span>
              <span>/</span>
              <strong>{getPageLabel(location.pathname)}</strong>
            </div>
          </div>

          <div className="topbar-right">
            <RoleBadge role={user?.role} />
            {user?.role === 'developer' && location.pathname !== '/changes/new' && (
              <Link to="/changes/new" className="btn btn-primary btn-sm">
                <PlusCircle size={14} />
                New Change
              </Link>
            )}
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
