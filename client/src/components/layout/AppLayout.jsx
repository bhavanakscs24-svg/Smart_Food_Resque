import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../i18n/translations';
import NotificationBell from './NotificationBell';
import {
  LayoutDashboard, Package, Search, Truck, BarChart3, Users, Settings,
  LogOut, Menu, X, ClipboardList, Bell, Star, FileText, ShieldCheck, UserCircle, Wallet, Award, AlertTriangle
} from 'lucide-react';

const Sidebar = ({ mobile = false, user, navItems, locationPathname, onClose, onLogout, t }) => (
  <aside className={`${mobile ? 'flex' : 'hidden lg:flex'} flex-col w-64 bg-white border-r border-gray-100 h-full`}>
    <div className="p-6 border-b border-gray-100 flex items-center justify-between">
      <Link to="/" className="flex items-center gap-2">
        <img src="/logo.svg" alt="Smart Food Rescue" className="w-9 h-9 rounded-xl shadow-sm" />
        <div>
          <span className="font-bold text-forest-800 text-sm">Smart Food</span>
          <span className="block text-xs text-gray-400">Rescue Platform</span>
        </div>
      </Link>
      {mobile && (
        <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100">
          <X className="w-5 h-5 text-gray-500" />
        </button>
      )}
    </div>

    <div className="p-4 border-b border-gray-100">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 bg-forest-100 rounded-xl flex items-center justify-center text-forest-700 font-semibold text-sm">
          {user?.name?.[0]?.toUpperCase()}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-gray-900 truncate">{user?.name}</p>
          <p className="text-xs text-gray-400 capitalize">{user?.role}</p>
        </div>
      </div>
      {user?.impactScore > 0 && (
        <div className="mt-2 flex items-center gap-1 text-xs text-amber-600">
          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
          <span>{user.impactScore} impact points</span>
        </div>
      )}
    </div>

    <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
      {navItems.map(({ to, icon: Icon, label }) => {
        const active = locationPathname === to || (to !== `/${user?.role}` && locationPathname.startsWith(to));
        return (
          <Link key={to} to={to} onClick={onClose}
            className={active ? 'nav-link-active' : 'nav-link-inactive'}>
            <Icon className="w-4 h-4" />
            {label}
          </Link>
        );
      })}
    </nav>

    <div className="p-4 border-t border-gray-100 space-y-1">
      <Link to="/profile" onClick={onClose} className="nav-link-inactive">
        <UserCircle className="w-4 h-4" />
        {t('nav.myProfile')}
      </Link>
      <Link to="/notifications" onClick={onClose} className="nav-link-inactive">
        <Bell className="w-4 h-4" />
        {t('nav.notifications')}
      </Link>
      <button onClick={onLogout} className="nav-link-inactive w-full text-left text-red-500 hover:bg-red-50 hover:text-red-600">
        <LogOut className="w-4 h-4" />
        {t('nav.logout')}
      </button>
    </div>
  </aside>
);

const AppLayout = ({ children }) => {
  const { user, logout, lang } = useAuth();
  const { t } = useTranslation(lang);
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const NAV_ITEMS = {
    donor: [
      { to: '/donor', icon: LayoutDashboard, label: t('nav.dashboard') },
      { to: '/donor/donations', icon: Package, label: t('donor.myDonations') },
      { to: '/donor/create', icon: Package, label: t('donor.donateFood') },
      { to: '/donor/insights', icon: BarChart3, label: t('donor.myInsights') },
    ],
    ngo: [
      { to: '/ngo', icon: LayoutDashboard, label: t('nav.dashboard') },
      { to: '/ngo/browse', icon: Search, label: t('ngo.browseFood') },
      { to: '/ngo/claims', icon: ClipboardList, label: t('ngo.myClaims') },
      { to: '/ngo/payouts', icon: Wallet, label: 'Volunteer Payouts' },
      { to: '/ngo/requirements', icon: FileText, label: t('ngo.foodRequirements') },
      { to: '/ngo/matches', icon: Star, label: t('ngo.smartMatches') },
      { to: '/ngo/profile', icon: Settings, label: t('nav.myLocation') },
    ],
    volunteer: [
      { to: '/volunteer', icon: LayoutDashboard, label: t('nav.dashboard') },
      { to: '/volunteer/tasks', icon: Truck, label: t('volunteer.tasksTitle') },
      { to: '/volunteer/assignments', icon: ClipboardList, label: t('volunteer.assignmentsTitle') },
      { to: '/volunteer/earnings', icon: Wallet, label: 'Earnings & Payouts' },
      { to: '/volunteer/rewards', icon: Award, label: 'Points & Badges' },
    ],
    admin: [
      { to: '/admin', icon: LayoutDashboard, label: t('nav.dashboard') },
      { to: '/admin/users', icon: Users, label: t('admin.users') },
      { to: '/admin/donations', icon: Package, label: t('admin.donations') },
      { to: '/admin/verifications', icon: ShieldCheck, label: t('admin.verifications') },
      { to: '/admin/delays', icon: AlertTriangle, label: 'Delayed Deliveries' },
      { to: '/admin/payouts', icon: Wallet, label: 'Payouts & Rewards' },
      { to: '/admin/reports', icon: FileText, label: t('admin.reports') },
      { to: '/admin/analytics', icon: BarChart3, label: t('admin.analytics') },
      { to: '/admin/audit-logs', icon: Settings, label: t('admin.auditLogs') },
    ],
  };

  const navItems = NAV_ITEMS[user?.role] || [];

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const sidebarProps = {
    user, navItems,
    locationPathname: location.pathname,
    onClose: () => setSidebarOpen(false),
    onLogout: handleLogout,
    t,
  };

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      {/* Desktop sidebar */}
      <Sidebar {...sidebarProps} />

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} />
          <div className="absolute left-0 top-0 h-full w-64 z-50">
            <Sidebar {...sidebarProps} mobile />
          </div>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top bar */}
        <header className="bg-white border-b border-gray-100 px-4 py-3 flex items-center justify-between lg:px-6">
          <button className="lg:hidden btn-ghost p-2" onClick={() => setSidebarOpen(true)}>
            <Menu className="w-5 h-5" />
          </button>
          <div className="hidden lg:block" />
          <div className="flex items-center gap-3">
            <NotificationBell />
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          {children}
        </main>
      </div>
    </div>
  );
};

export default AppLayout;
