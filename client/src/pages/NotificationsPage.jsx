import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { notificationApi } from '../api';
import { Bell, Check } from 'lucide-react';
import { Spinner, EmptyState, Pagination } from '../components/ui';
import { timeAgo } from '../utils/helpers';
import toast from 'react-hot-toast';

const NotificationsPage = () => {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [unread, setUnread] = useState(0);

  const fetchList = async () => {
    setLoading(true);
    try {
      const { data } = await notificationApi.list({ page, limit: 20 });
      setNotifications(data.notifications);
      setPages(data.pages);
      setUnread(data.unreadCount);
    } catch {} finally { setLoading(false); }
  };

  useEffect(() => { fetchList(); }, [page]);

  const markAllRead = async () => {
    await notificationApi.markAllRead();
    toast.success('All marked as read');
    fetchList();
  };

  const handleOpenNotification = async (n) => {
    if (!n.isRead) {
      try {
        await notificationApi.markRead(n._id);
        setNotifications(prev => prev.map(item => item._id === n._id ? { ...item, isRead: true } : item));
        setUnread(prev => Math.max(0, prev - 1));
      } catch {}
    }
    if (n.link && n.link !== '/notifications') {
      navigate(n.link);
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="page-header flex items-center justify-between">
        <div>
          <h1 className="page-title">Notifications</h1>
          {unread > 0 && <p className="page-subtitle">{unread} unread</p>}
        </div>
        {unread > 0 && (
          <button onClick={markAllRead} className="btn btn-secondary btn-sm"><Check className="w-4 h-4" /> Mark all read</button>
        )}
      </div>

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        <>
          {notifications.length === 0 ? (
            <EmptyState icon={Bell} title="No notifications" description="You're all caught up!" />
          ) : (
            <div className="space-y-2">
              {notifications.map(n => (
                <button
                  key={n._id}
                  type="button"
                  onClick={() => handleOpenNotification(n)}
                  className={`card py-4 w-full text-left transition-colors hover:bg-gray-50 ${!n.isRead ? 'border-forest-200 bg-forest-50/30' : ''}`}
                >
                  <div className="flex items-start gap-3">
                    {!n.isRead && <div className="w-2 h-2 bg-forest-500 rounded-full mt-1.5 flex-shrink-0" />}
                    <div className={!n.isRead ? 'flex-1' : 'ml-5 flex-1'}>
                      <p className="font-medium text-sm text-gray-900">{n.title}</p>
                      <p className="text-sm text-gray-600 mt-0.5">{n.message}</p>
                      <p className="text-xs text-gray-400 mt-1">{timeAgo(n.createdAt)}</p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
          <Pagination page={page} pages={pages} onPage={setPage} />
        </>
      )}
    </div>
  );
};

export default NotificationsPage;
