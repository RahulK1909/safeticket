import React, { useEffect, useState } from 'react';
import { ShieldCheck, FileSearch, CheckCircle, XCircle, RefreshCw } from 'lucide-react';
import axiosClient from '../api/axiosClient';
import { useToast } from '../context/ToastContext';
import LoadingSpinner from '../components/LoadingSpinner';
import StatusBadge from '../components/StatusBadge';

export default function AdminDashboard() {
  const [tab, setTab] = useState('verification');
  const [stats, setStats] = useState(null);
  const [queue, setQueue] = useState([]);
  const [users, setUsers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [providers, setProviders] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);

  // Verification modal state
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [checkResult, setCheckResult] = useState(null);
  const [checks, setChecks] = useState({
    authenticity_checked: false,
    unused_checked: false,
    duplicate_checked: false,
    event_info_checked: false,
    resale_eligible_checked: false,
    transfer_eligible_checked: false,
    rejection_reason: '',
    admin_notes: ''
  });

  // New provider form
  const [newProv, setNewProv] = useState({
    provider_name: '',
    website_url: '',
    permits_resale: true,
    permits_transfer: true,
    supports_invalidation: true,
    api_integration_available: false,
    transfer_mechanism: 'Official Provider Account Transfer'
  });

  const { addToast } = useToast();

  const loadAll = async () => {
    try {
      const [sRes, qRes, uRes, oRes, pRes, cRes] = await Promise.all([
        axiosClient.get('/admin/stats'),
        axiosClient.get('/verification/queue'),
        axiosClient.get('/admin/users'),
        axiosClient.get('/admin/orders'),
        axiosClient.get('/admin/providers'),
        axiosClient.get('/complaints/all')
      ]);
      setStats(sRes.data.stats);
      setQueue(qRes.data.queue || []);
      setUsers(uRes.data.users || []);
      setOrders(oRes.data.orders || []);
      setProviders(pRes.data.providers || []);
      setComplaints(cRes.data.complaints || []);
    } catch (_) {
      addToast('Failed to load admin console data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openVerificationModal = (ticket) => {
    setSelectedTicket(ticket);
    setCheckResult(null);
    setChecks({
      authenticity_checked: Boolean(ticket.authenticity_checked),
      unused_checked: Boolean(ticket.unused_checked),
      duplicate_checked: Boolean(ticket.duplicate_checked),
      event_info_checked: Boolean(ticket.event_info_checked),
      resale_eligible_checked: Boolean(ticket.resale_eligible_checked),
      transfer_eligible_checked: Boolean(ticket.transfer_eligible_checked),
      rejection_reason: ticket.rejection_reason || '',
      admin_notes: ticket.admin_notes || ''
    });
  };

  const inspectPrivateProof = async (ticketId) => {
    try {
      const res = await axiosClient.get(`/verification/${ticketId}/proof`, { responseType: 'blob' });
      const blobUrl = URL.createObjectURL(res.data);
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      addToast('Could not open private proof file', 'error');
    }
  };

  const runProviderCheck = async (ticketId) => {
    try {
      const res = await axiosClient.post(`/verification/${ticketId}/check-provider`);
      setCheckResult(res.data);
      addToast('Provider & duplicate check completed.', 'info');
    } catch (err) {
      addToast(err.response?.data?.message || 'Check failed', 'error');
    }
  };

  const submitDecision = async (decision) => {
    try {
      const res = await axiosClient.post(`/verification/${selectedTicket.ticket_id}/decision`, {
        decision,
        ...checks
      });
      addToast(res.data.message, 'success');
      setSelectedTicket(null);
      loadAll();
    } catch (err) {
      addToast(err.response?.data?.message || 'Verification update failed', 'error');
    }
  };

  const handleConfirmTransfer = async (orderId) => {
    try {
      const res = await axiosClient.post(`/orders/${orderId}/transfer/confirm`);
      addToast(res.data.message, 'success');
      loadAll();
    } catch (err) {
      addToast(err.response?.data?.message || 'Transfer confirmation failed', 'error');
    }
  };

  const handleFailTransfer = async (orderId) => {
    const reason = window.prompt('Enter transfer failure / refund reason:');
    if (!reason) return;
    try {
      const res = await axiosClient.post(`/orders/${orderId}/transfer/fail`, { failure_reason: reason });
      addToast(res.data.message, 'success');
      loadAll();
    } catch (err) {
      addToast(err.response?.data?.message || 'Refund failed', 'error');
    }
  };

  const handleToggleUser = async (userId) => {
    try {
      const res = await axiosClient.patch(`/admin/users/${userId}/toggle-status`);
      addToast(res.data.message, 'success');
      loadAll();
    } catch (err) {
      addToast(err.response?.data?.message || 'Action failed', 'error');
    }
  };

  const handleAddProvider = async (e) => {
    e.preventDefault();
    try {
      const res = await axiosClient.post('/admin/providers', newProv);
      addToast(res.data.message, 'success');
      setNewProv({
        provider_name: '',
        website_url: '',
        permits_resale: true,
        permits_transfer: true,
        supports_invalidation: true,
        api_integration_available: false,
        transfer_mechanism: 'Official Provider Account Transfer'
      });
      loadAll();
    } catch (err) {
      addToast(err.response?.data?.message || 'Could not add provider', 'error');
    }
  };

  const handleResolveComplaint = async (complaintId) => {
    const response = window.prompt('Enter admin resolution note for the user:');
    if (!response) return;
    try {
      await axiosClient.patch(`/complaints/${complaintId}/resolve`, {
        complaint_status: 'Resolved',
        admin_response: response
      });
      addToast('Complaint marked resolved and user notified.', 'success');
      loadAll();
    } catch (err) {
      addToast('Failed to resolve complaint', 'error');
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="container section">
      <div className="section-header">
        <div>
          <h1 className="section-title">Admin Control Center</h1>
          <p className="section-subtitle">Verify submitted tickets, oversee simulated escrow payouts/refunds, manage providers, users, and complaints.</p>
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={loadAll}>
          <RefreshCw size={15} /> Refresh Data
        </button>
      </div>

      {stats && (
        <div className="grid-4" style={{ marginBottom: 26 }}>
          <div className="stat-card"><div className="stat-label">Total Users (B / S)</div><div className="stat-value">{stats.total_users} <span style={{ fontSize: '0.9rem', color: '#64748b' }}>({stats.total_buyers}B / {stats.total_sellers}S)</span></div></div>
          <div className="stat-card"><div className="stat-label">Pending Verification</div><div className="stat-value" style={{ color: '#d97706' }}>{stats.pending_verification}</div></div>
          <div className="stat-card"><div className="stat-label">Approved / Rejected Tickets</div><div className="stat-value">{stats.approved_tickets} / <span style={{ color: '#dc2626' }}>{stats.rejected_tickets}</span></div></div>
          <div className="stat-card"><div className="stat-label">Orders (Completed / Refunds)</div><div className="stat-value">{stats.total_orders} <span style={{ fontSize: '0.9rem', color: '#059669' }}>({stats.completed_transactions} done · {stats.refunded_orders} ref)</span></div></div>
        </div>
      )}

      <div className="tabs">
        <button className={`tab-btn ${tab === 'verification' ? 'active' : ''}`} onClick={() => setTab('verification')}>
          Ticket Verification ({queue.filter((q) => q.verification_status === 'Pending').length} pending)
        </button>
        <button className={`tab-btn ${tab === 'orders' ? 'active' : ''}`} onClick={() => setTab('orders')}>
          Orders, Escrow &amp; Transfers ({orders.length})
        </button>
        <button className={`tab-btn ${tab === 'users' ? 'active' : ''}`} onClick={() => setTab('users')}>
          Users ({users.length})
        </button>
        <button className={`tab-btn ${tab === 'providers' ? 'active' : ''}`} onClick={() => setTab('providers')}>
          Supported Providers ({providers.length})
        </button>
        <button className={`tab-btn ${tab === 'complaints' ? 'active' : ''}`} onClick={() => setTab('complaints')}>
          Complaints ({complaints.filter((c) => c.complaint_status === 'Open').length} open)
        </button>
      </div>

      {/* TAB 1: VERIFICATION QUEUE */}
      {tab === 'verification' && (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Ticket</th>
                <th>Seller</th>
                <th>Provider</th>
                <th>Pricing (80%)</th>
                <th>Status</th>
                <th>Method</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {queue.map((t) => (
                <tr key={t.ticket_id}>
                  <td>
                    <strong>{t.event_name}</strong>
                    <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{t.ticket_uid} · {t.event_category} · Code: {t.ticket_code_masked}</div>
                  </td>
                  <td>{t.seller_name}<div style={{ fontSize: '0.78rem', color: '#64748b' }}>{t.seller_email}</div></td>
                  <td>{t.provider_name}</td>
                  <td>₹{Number(t.resale_price).toLocaleString('en-IN')} <span className="price-original">₹{Number(t.original_price).toLocaleString('en-IN')}</span></td>
                  <td><StatusBadge status={t.ticket_status} /></td>
                  <td><span className="badge badge-neutral">{t.verification_method}</span></td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => inspectPrivateProof(t.ticket_id)}>
                        <FileSearch size={14} /> Proof
                      </button>
                      {t.verification_status === 'Pending' && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => openVerificationModal(t)}>
                          <ShieldCheck size={14} /> Verify
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 2: ORDERS & ESCROW */}
      {tab === 'orders' && (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Order / Event</th>
                <th>Buyer / Seller</th>
                <th>Escrow</th>
                <th>Order Status</th>
                <th>Transfer</th>
                <th>Admin Action</th>
              </tr>
            </thead>
            <tbody>
              {orders.length === 0 ? (
                <tr><td colSpan={6}>No orders recorded yet.</td></tr>
              ) : (
                orders.map((o) => (
                  <tr key={o.order_id}>
                    <td>
                      <strong>{o.order_number}</strong>
                      <div style={{ fontSize: '0.8rem', color: '#64748b' }}>{o.event_name} · ₹{Number(o.resale_price).toLocaleString('en-IN')}</div>
                    </td>
                    <td>
                      <div>B: {o.buyer_name}</div>
                      <div style={{ fontSize: '0.78rem', color: '#64748b' }}>S: {o.seller_name}</div>
                    </td>
                    <td><StatusBadge status={o.payment_status} /></td>
                    <td><StatusBadge status={o.order_status} /></td>
                    <td>
                      {o.transfer_status ? <StatusBadge status={o.transfer_status} /> : '—'}
                      {o.provider_transfer_reference && <div style={{ fontSize: '0.75rem' }}>{o.provider_transfer_reference}</div>}
                    </td>
                    <td>
                      {['Payment Held', 'Transfer Pending'].includes(o.order_status) ? (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button type="button" className="btn btn-success btn-sm" onClick={() => handleConfirmTransfer(o.order_id)}>
                            <CheckCircle size={14} /> Confirm &amp; Release
                          </button>
                          <button type="button" className="btn btn-danger btn-sm" onClick={() => handleFailTransfer(o.order_id)}>
                            <XCircle size={14} /> Fail &amp; Refund
                          </button>
                        </div>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>Finalized</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: USERS */}
      {tab === 'users' && (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.user_id}>
                  <td><strong>{u.full_name}</strong></td>
                  <td>{u.email}</td>
                  <td><span className="badge badge-primary">{u.role}</span></td>
                  <td><StatusBadge status={u.is_active ? 'Approved' : 'Rejected'} /></td>
                  <td>
                    {u.role !== 'admin' && (
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => handleToggleUser(u.user_id)}>
                        {u.is_active ? 'Suspend' : 'Activate'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 4: SUPPORTED PROVIDERS */}
      {tab === 'providers' && (
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <div className="card table-wrap">
            <h3 style={{ marginBottom: 12 }}>Configured Providers</h3>
            <table>
              <thead>
                <tr>
                  <th>Provider</th>
                  <th>Resale/Transfer</th>
                  <th>API</th>
                  <th>Invalidation</th>
                </tr>
              </thead>
              <tbody>
                {providers.map((p) => (
                  <tr key={p.provider_id}>
                    <td><strong>{p.provider_name}</strong></td>
                    <td>{p.permits_resale && p.permits_transfer ? <span className="badge badge-success">Eligible</span> : <span className="badge badge-danger">Blocked</span>}</td>
                    <td>{p.api_integration_available ? 'Provider API' : 'Manual Only'}</td>
                    <td>{p.supports_invalidation ? 'Confirmed' : 'Not Confirmed'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="card">
            <h3 style={{ marginBottom: 12 }}>Add Ticket Provider</h3>
            <form onSubmit={handleAddProvider}>
              <div className="form-group">
                <label className="form-label">Provider Name *</label>
                <input className="form-control" required value={newProv.provider_name} onChange={(e) => setNewProv({ ...newProv, provider_name: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Transfer Mechanism</label>
                <input className="form-control" value={newProv.transfer_mechanism} onChange={(e) => setNewProv({ ...newProv, transfer_mechanism: e.target.value })} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14, fontSize: '0.88rem' }}>
                <label><input type="checkbox" checked={newProv.permits_resale} onChange={(e) => setNewProv({ ...newProv, permits_resale: e.target.checked })} /> Permits Resale</label>
                <label><input type="checkbox" checked={newProv.permits_transfer} onChange={(e) => setNewProv({ ...newProv, permits_transfer: e.target.checked })} /> Permits Official Transfer</label>
                <label><input type="checkbox" checked={newProv.supports_invalidation} onChange={(e) => setNewProv({ ...newProv, supports_invalidation: e.target.checked })} /> Supports Seller Copy Invalidation</label>
                <label><input type="checkbox" checked={newProv.api_integration_available} onChange={(e) => setNewProv({ ...newProv, api_integration_available: e.target.checked })} /> Authorized Provider API Available</label>
              </div>
              <button type="submit" className="btn btn-primary btn-sm">Add Provider</button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 5: COMPLAINTS */}
      {tab === 'complaints' && (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>User</th>
                <th>Subject &amp; Details</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {complaints.map((c) => (
                <tr key={c.complaint_id}>
                  <td><strong>{c.user_name}</strong><div style={{ fontSize: '0.78rem', color: '#64748b' }}>{c.user_role}</div></td>
                  <td>
                    <strong>{c.subject}</strong>
                    <div style={{ fontSize: '0.82rem', color: '#475569' }}>{c.description}</div>
                    {c.admin_response && <div style={{ fontSize: '0.8rem', color: '#059669', marginTop: 4 }}>Resolution: {c.admin_response}</div>}
                  </td>
                  <td><StatusBadge status={c.complaint_status} /></td>
                  <td>
                    {c.complaint_status !== 'Resolved' && (
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => handleResolveComplaint(c.complaint_id)}>
                        Resolve
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* VERIFICATION MODAL */}
      {selectedTicket && (
        <div className="modal-backdrop" onClick={() => setSelectedTicket(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2>Verify Ticket: {selectedTicket.ticket_uid}</h2>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setSelectedTicket(null)}>Close</button>
            </div>

            <p><strong>{selectedTicket.event_name}</strong> ({selectedTicket.event_category}) — {selectedTicket.provider_name}</p>
            <p className="section-subtitle" style={{ marginBottom: 12 }}>
              Original: ₹{selectedTicket.original_price} → Auto 80% Resale: ₹{selectedTicket.resale_price}
            </p>

            {!selectedTicket.api_integration_available && (
              <div className="alert alert-warning" style={{ fontSize: '0.84rem' }}>
                <strong>Manual Verification Mode:</strong> Authorized provider API is unavailable for {selectedTicket.provider_name}. Do NOT assume QR decoding proves authenticity or unused status. Inspect the private proof thoroughly — approval will be truthfully labeled as <strong>Manually Verified by Admin</strong>.
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => inspectPrivateProof(selectedTicket.ticket_id)}>
                <FileSearch size={14} /> Open Private Proof Document
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => runProviderCheck(selectedTicket.ticket_id)}>
                Run Duplicate &amp; Provider Check
              </button>
            </div>

            {checkResult && (
              <div className={`alert ${checkResult.duplicateCheck.hasHashDuplicate || checkResult.providerCheck.isAuthentic === false || checkResult.providerCheck.isUnused === false ? 'alert-danger' : 'alert-info'}`}>
                <div><strong>Provider Check:</strong> {checkResult.providerCheck.message}</div>
                <div><strong>Duplicate Hash Match:</strong> {checkResult.duplicateCheck.hasHashDuplicate ? 'YES — DUPLICATE DETECTED!' : 'No duplicates found'}</div>
                <div><strong>Same Seat Match:</strong> {checkResult.duplicateCheck.hasSeatDuplicate ? 'YES — CHECK CAREFULLY' : 'None'}</div>
              </div>
            )}

            <h3 style={{ fontSize: '0.96rem', marginBottom: 8 }}>Mandatory 6-Point Verification Checklist</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14, fontSize: '0.88rem' }}>
              {[
                ['authenticity_checked', '1. Ticket authenticity verified'],
                ['unused_checked', '2. Already-used ticket check passed'],
                ['duplicate_checked', '3. Duplicate ticket detection passed'],
                ['event_info_checked', '4. Event name, date, venue & organizer validated'],
                ['resale_eligible_checked', '5. Provider resale eligibility confirmed'],
                ['transfer_eligible_checked', '6. Provider ownership transfer eligibility confirmed']
              ].map(([key, label]) => (
                <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={checks[key]}
                    onChange={(e) => setChecks({ ...checks, [key]: e.target.checked })}
                  />
                  {label}
                </label>
              ))}
            </div>

            <div className="form-group">
              <label className="form-label">Admin Notes</label>
              <input
                className="form-control"
                value={checks.admin_notes}
                onChange={(e) => setChecks({ ...checks, admin_notes: e.target.value })}
                placeholder="Optional internal audit note"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Rejection Reason (Required if rejecting)</label>
              <input
                className="form-control"
                value={checks.rejection_reason}
                onChange={(e) => setChecks({ ...checks, rejection_reason: e.target.value })}
                placeholder="e.g. Already used ticket / blurry proof / mismatching event date"
              />
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="btn btn-success" onClick={() => submitDecision('Approved')}>
                <CheckCircle size={16} /> Approve &amp; Publish to Marketplace
              </button>
              <button type="button" className="btn btn-danger" onClick={() => submitDecision('Rejected')}>
                <XCircle size={16} /> Reject Ticket
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
