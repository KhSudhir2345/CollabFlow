import React, { useEffect, useState } from 'react';
import Layout from '../components/common/Layout';
import { useSocket } from '../context/SocketContext';
import { apiService } from '../services/api';
import { useAuth } from '../context/AuthContext';

const Notifications: React.FC = () => {
  const { socket } = useSocket();
  const { user } = useAuth();
  const [notes, setNotes] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await apiService.getNotifications();
      setNotes(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
    } finally { setLoading(false); }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!socket) return;
    const onNotification = (n: any) => {
      setNotes(prev => [n, ...prev]);
    };
    socket.on('notification', onNotification);
    return () => { socket.off('notification', onNotification); };
  }, [socket]);

  const markRead = async (id: string) => {
    try {
      const updated = await apiService.markNotificationRead(id);
      setNotes(prev => prev.map(n => n._id === id ? updated : n));
    } catch (err) { console.error(err); }
  };

  const remove = async (id: string) => {
    try {
      await apiService.deleteNotification(id);
      setNotes(prev => prev.filter(n => n._id !== id));
    } catch (err) { console.error(err); }
  };

  return (
    <Layout>
      <div className="p-6">
        <h2 className="text-xl font-semibold mb-4">Notifications</h2>
        {loading ? <div>Loading...</div> : (
          <ul className="space-y-3">
            {notes.map(n => (
              <li key={n._id} className={`p-3 border rounded ${n.read ? 'bg-white' : 'bg-blue-50'}`}>
                <div className="flex justify-between items-start">
                  <div>
                    <div className="text-sm font-medium">{n.type.replace(/_/g,' ')}</div>
                    <div className="text-xs text-gray-600">{n.payload?.title || n.payload?.text}</div>
                    <div className="text-xs text-gray-400">{new Date(n.createdAt).toLocaleString()}</div>
                  </div>
                  <div className="ml-3 space-x-2">
                    {!n.read && <button onClick={() => markRead(n._id)} className="text-xs text-blue-600">Mark read</button>}
                    <button onClick={() => remove(n._id)} className="text-xs text-red-600">Delete</button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Layout>
  );
};

export default Notifications;