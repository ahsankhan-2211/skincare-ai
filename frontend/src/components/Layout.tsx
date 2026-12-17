import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  BookOpen,
  Calendar,
  Columns,
  FileText,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  Shield,
  ShieldAlert,
  Stethoscope,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  is_read: boolean;
  link_path?: string | null;
  created_at: string;
}

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    if (!user) return;
    apiRequest<NotificationItem[]>('/auth/notifications')
      .then(setNotifications)
      .catch(() => {});
  }, [user, location.pathname]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const markRead = async (n: NotificationItem) => {
    try {
      await apiRequest(`/auth/notifications/${n.id}/read`, { method: 'POST' });
      setNotifications((prev) =>
        prev.map((item) => (item.id === n.id ? { ...item, is_read: true } : item))
      );
      if (n.link_path) {
        setNotifOpen(false);
        navigate(n.link_path);
      }
    } catch {
      // ignore
    }
  };

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: Home, roles: ['patient', 'dermatologist', 'admin'] },
    { to: '/upload', label: 'Upload Skin Photo', icon: Upload, roles: ['patient', 'dermatologist', 'admin'] },
    { to: '/journal', label: 'Skin Journal', icon: FileText, roles: ['patient', 'dermatologist', 'admin'] },
    { to: '/compare', label: 'Image Comparison', icon: Columns, roles: ['patient', 'dermatologist', 'admin'] },
    { to: '/assistant', label: 'AI Health Assistant', icon: MessageSquare, roles: ['patient', 'dermatologist', 'admin'] },
    { to: '/dermatologists', label: 'Dermatologists', icon: Stethoscope, roles: ['patient', 'dermatologist', 'admin'] },
    { to: '/appointments', label: 'Appointments', icon: Calendar, roles: ['patient', 'dermatologist', 'admin'] },
    { to: '/library', label: 'Education Library', icon: BookOpen, roles: ['patient', 'dermatologist', 'admin'] },
    { to: '/profile', label: 'Profile', icon: UserIcon, roles: ['patient', 'dermatologist', 'admin'] },
    { to: '/privacy', label: 'Settings & Privacy', icon: Shield, roles: ['patient', 'dermatologist', 'admin'] },
    { to: '/admin', label: 'Admin Console', icon: ShieldAlert, roles: ['admin'] },
  ].filter((item) => !user || item.roles.includes(user.role));

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-100">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-medical-500 to-clinical-600 flex items-center justify-center text-white shadow-sm">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <span className="font-bold text-slate-900 tracking-tight">SkinCare AI</span>
            <span className="block text-[11px] text-medical-600 font-medium">Educational Health Hub</span>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to || location.pathname.startsWith(item.to + '/');
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                  active
                    ? 'bg-medical-50 text-medical-700 border border-medical-100'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100">
          <div className="rounded-xl bg-slate-50 p-3 mb-3">
            <p className="text-xs font-semibold text-slate-800 truncate">{user?.profile.full_name}</p>
            <p className="text-[11px] text-slate-500 capitalize">{user?.role} account</p>
          </div>
          <button
            onClick={() => {
              logout();
              navigate('/');
            }}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-sm font-medium text-rose-600 hover:bg-rose-50 transition"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
          <div className="relative w-72 max-w-full bg-white h-full p-4 flex flex-col z-10">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <span className="font-bold text-slate-900">SkinCare AI</span>
              <button onClick={() => setMobileOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 py-4 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = location.pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium ${
                      active ? 'bg-medical-50 text-medical-700' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <button
              onClick={() => {
                logout();
                navigate('/');
              }}
              className="flex items-center gap-2 px-3 py-2 text-sm text-rose-600 font-medium"
            >
              <LogOut className="h-4 w-4" /> Sign Out
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-600"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-clinical-50 text-clinical-700 border border-clinical-100">
              Educational Support Only • Not Diagnostic
            </span>
          </div>

          <div className="relative flex items-center gap-3">
            <button
              onClick={() => setNotifOpen((v) => !v)}
              className="relative p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600"
              aria-label="Notifications"
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-medical-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-80 bg-white rounded-2xl shadow-xl border border-slate-200 p-3 z-50">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                  <span className="text-sm font-semibold text-slate-900">Notifications</span>
                  <button
                    onClick={() => setNotifOpen(false)}
                    className="text-xs text-slate-400 hover:text-slate-600"
                  >
                    Close
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto space-y-2">
                  {notifications.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4 text-center">No notifications yet.</p>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        onClick={() => markRead(n)}
                        className={`w-full text-left p-2.5 rounded-xl border text-xs transition ${
                          n.is_read
                            ? 'bg-slate-50 border-slate-100 text-slate-600'
                            : 'bg-medical-50/70 border-medical-200 text-slate-900'
                        }`}
                      >
                        <p className="font-semibold">{n.title}</p>
                        <p className="mt-0.5 text-slate-600">{n.message}</p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
