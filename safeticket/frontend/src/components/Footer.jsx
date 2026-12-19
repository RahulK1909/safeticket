import React from 'react';
import { ShieldCheck } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#fff', fontWeight: 800, marginBottom: 6 }}>
            <ShieldCheck size={18} /> SafeTicket — Secure Ticket Resale Platform
          </div>
          <p style={{ color: '#94a3b8', maxWidth: 460 }}>
            Verified movie &amp; concert ticket resale at a strict 20% discount with admin verification,
            duplicate-ticket protection, and simulated escrow workflow.
          </p>
        </div>
        <div style={{ color: '#94a3b8', textAlign: 'right' }}>
          <div>Academic CSE Full-Stack Project</div>
          <div>Simulated Escrow Mode — Ready for Payment Provider Integration</div>
        </div>
      </div>
    </footer>
  );
}
