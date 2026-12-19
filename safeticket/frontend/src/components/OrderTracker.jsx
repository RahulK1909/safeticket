import React from 'react';

const STEPS = [
  'Ticket Listed',
  'Ticket Reserved',
  'Payment Pending',
  'Payment Held',
  'Transfer Pending',
  'Transfer Confirmed',
  'Completed'
];

export default function OrderTracker({ status }) {
  if (status === 'Refunded') {
    return (
      <div className="alert alert-danger" style={{ marginBottom: 8 }}>
        <strong>Order Status: Refunded</strong> — Ticket transfer did not complete. Escrow payout to seller was blocked and a full refund was recorded for the buyer.
      </div>
    );
  }

  const currentIdx = STEPS.indexOf(status);

  return (
    <div className="tracker" aria-label="Order progress tracker">
      {STEPS.map((step, idx) => {
        const state = idx < currentIdx ? 'done' : idx === currentIdx ? 'current' : '';
        return (
          <div key={step} className={`tracker-step ${state}`}>
            <div className="tracker-dot">{idx < currentIdx ? '✓' : idx + 1}</div>
            <div className="tracker-label">{step}</div>
          </div>
        );
      })}
    </div>
  );
}
