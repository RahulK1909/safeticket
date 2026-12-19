import React, { useEffect, useState } from 'react';
import { Upload, Percent, ShieldAlert } from 'lucide-react';
import axiosClient from '../api/axiosClient';
import { useToast } from '../context/ToastContext';
import LoadingSpinner from '../components/LoadingSpinner';
import StatusBadge from '../components/StatusBadge';
import OrderTracker from '../components/OrderTracker';

export default function SellerDashboard() {
  const [providers, setProviders] = useState([]);
  const [listings, setListings] = useState([]);
  const [salesOrders, setSalesOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    event_name: '',
    event_category: 'Movies',
    event_organizer: '',
    provider_id: '',
    event_location: '',
    event_date: '',
    seat_details: '',
    original_price: '',
    ticket_code: ''
  });
  const [proofFile, setProofFile] = useState(null);
  const { addToast } = useToast();

  const calculatedResalePrice =
    form.original_price && Number(form.original_price) > 0
      ? (Number(form.original_price) * 0.8).toFixed(2)
      : '';

  const loadData = async () => {
    try {
      const [provRes, listRes, ordRes] = await Promise.all([
        axiosClient.get('/tickets/providers'),
        axiosClient.get('/tickets/my-listings'),
        axiosClient.get('/orders/my-orders')
      ]);
      setProviders(provRes.data.providers || []);
      setListings(listRes.data.tickets || []);
      setSalesOrders(ordRes.data.orders || []);
    } catch (_) {
      addToast('Failed to load seller dashboard', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSubmitTicket = async (e) => {
    e.preventDefault();
    if (!proofFile) {
      return addToast('Please attach a valid PDF, PNG, or JPG ticket proof.', 'error');
    }
    if (!form.provider_id) {
      return addToast('Please select a ticket provider.', 'error');
    }

    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, v));
    fd.append('ticket_proof', proofFile);

    setSubmitting(true);
    try {
      const res = await axiosClient.post('/tickets/submit', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      addToast(res.data.message, 'success');
      setForm({
        event_name: '',
        event_category: 'Movies',
        event_organizer: '',
        provider_id: '',
        event_location: '',
        event_date: '',
        seat_details: '',
        original_price: '',
        ticket_code: ''
      });
      setProofFile(null);
      loadData();
    } catch (err) {
      addToast(err.response?.data?.message || 'Ticket submission failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="container section">
      <div className="section-header">
        <div>
          <h1 className="section-title">Seller Dashboard</h1>
          <p className="section-subtitle">
            Submit unused movie or concert tickets for verification. All tickets are automatically priced at 80% of original price.
          </p>
        </div>
      </div>

      <div className="grid-2" style={{ alignItems: 'start', marginBottom: 32 }}>
        <div className="card">
          <h2 style={{ fontSize: '1.2rem', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Upload size={18} /> Submit Unused Ticket for Verification
          </h2>

          <div className="alert alert-info" style={{ fontSize: '0.83rem' }}>
            <ShieldAlert size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Sellers cannot directly publish tickets. Every submission enters <strong>Pending Verification</strong> and undergoes 6-point admin checks. Original QR codes are encrypted and never shown publicly.
          </div>

          <form onSubmit={handleSubmitTicket}>
            <div className="form-group">
              <label className="form-label">Event Name *</label>
              <input
                className="form-control"
                required
                placeholder="e.g. Coldplay Live in Mumbai"
                value={form.event_name}
                onChange={(e) => setForm({ ...form, event_name: e.target.value })}
              />
            </div>

            <div className="grid-2" style={{ gap: 12 }}>
              <div className="form-group">
                <label className="form-label">Event Category * (Movies / Concerts Only)</label>
                <select
                  className="form-control"
                  value={form.event_category}
                  onChange={(e) => setForm({ ...form, event_category: e.target.value })}
                >
                  <option value="Movies">Movies</option>
                  <option value="Concerts">Concerts</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Event Organizer *</label>
                <input
                  className="form-control"
                  required
                  placeholder="e.g. PVR INOX, LiveNation"
                  value={form.event_organizer}
                  onChange={(e) => setForm({ ...form, event_organizer: e.target.value })}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Ticket Provider *</label>
              <select
                className="form-control"
                required
                value={form.provider_id}
                onChange={(e) => setForm({ ...form, provider_id: e.target.value })}
              >
                <option value="">-- Select Ticket Provider --</option>
                {providers.map((p) => (
                  <option key={p.provider_id} value={p.provider_id}>
                    {p.provider_name} {p.permits_resale && p.permits_transfer ? '(Eligible)' : '(Not Eligible for Resale)'}
                  </option>
                ))}
              </select>
              <div className="form-hint">Only providers permitting official resale &amp; ownership transfer will be accepted.</div>
            </div>

            <div className="grid-2" style={{ gap: 12 }}>
              <div className="form-group">
                <label className="form-label">Event Location / Venue *</label>
                <input
                  className="form-control"
                  required
                  placeholder="City & Venue"
                  value={form.event_location}
                  onChange={(e) => setForm({ ...form, event_location: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Event Date &amp; Time *</label>
                <input
                  type="datetime-local"
                  className="form-control"
                  required
                  value={form.event_date}
                  onChange={(e) => setForm({ ...form, event_date: e.target.value })}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Seat / Zone Details</label>
              <input
                className="form-control"
                placeholder="e.g. Gold Zone, Row F, Seat 12"
                value={form.seat_details}
                onChange={(e) => setForm({ ...form, seat_details: e.target.value })}
              />
            </div>

            <div className="grid-2" style={{ gap: 12 }}>
              <div className="form-group">
                <label className="form-label">Original Ticket Price (₹) *</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  className="form-control"
                  required
                  placeholder="e.g. 1000"
                  value={form.original_price}
                  onChange={(e) => setForm({ ...form, original_price: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">
                  <Percent size={13} /> Automatic 80% Resale Price (Fixed)
                </label>
                <input
                  className="form-control"
                  readOnly
                  value={calculatedResalePrice ? `₹${calculatedResalePrice} (20% OFF)` : 'Auto-calculated'}
                />
                <div className="form-hint">Enforced strictly on backend; custom prices are blocked.</div>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">QR Code / Barcode Identifier *</label>
              <input
                className="form-control"
                required
                placeholder="Enter booking/QR code (stored encrypted & hashed for duplicate check)"
                value={form.ticket_code}
                onChange={(e) => setForm({ ...form, ticket_code: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Ticket Proof Document (PDF, PNG, JPG — Max 5MB) *</label>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                className="form-control"
                required
                onChange={(e) => setProofFile(e.target.files[0] || null)}
              />
              <div className="form-hint">Stored in private server storage; only authorized Admins can inspect it.</div>
            </div>

            <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
              {submitting ? 'Submitting for Verification...' : 'Submit Ticket for Admin Verification'}
            </button>
          </form>
        </div>

        <div className="card">
          <h2 style={{ fontSize: '1.2rem', marginBottom: 14 }}>My Submitted Tickets ({listings.length})</h2>
          {listings.length === 0 ? (
            <p className="section-subtitle">You have not submitted any tickets yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {listings.map((t) => (
                <div key={t.ticket_id} style={{ padding: 14, border: '1px solid #e2e8f0', borderRadius: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong>{t.event_name}</strong>
                    <StatusBadge status={t.ticket_status} />
                  </div>
                  <div className="section-subtitle" style={{ fontSize: '0.82rem', marginTop: 4 }}>
                    {t.ticket_uid} · {t.event_category} · {t.provider_name} · Masked Code: <code>{t.ticket_code_masked}</code>
                  </div>
                  <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem' }}>
                    <span>Original: ₹{Number(t.original_price).toLocaleString('en-IN')}</span>
                    <strong style={{ color: '#059669' }}>Resale (80%): ₹{Number(t.resale_price).toLocaleString('en-IN')}</strong>
                  </div>
                  {t.rejection_reason && (
                    <div className="alert alert-danger" style={{ marginTop: 8, marginBottom: 0, padding: 8, fontSize: '0.82rem' }}>
                      <strong>Rejection Reason:</strong> {t.rejection_reason}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <h2 style={{ fontSize: '1.2rem', marginBottom: 14 }}>Sales &amp; Payout Order Tracking</h2>
        {salesOrders.length === 0 ? (
          <p className="section-subtitle">No active sales orders yet.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {salesOrders.map((o) => (
              <div key={o.order_id} style={{ padding: 14, border: '1px solid #e2e8f0', borderRadius: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <strong>{o.event_name}</strong> ({o.order_number}) — Buyer: {o.buyer_name}
                  </div>
                  <div>
                    Payout (80%): <strong>₹{Number(o.resale_price).toLocaleString('en-IN')}</strong> · Escrow: <StatusBadge status={o.payment_status} />
                  </div>
                </div>
                <OrderTracker status={o.order_status} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
