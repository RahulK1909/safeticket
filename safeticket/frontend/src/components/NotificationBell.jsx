import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import axiosClient from '../api/axiosClient';

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unread, setUnread] = useState(0);

  const loadNotifications = async () => {
    try {
      const res = await axiosClient.get('/notifications');
      setNotifications(res.data.notifications || []);
      setUnread(res.data.unreadCount || 0);
    } catch (_) {
      // ignore
    }
  };

  useEffect(() => {
    loadNotifications();
    const timer = setInterval(loadNotifications, 20000);
    return () => clearInterval(timer);
  }, []);

  const markAllRead = async () => {
    await axiosClient.patch('/notifications/read-all');
    loadNotifications();
  };

  return (
    <div style={{ position: 'relative' }}>
      <button
        type="button"
        className="btn btn-outline btn-sm"
        onClick={() => {
          setOpen(!open);
          if (!open) loadNotifications();
        }}
        title="Notifications"
      >
        <Bell size={16} />
        {unread > 0 && <span className="badge badge-danger">{unread}</span>}
      </button>

      {open && (
        <div
          className="card"
          style={{
            position: 'absolute',
            right: 0,
            top: '44px',
            width: '340px',
            maxHeight: '420px',
            overflowY: 'auto',
            zIndex: 200,
            padding: '14px'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <strong>Notifications</strong>
            {unread > 0 && (
              <button type="button" className="btn btn-outline btn-sm" onClick={markAllRead}>
                <CheckCheck size={14} /> Mark all read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <p className="section-subtitle">No notifications yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {notifications.map((n) => (
                <div
                  key={n.notification_id}
                  style={{
                    padding: '10px',
                    borderRadius: '8px',
                    background: n.is_read ? '#f8fafc' : '#eef2ff',
                    border: '1px solid #e2e8f0'
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{n.title}</div>
                  <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: 3 }}>{n.message}</div>
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: 4 }}>
                    {new Date(n.created_at).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
