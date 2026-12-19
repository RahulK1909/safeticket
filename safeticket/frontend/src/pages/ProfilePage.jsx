import React, { useState } from 'react';
import axiosClient from '../api/axiosClient';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function ProfilePage() {
  const { user, refreshProfile } = useAuth();
  const { addToast } = useToast();
  const [form, setForm] = useState({
    full_name: user?.full_name || '',
    phone: user?.phone || '',
    current_password: '',
    new_password: ''
  });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { full_name: form.full_name, phone: form.phone };
      if (form.new_password) {
        payload.current_password = form.current_password;
        payload.new_password = form.new_password;
      }
      const res = await axiosClient.put('/auth/profile', payload);
      addToast(res.data.message, 'success');
      await refreshProfile();
      setForm((f) => ({ ...f, current_password: '', new_password: '' }));
    } catch (err) {
      addToast(err.response?.data?.message || 'Update failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container section" style={{ maxWidth: 580 }}>
      <div className="card">
        <h1 style={{ fontSize: '1.5rem', marginBottom: 6 }}>Account Profile</h1>
        <p className="section-subtitle" style={{ marginBottom: 20 }}>
          Role: <strong>{user?.role?.toUpperCase()}</strong> · Email: <strong>{user?.email}</strong>
        </p>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Full Name</label>
            <input
              className="form-control"
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Phone Number</label>
            <input
              className="form-control"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
          <hr style={{ border: 0, borderTop: '1px solid #e2e8f0', margin: '20px 0' }} />
          <h3 style={{ fontSize: '1rem', marginBottom: 12 }}>Change Password (Optional)</h3>
          <div className="form-group">
            <label className="form-label">Current Password</label>
            <input
              type="password"
              className="form-control"
              value={form.current_password}
              onChange={(e) => setForm({ ...form, current_password: e.target.value })}
            />
          </div>
          <div className="form-group">
            <label className="form-label">New Password (8–20 characters)</label>
            <input
              type="password"
              className="form-control"
              value={form.new_password}
              onChange={(e) => setForm({ ...form, new_password: e.target.value })}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </div>
    </div>
  );
}
