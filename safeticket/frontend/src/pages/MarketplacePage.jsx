import React, { useEffect, useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import axiosClient from '../api/axiosClient';
import TicketCard from '../components/TicketCard';
import LoadingSpinner from '../components/LoadingSpinner';

export default function MarketplacePage() {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    search: '',
    category: '',
    location: '',
    date: '',
    maxPrice: '',
    sort: 'date_asc'
  });

  const fetchTickets = async (activeFilters = filters) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      Object.entries(activeFilters).forEach(([k, v]) => {
        if (v !== '' && v !== null) params.append(k, v);
      });
      const res = await axiosClient.get(`/tickets/marketplace?${params.toString()}`);
      setTickets(res.data.tickets || []);
    } catch (_) {
      setTickets([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTickets();
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    fetchTickets(filters);
  };

  const resetFilters = () => {
    const clean = { search: '', category: '', location: '', date: '', maxPrice: '', sort: 'date_asc' };
    setFilters(clean);
    fetchTickets(clean);
  };

  return (
    <div className="container section">
      <div className="section-header">
        <div>
          <h1 className="section-title">Verified Ticket Marketplace</h1>
          <p className="section-subtitle">
            Only approved Movies &amp; Concerts tickets. Original QR codes are strictly hidden until verified purchase transfer.
          </p>
        </div>
        <span className="badge badge-success">{tickets.length} Approved Tickets Available</span>
      </div>

      <form className="card" style={{ marginBottom: 26 }} onSubmit={handleSubmit}>
        <div className="grid-3" style={{ gap: 14 }}>
          <div>
            <label className="form-label">Search Event / Organizer</label>
            <input
              className="form-control"
              placeholder="e.g. Arijit Singh, Interstellar..."
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            />
          </div>
          <div>
            <label className="form-label">Category</label>
            <select
              className="form-control"
              value={filters.category}
              onChange={(e) => setFilters({ ...filters, category: e.target.value })}
            >
              <option value="">All Categories (Movies &amp; Concerts)</option>
              <option value="Movies">Movies</option>
              <option value="Concerts">Concerts</option>
            </select>
          </div>
          <div>
            <label className="form-label">Location</label>
            <input
              className="form-control"
              placeholder="e.g. Bengaluru, Mumbai, Hubballi"
              value={filters.location}
              onChange={(e) => setFilters({ ...filters, location: e.target.value })}
            />
          </div>
          <div>
            <label className="form-label">Event Date</label>
            <input
              type="date"
              className="form-control"
              value={filters.date}
              onChange={(e) => setFilters({ ...filters, date: e.target.value })}
            />
          </div>
          <div>
            <label className="form-label">Max Resale Price (₹)</label>
            <input
              type="number"
              min="1"
              className="form-control"
              placeholder="e.g. 3000"
              value={filters.maxPrice}
              onChange={(e) => setFilters({ ...filters, maxPrice: e.target.value })}
            />
          </div>
          <div>
            <label className="form-label">Sort By</label>
            <select
              className="form-control"
              value={filters.sort}
              onChange={(e) => setFilters({ ...filters, sort: e.target.value })}
            >
              <option value="date_asc">Upcoming Event Date</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="newest">Recently Listed</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
          <button type="submit" className="btn btn-primary">
            <Search size={15} /> Apply Filters
          </button>
          <button type="button" className="btn btn-outline" onClick={resetFilters}>
            <SlidersHorizontal size={15} /> Reset
          </button>
        </div>
      </form>

      {loading ? (
        <LoadingSpinner label="Fetching verified tickets..." />
      ) : tickets.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 40 }}>
          <h3>No matching tickets found</h3>
          <p className="section-subtitle">Try clearing filters or check back once new tickets pass admin verification.</p>
        </div>
      ) : (
        <div className="grid-3">
          {tickets.map((t) => (
            <TicketCard key={t.ticket_id} ticket={t} />
          ))}
        </div>
      )}
    </div>
  );
}
