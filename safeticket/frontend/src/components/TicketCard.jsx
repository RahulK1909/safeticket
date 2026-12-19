import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, MapPin, ShieldCheck, Building2, Film, Music } from 'lucide-react';

export default function TicketCard({ ticket }) {
  const isMovie = ticket.event_category === 'Movies';

  return (
    <article className="ticket-card">
      <div className="ticket-card-top">
        <div>
          <span className={`badge ${isMovie ? 'badge-info' : 'badge-primary'}`} style={{ marginBottom: 8 }}>
            {isMovie ? <Film size={13} /> : <Music size={13} />} {ticket.event_category}
          </span>
          <h3 style={{ fontSize: '1.08rem', fontWeight: 800, lineHeight: 1.3 }}>{ticket.event_name}</h3>
        </div>
        <span className="badge badge-success">20% OFF</span>
      </div>

      <div className="ticket-card-body">
        <div className="ticket-meta">
          <Calendar size={15} />
          <span>{new Date(ticket.event_date).toLocaleString()}</span>
        </div>
        <div className="ticket-meta">
          <MapPin size={15} />
          <span>{ticket.event_location}</span>
        </div>
        <div className="ticket-meta">
          <Building2 size={15} />
          <span>{ticket.event_organizer} · {ticket.provider_name}</span>
        </div>
        <div className="ticket-meta">
          <ShieldCheck size={15} color="#059669" />
          <span style={{ color: '#059669', fontWeight: 600 }}>
            {ticket.verification_method === 'provider_api'
              ? 'Provider API Verified'
              : 'Manually Verified by Admin'}
          </span>
        </div>

        <div className="price-row">
          <div>
            <div className="price-original">₹{Number(ticket.original_price).toLocaleString('en-IN')}</div>
            <div className="price-resale">₹{Number(ticket.resale_price).toLocaleString('en-IN')}</div>
          </div>
          <Link to={`/tickets/${ticket.ticket_id}`} className="btn btn-primary btn-sm">
            View &amp; Buy
          </Link>
        </div>
      </div>
    </article>
  );
}
