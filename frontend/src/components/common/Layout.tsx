import React, { ReactNode, useState,useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { User, LogOut, Wifi, WifiOff,Bell } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { storage } from '../../utils/storage';

interface LayoutProps {
  children: ReactNode;
}

const Layout: React.FC<LayoutProps> = ({ children }) => {
  const { user, logout } = useAuth();
  const { connected,socket } = useSocket();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);
  const token = storage.getToken();
  useEffect(() => {
    let mounted = true;
    const fetchNotifications = async () => {
    try {
        const res = await fetch('http://localhost:5000/api/notifications', {
          headers: { Authorization: `Bearer ${token}` }
        });
        const data = await res.json();
        if (!mounted) return;
        const unread = Array.isArray(data) ? data.filter((n: any) => !n.read).length : 0;
        setUnreadCount(unread);
      } catch (err) {
        console.error('Failed to load notifications', err);
      }
    };
    if (user) fetchNotifications();
    // realtime update for incoming notifications
    const handler = (notif: any) => {
      if (!mounted) return;
      setUnreadCount(prev => prev + 1);
    };
    socket?.on?.('notification', handler);
    return () => {
      mounted = false;
      socket?.off?.('notification', handler);
    };
  }, [user, socket]);
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <h1 className="text-xl font-semibold text-gray-900">Task Manager</h1>
            </div>
            
            <div className="flex items-center space-x-4">
              {/* Connection Status */}
              <div className="flex items-center space-x-2">
                {connected ? (
                  <Wifi className="h-4 w-4 text-green-500" />
                ) : (
                  <WifiOff className="h-4 w-4 text-red-500" />
                )}
                <span className={`text-sm ${connected ? 'text-green-600' : 'text-red-600'}`}>
                  {connected ? 'Connected' : 'Disconnected'}
                </span>
              </div>
              
              {/* User Info */}
              <div className="flex items-center space-x-3">
              {/* Notifications button */}
             <div className="relative">
                <button
                  onClick={() => navigate('/notifications')}
                  className="p-2 rounded-md hover:bg-gray-100"
                   title="Notifications"
                >
                   <Bell className="h-5 w-5 text-gray-600" />
                 </button>
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 inline-flex items-center justify-center px-1.5 py-0.5 text-xs font-medium leading-none text-white bg-red-600 rounded-full">
                    {/* small red dot with count */}
                     {unreadCount > 9 ? '9+' : unreadCount}
                   </span>
                 )}
               </div>
                <User className="h-5 w-5 text-gray-600" />
                <span className="text-sm text-gray-700">{user?.name}</span>
                <button
                  onClick={logout}
                  className="flex items-center space-x-2 text-sm text-gray-600 hover:text-gray-900"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </header>
      
      <main className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        {children}
      </main>
    </div>
  );
};

export default Layout;