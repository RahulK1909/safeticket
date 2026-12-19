import React from 'react';

const MAP = {
  Listed: 'badge-success',
  Approved: 'badge-success',
  Completed: 'badge-success',
  Released: 'badge-success',
  Confirmed: 'badge-success',
  Resolved: 'badge-success',
  'Pending Verification': 'badge-warning',
  Pending: 'badge-warning',
  Submitted: 'badge-info',
  Reserved: 'badge-info',
  'Ticket Reserved': 'badge-info',
  'Payment Pending': 'badge-warning',
  'Payment Held': 'badge-primary',
  Held: 'badge-primary',
  'Transfer Pending': 'badge-primary',
  'Transfer Confirmed': 'badge-success',
  Sold: 'badge-primary',
  Rejected: 'badge-danger',
  Failed: 'badge-danger',
  Refunded: 'badge-danger',
  Open: 'badge-warning',
  'Under Review': 'badge-info',
  Closed: 'badge-neutral'
};

export default function StatusBadge({ status }) {
  const cls = MAP[status] || 'badge-neutral';
  return <span className={`badge ${cls}`}>{status}</span>;
}
