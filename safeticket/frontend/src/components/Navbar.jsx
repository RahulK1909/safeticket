import React from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { ShieldCheck, LogOut, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import NotificationBell from './NotificationBell';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const dashboardPath = user
    ? user.role === 'admin'
      ? '/admin'
      : user.role === 'seller'
      ? '/seller'
      : '/buyer'
    : '/login';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand">
          <span className="brand-badge">
            <ShieldCheck size={20} />
          </span>
          <span>SafeTicket</span>
        </Link>

        <nav className="nav-links">
          <NavLink to="/" className="nav-link">Home</NavLink>
          <NavLink to="/marketplace" className="nav-link">Marketplace</NavLink>
          {user && (
            <NavLink to={dashboardPath} className="nav-link">
              {user.role === 'admin' ? 'Admin Console' : user.role === 'seller' ? 'Seller Dashboard' : 'Buyer Dashboard'}
            </NavLink>
          )}
          {user && <NavLink to="/profile" className="nav-link">Profile</NavLink>}
        </nav>

        <div className="nav-actions">
          {user ? (
            <>
              <NotificationBell />
              <Link to={dashboardPath} className="badge badge-primary">
                <User size={13} /> {user.full_name} ({user.role})
              </Link>
              <button type="button" className="btn btn-outline btn-sm" onClick={handleLogout}>
                <LogOut size={15} /> Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-outline btn-sm">Log In</Link>
              <Link to="/register" className="btn btn-primary btn-sm">Get Started</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
