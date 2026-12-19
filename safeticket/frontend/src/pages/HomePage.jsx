import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Lock, Percent, CheckCircle2, ArrowRight } from 'lucide-react';
import axiosClient from '../api/axiosClient';
import TicketCard from '../components/TicketCard';

export default function HomePage() {
  const [featured, setFeatured] = useState([]);

  useEffect(() => {
    axiosClient
      .get('/tickets/marketplace?sort=newest')
      .then((res) => setFeatured((res.data.tickets || []).slice(0, 3)))
      .catch(() => {});
  }, []);

  return (
    <div>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <div className="hero-pill">
              <ShieldCheck size={15} /> Verified Movies &amp; Concerts · Fixed 20% Off
            </div>
            <h1>Buy &amp; Sell Unused Tickets Without Fear of Fraud.</h1>
            <p>
              SafeTicket verifies every movie and concert ticket before listing, enforces a strict
              80% resale price cap to stop scalping, hides original QR codes until official ownership
              transfer, and protects every checkout with escrow tracking.
            </p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <Link to="/marketplace" className="btn btn-primary">
                Explore Marketplace <ArrowRight size={16} />
              </Link>
              <Link to="/register" className="btn btn-outline">
                Sell an Unused Ticket
              </Link>
            </div>
          </div>

          <div className="hero-card">
            <h3 style={{ marginBottom: 14, fontSize: '1.1rem' }}>How SafeTicket Protects You</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: '0.92rem' }}>
              <div style={{ display: 'flex', gap: 10 }}>
                <Percent size={20} color="#34d399" />
                <div>
                  <strong>Mandatory 80% Resale Pricing</strong>
                  <div style={{ color: '#cbd5e1', fontSize: '0.84rem' }}>
                    ₹1,000 ticket automatically lists at ₹800. Zero scalping or price tampering.
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <CheckCircle2 size={20} color="#60a5fa" />
                <div>
                  <strong>6-Point Pre-Listing Verification</strong>
                  <div style={{ color: '#cbd5e1', fontSize: '0.84rem' }}>
                    Duplicate hash check, provider eligibility, authenticity, and admin proof inspection.
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <Lock size={20} color="#fbbf24" />
                <div>
                  <strong>Escrow Hold &amp; Official Transfer</strong>
                  <div style={{ color: '#cbd5e1', fontSize: '0.84rem' }}>
                    Funds are held until transfer confirmation — or refunded immediately if transfer fails.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 className="section-title">Latest Verified Tickets</h2>
              <p className="section-subtitle">
                Every ticket below has passed verification and is automatically priced at 80% of face value.
              </p>
            </div>
            <Link to="/marketplace" className="btn btn-outline btn-sm">
              View All Listings
            </Link>
          </div>

          {featured.length === 0 ? (
            <div className="card">No approved tickets listed yet. Log in as a seller to submit one!</div>
          ) : (
            <div className="grid-3">
              {featured.map((t) => (
                <TicketCard key={t.ticket_id} ticket={t} />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
