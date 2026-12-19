import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ShieldCheck, Lock, Calendar, MapPin, Building2, CreditCard } from 'lucide-react';
import axiosClient from '../api/axiosClient';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import LoadingSpinner from '../components/LoadingSpinner';
import StatusBadge from '../components/StatusBadge';

export default function TicketDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addToast } = useToast();

  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reservedOrder, setReservedOrder] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('Simulated UPI');
  const [processing, setProcessing] = useState(false);

  const loadTicket = async () => {
    try {
      const res = await axiosClient.get(`/tickets/marketplace/${id}`);
      setTicket(res.data.ticket);
    } catch (err) {
      addToast(err.response?.data?.message || 'Ticket not found', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTicket();
  }, [id]);

  const handleReserve = async () => {
    if (!user) {
      addToast('Please log in as a Buyer to reserve and purchase tickets.', 'info');
      return navigate('/login');
    }
    if (user.role !== 'buyer') {
      return addToast('Only Buyer accounts can purchase tickets.', 'error');
    }

    setProcessing(true);
    try {
      const res = await axiosClient.post('/orders/reserve', { ticket_id: ticket.ticket_id });
      setReservedOrder(res.data.order);
      addToast(res.data.message, 'success');
      loadTicket();
    } catch (err) {
      addToast(err.response?.data?.message || 'Could not reserve ticket', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handlePayEscrow = async () => {
    if (!reservedOrder) return;
    setProcessing(true);
    try {
      const res = await axiosClient.post(`/orders/${reservedOrder.order_id}/pay`, {
        payment_method: paymentMethod
      });
      addToast(res.data.message, 'success');
      navigate('/buyer');
    } catch (err) {
      addToast(err.response?.data?.message || 'Escrow checkout failed', 'error');
    } finally {
      setProcessing(false);
    }
  };

  if (loading) return <LoadingSpinner />;
  if (!ticket) {
    return (
      <div className="container section">
        <div className="card">
          <h2>Ticket unavailable</h2>
          <Link to="/marketplace" className="btn btn-primary" style={{ marginTop: 12 }}>
            Back to Marketplace
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container section">
      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <span className="badge badge-primary">{ticket.event_category}</span>
            <StatusBadge status={ticket.ticket_status} />
          </div>
          <h1 style={{ fontSize: '1.7rem', marginBottom: 14 }}>{ticket.event_name}</h1>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
            <div className="ticket-meta"><Calendar size={16} /> {new Date(ticket.event_date).toLocaleString()}</div>
            <div className="ticket-meta"><MapPin size={16} /> {ticket.event_location}</div>
            <div className="ticket-meta"><Building2 size={16} /> Organizer: {ticket.event_organizer}</div>
            {ticket.seat_details && (
              <div className="ticket-meta"><strong>Seat / Section:</strong> {ticket.seat_details}</div>
            )}
            <div className="ticket-meta"><strong>Official Provider:</strong> {ticket.provider_name}</div>
            <div className="ticket-meta"><strong>Transfer Mechanism:</strong> {ticket.transfer_mechanism}</div>
          </div>

          <div className="alert alert-success">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
              <ShieldCheck size={18} />
              {ticket.verification_method === 'provider_api'
                ? 'Verified via Authorized Provider API'
                : 'Manually Verified by SafeTicket Admin'}
            </div>
            <p style={{ marginTop: 6, fontSize: '0.84rem' }}>
              {ticket.supports_invalidation
                ? 'This provider supports seller ticket invalidation upon official ownership transfer.'
                : 'Ownership transfer is logged via this provider. Note: Provider does not confirm automatic invalidation of prior copies.'}
            </p>
          </div>

          <div className="alert alert-info" style={{ marginBottom: 0 }}>
            <Lock size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            <strong>QR Code Protected:</strong> Original QR/barcode data is never displayed publicly. Your transferred ticket pass unlocks exclusively in your Buyer Dashboard after transfer confirmation.
          </div>
        </div>

        <div className="card">
          <h2 style={{ fontSize: '1.25rem', marginBottom: 14 }}>Automatic 80% Fair-Price Checkout</h2>

          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <span className="section-subtitle">Original Face Value</span>
            <span className="price-original">₹{Number(ticket.original_price).toLocaleString('en-IN')}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <span className="section-subtitle">Mandatory Platform Discount</span>
            <span className="badge badge-success">-20% OFF</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '14px 0', borderTop: '1px solid #e2e8f0', borderBottom: '1px solid #e2e8f0', marginBottom: 18 }}>
            <strong>Total Escrow Amount (80%)</strong>
            <strong className="price-resale">₹{Number(ticket.resale_price).toLocaleString('en-IN')}</strong>
          </div>

          {!reservedOrder ? (
            <>
              <button
                type="button"
                className="btn btn-primary"
                style={{ width: '100%' }}
                disabled={ticket.ticket_status !== 'Listed' || processing}
                onClick={handleReserve}
              >
                {ticket.ticket_status === 'Listed'
                  ? processing
                    ? 'Reserving Ticket...'
                    : 'Buy Now — Reserve Ticket (10 min lock)'
                  : `Unavailable (${ticket.ticket_status})`}
              </button>
              <p className="form-hint" style={{ marginTop: 10 }}>
                Database transaction row-locking prevents multiple buyers from purchasing the same ticket simultaneously.
              </p>
            </>
          ) : (
            <div>
              <div className="alert alert-warning">
                <strong>Ticket Reserved!</strong> Order <code>{reservedOrder.order_number}</code> is locked exclusively for you until{' '}
                {new Date(reservedOrder.reservation_expires_at).toLocaleTimeString()}.
              </div>

              <div className="form-group">
                <label className="form-label">Select Simulated Payment Method</label>
                <select
                  className="form-control"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                >
                  <option value="Simulated UPI">Simulated UPI (Demo Escrow)</option>
                  <option value="Simulated Debit/Credit Card">Simulated Debit/Credit Card</option>
                  <option value="Simulated NetBanking">Simulated NetBanking</option>
                </select>
                <div className="form-hint">
                  Academic Demonstration Notice: This records a simulated escrow hold in MySQL (not live funds). The payment service is modularized for Razorpay/Stripe integration.
                </div>
              </div>

              <button
                type="button"
                className="btn btn-success"
                style={{ width: '100%' }}
                disabled={processing}
                onClick={handlePayEscrow}
              >
                <CreditCard size={16} />
                {processing ? 'Recording Escrow Hold...' : `Confirm Simulated Escrow Payment (₹${Number(reservedOrder.resale_price).toLocaleString('en-IN')})`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
