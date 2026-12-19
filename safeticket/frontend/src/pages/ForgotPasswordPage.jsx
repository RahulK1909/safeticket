import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axiosClient from '../api/axiosClient';
import { useToast } from '../context/ToastContext';

export default function ForgotPasswordPage() {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [demoToken, setDemoToken] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const { addToast } = useToast();
  const navigate = useNavigate();

  const requestReset = async (e) => {
    e.preventDefault();
    try {
      const res = await axiosClient.post('/auth/forgot-password', { email });
      addToast(res.data.message, 'success');
      if (res.data.demo_reset_token) {
        setDemoToken(res.data.demo_reset_token);
        setResetToken(res.data.demo_reset_token);
      }
      setStep(2);
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to request reset', 'error');
    }
  };

  const confirmReset = async (e) => {
    e.preventDefault();
    try {
      const res = await axiosClient.post('/auth/reset-password', {
        email,
        reset_token: resetToken,
        new_password: newPassword
      });
      addToast(res.data.message, 'success');
      navigate('/login');
    } catch (err) {
      addToast(err.response?.data?.message || 'Password reset failed', 'error');
    }
  };

  return (
    <div className="container section" style={{ maxWidth: 460 }}>
      <div className="card">
        <h1 style={{ fontSize: '1.45rem', marginBottom: 8 }}>Reset Password</h1>
        {step === 1 ? (
          <form onSubmit={requestReset}>
            <div className="form-group">
              <label className="form-label">Registered Email Address</label>
              <input
                type="email"
                className="form-control"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
              Generate Reset Token
            </button>
          </form>
        ) : (
          <form onSubmit={confirmReset}>
            {demoToken && (
              <div className="alert alert-info">
                <strong>Development Demo Token:</strong> <code>{demoToken}</code>
              </div>
            )}
            <div className="form-group">
              <label className="form-label">Reset Token</label>
              <input
                className="form-control"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">New Password (8–20 characters)</label>
              <input
                type="password"
                className="form-control"
                required
                minLength={8}
                maxLength={20}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-success" style={{ width: '100%' }}>
              Update Password
            </button>
          </form>
        )}
        <p style={{ marginTop: 14, fontSize: '0.86rem' }}>
          <Link to="/login" style={{ color: '#4f46e5', fontWeight: 600 }}>← Back to Login</Link>
        </p>
      </div>
    </div>
  );
}
