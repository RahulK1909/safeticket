import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function RegisterPage() {
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    role: 'buyer',
    password: '',
    confirm_password: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const { register } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.password.length < 8 || form.password.length > 20) {
      return addToast('Password must be between 8 and 20 characters.', 'error');
    }
    if (form.password !== form.confirm_password) {
      return addToast('Passwords do not match.', 'error');
    }
    setSubmitting(true);
    try {
      const user = await register(form);
      addToast('Account created successfully!', 'success');
      navigate(user.role === 'seller' ? '/seller' : '/buyer');
    } catch (err) {
      addToast(err.response?.data?.message || 'Registration failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container section" style={{ maxWidth: 500 }}>
      <div className="card">
        <h1 style={{ fontSize: '1.5rem', marginBottom: 6 }}>Create SafeTicket Account</h1>
        <p className="section-subtitle" style={{ marginBottom: 20 }}>
          Register as a Ticket Buyer or Ticket Seller.
        </p>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Full Name *</label>
            <input
              className="form-control"
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Email Address *</label>
            <input
              type="email"
              className="form-control"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div className="grid-2" style={{ gap: 12 }}>
            <div className="form-group">
              <label className="form-label">Phone Number</label>
              <input
                className="form-control"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Account Role *</label>
              <select
                className="form-control"
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                <option value="buyer">Buyer (Purchase Verified Tickets)</option>
                <option value="seller">Seller (Resell Unused Tickets)</option>
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Password (8–20 characters) *</label>
            <input
              type="password"
              className="form-control"
              required
              minLength={8}
              maxLength={20}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Confirm Password *</label>
            <input
              type="password"
              className="form-control"
              required
              value={form.confirm_password}
              onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
            />
          </div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Creating Account...' : 'Register'}
          </button>
        </form>

        <p style={{ marginTop: 16, fontSize: '0.86rem', textAlign: 'center' }}>
          Already have an account? <Link to="/login" style={{ color: '#4f46e5', fontWeight: 600 }}>Log in</Link>
        </p>
      </div>
    </div>
  );
}
