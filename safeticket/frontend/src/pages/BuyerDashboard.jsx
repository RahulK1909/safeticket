import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ticket, CreditCard, AlertCircle, ShieldCheck } from 'lucide-react';
import axiosClient from '../api/axiosClient';
import { useToast } from '../context/ToastContext';
import LoadingSpinner from '../components/LoadingSpinner';
import StatusBadge from '../components/StatusBadge';
import OrderTracker from '../components/OrderTracker';

export default function BuyerDashboard() {
  const [orders, setOrders] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [passModal, setPassModal] = useState(null);
  const [complaintForm, setComplaintForm] = useState({ order_id: '', subject: '', description: '' });
  const { addToast } = useToast();

  const loadData = async () => {
    try {
      const [ordRes, cmpRes] = await Promise.all([
        axiosClient.get('/orders/my-orders'),
        axiosClient.get('/complaints/my')
      ]);
      setOrders(ordRes.data.orders || []);
      setComplaints(cmpRes.data.complaints || []);
    } catch (_) {
      addToast('Failed to load buyer dashboard', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handlePayNow = async (orderId) => {
    try {
      const res = await axiosClient.post(`/orders/${orderId}/pay`, { payment_method: 'Simulated UPI' });
      addToast(res.data.message, 'success');
      loadData();
    } catch (err) {
      addToast(err.response?.data?.message || 'Payment failed', 'error');
    }
  };

  const viewTransferredPass = async (orderId) => {
    try {
      const res = await axiosClient.get(`/orders/${orderId}/ticket-access`);
      setPassModal(res.data.ticketPass);
    } catch (err) {
      addToast(err.response?.data?.message || 'Ticket access locked', 'error');
    }
  };

  const submitComplaint = async (e) => {
    e.preventDefault();
    try {
      await axiosClient.post('/complaints', complaintForm);
      addToast('Complaint submitted to SafeTicket Admin.', 'success');
      setComplaintForm({ order_id: '', subject: '', description: '' });
      loadData();
    } catch (err) {
      addToast(err.response?.data?.message || 'Could not submit complaint', 'error');
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="container section">
      <div className="section-header">
        <div>
          <h1 className="section-title">Buyer Dashboard</h1>
          <p className="section-subtitle">Track escrow orders, access confirmed ticket transfers, and manage support requests.</p>
        </div>
        <Link to="/marketplace" className="btn btn-primary">Browse Marketplace</Link>
      </div>

      <h2 style={{ fontSize: '1.2rem', marginBottom: 14 }}>My Orders &amp; Live Tracking</h2>
      {orders.length === 0 ? (
        <div className="card" style={{ marginBottom: 28 }}>
          No purchases yet. Visit the <Link to="/marketplace" style={{ color: '#4f46e5', fontWeight: 700 }}>Marketplace</Link> to buy verified tickets at 20% off!
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18, marginBottom: 32 }}>
          {orders.map((o) => (
            <div key={o.order_id} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <span className="badge badge-neutral" style={{ marginRight: 8 }}>{o.order_number}</span>
                  <StatusBadge status={o.order_status} />
                  <h3 style={{ marginTop: 8 }}>{o.event_name}</h3>
                  <div className="section-subtitle">
                    {new Date(o.event_date).toLocaleString()} · {o.event_location} · Provider: {o.provider_name}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="price-original">₹{Number(o.original_price).toLocaleString('en-IN')}</div>
                  <div className="price-resale">₹{Number(o.resale_price).toLocaleString('en-IN')}</div>
                  <div style={{ marginTop: 4 }}>
                    Escrow: <StatusBadge status={o.payment_status} />
                  </div>
                </div>
              </div>

              <OrderTracker status={o.order_status} />

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ fontSize: '0.82rem', color: '#475569' }}>
                  Ref: <code>{o.transaction_reference}</code> (Simulated Escrow)
                  {o.invalidation_note && <div>Transfer Note: {o.invalidation_note}</div>}
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  {['Ticket Reserved', 'Payment Pending'].includes(o.order_status) && (
                    <button type="button" className="btn btn-success btn-sm" onClick={() => handlePayNow(o.order_id)}>
                      <CreditCard size={15} /> Complete Simulated Payment
                    </button>
                  )}
                  {['Transfer Confirmed', 'Completed'].includes(o.order_status) && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => viewTransferredPass(o.order_id)}>
                      <Ticket size={15} /> Access Transferred Ticket
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid-2">
        <div className="card">
          <h3 style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={18} /> Raise a Dispute / Complaint
          </h3>
          <form onSubmit={submitComplaint}>
            <div className="form-group">
              <label className="form-label">Related Order (Optional)</label>
              <select
                className="form-control"
                value={complaintForm.order_id}
                onChange={(e) => setComplaintForm({ ...complaintForm, order_id: e.target.value })}
              >
                <option value="">General Inquiry</option>
                {orders.map((o) => (
                  <option key={o.order_id} value={o.order_id}>
                    {o.order_number} — {o.event_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Subject *</label>
              <input
                className="form-control"
                required
                value={complaintForm.subject}
                onChange={(e) => setComplaintForm({ ...complaintForm, subject: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Description *</label>
              <textarea
                rows={3}
                className="form-control"
                required
                value={complaintForm.description}
                onChange={(e) => setComplaintForm({ ...complaintForm, description: e.target.value })}
              />
            </div>
            <button type="submit" className="btn btn-primary btn-sm">Submit Complaint</button>
          </form>
        </div>

        <div className="card">
          <h3 style={{ marginBottom: 12 }}>My Complaints &amp; Support Status</h3>
          {complaints.length === 0 ? (
            <p className="section-subtitle">No complaints raised.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {complaints.map((c) => (
                <div key={c.complaint_id} style={{ padding: 12, border: '1px solid #e2e8f0', borderRadius: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <strong>{c.subject}</strong>
                    <StatusBadge status={c.complaint_status} />
                  </div>
                  <p style={{ fontSize: '0.84rem', color: '#475569' }}>{c.description}</p>
                  {c.admin_response && (
                    <div className="alert alert-info" style={{ marginTop: 8, marginBottom: 0, padding: 8 }}>
                      <strong>Admin Response:</strong> {c.admin_response}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {passModal && (
        <div className="modal-backdrop" onClick={() => setPassModal(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <ShieldCheck color="#059669" /> Verified Buyer Ticket Pass
              </h2>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setPassModal(null)}>Close</button>
            </div>
            <div className="alert alert-success">
              <strong>Ownership Verified!</strong> Order {passModal.order_number} · Transfer Ref: {passModal.provider_transfer_reference}
            </div>
            <p><strong>Event:</strong> {passModal.event_name} ({passModal.event_category})</p>
            <p><strong>Venue:</strong> {passModal.event_location}</p>
            <p><strong>Date:</strong> {new Date(passModal.event_date).toLocaleString()}</p>
            {passModal.seat_details && <p><strong>Seat:</strong> {passModal.seat_details}</p>}
            <p><strong>Provider:</strong> {passModal.provider_name}</p>
            <div style={{ marginTop: 14, padding: 14, background: '#0f172a', color: '#34d399', borderRadius: 10, fontFamily: 'monospace', wordBreak: 'break-all' }}>
              {passModal.access_pass_code}
            </div>
            <p className="form-hint" style={{ marginTop: 10 }}>{passModal.invalidation_note}</p>
          </div>
        </div>
      )}
    </div>
  );
}
