import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { login } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      return addToast('Please fill in both email and password.', 'error');
    }
    setSubmitting(true);
    try {
      const user = await login(email, password);
      addToast(`Welcome back, ${user.full_name}!`, 'success');
      if (user.role === 'admin') navigate('/admin');
      else if (user.role === 'seller') navigate('/seller');
      else navigate('/buyer');
    } catch (err) {
      addToast(err.response?.data?.message || 'Login failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container section" style={{ maxWidth: 460 }}>
      <div className="card">
        <h1 style={{ fontSize: '1.5rem', marginBottom: 6 }}>Sign In to SafeTicket</h1>
        <p className="section-subtitle" style={{ marginBottom: 20 }}>
          Access your Buyer, Seller, or Admin dashboard securely.
        </p>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Email Address</label>
            <input
              type="email"
              className="form-control"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Password</label>
            <input
              type="password"
              className="form-control"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="8-20 characters"
            />
          </div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Signing in...' : 'Log In'}
          </button>
        </form>

        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16, fontSize: '0.86rem' }}>
          <Link to="/forgot-password" style={{ color: '#4f46e5', fontWeight: 600 }}>Forgot password?</Link>
          <Link to="/register" style={{ color: '#4f46e5', fontWeight: 600 }}>Create account</Link>
        </div>

        <div className="alert alert-info" style={{ marginTop: 20, marginBottom: 0, fontSize: '0.8rem' }}>
          <strong>Demo Accounts (Password: Password@123):</strong>
          <div>Admin: admin@safeticket.in</div>
          <div>Seller: seller@safeticket.in</div>
          <div>Buyer: buyer@safeticket.in</div>
        </div>
      </div>
    </div>
  );
}
