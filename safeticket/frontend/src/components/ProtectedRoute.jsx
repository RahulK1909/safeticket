import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import LoadingSpinner from './LoadingSpinner';

export default function ProtectedRoute({ children, allowedRoles }) {
  const { user, loading } = useAuth();

  if (loading) return <LoadingSpinner label="Verifying secure session..." />;
  if (!user) return <Navigate to="/login" replace />;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="container section">
        <div className="card">
          <h2 style={{ marginBottom: 8 }}>403 — Unauthorized Access</h2>
          <p className="section-subtitle">
            Your account role (<strong>{user.role}</strong>) is not permitted to access this dashboard.
          </p>
        </div>
      </div>
    );
  }
  return children;
}
