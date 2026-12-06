import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LoadingPage } from './components/ui';
import AppLayout from './components/layout/AppLayout';

import LandingPage from './pages/public/LandingPage';
import { LoginPage, RegisterPage, VerifyEmailPage } from './pages/auth/AuthPages';
import { DonorDashboard, DonorDonationsPage, CreateDonationPage, EditDonationPage, DonorInsightsPage } from './pages/donor/DonorPages';
import { NgoDashboard, NgoBrowsePage, NgoClaimsPage, NgoPayoutsPage, NgoRequirementsPage, NgoMatchesPage, NgoProfilePage } from './pages/ngo/NgoPages';
import { VolunteerDashboard, VolunteerTasksPage, VolunteerAssignmentsPage, VolunteerEarningsPage, VolunteerRewardsPage } from './pages/volunteer/VolunteerPages';
import {
  AdminDashboard, AdminAnalyticsPage, AdminUsersPage,
  AdminVerificationsPage, AdminReportsPage, AdminAuditLogsPage,
  AdminPayoutsPage, AdminDonationsPage, AdminDelaysPage
} from './pages/admin/AdminPages';
import DonationDetailPage from './pages/DonationDetailPage';
import NotificationsPage from './pages/NotificationsPage';
import ProfilePage from './pages/ProfilePage';

const ProtectedRoute = ({ children, roles }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingPage />;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={`/${user.role}`} replace />;
  return <AppLayout>{children}</AppLayout>;
};

const AuthRoute = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <LoadingPage />;
  if (user) return <Navigate to={`/${user.role}`} replace />;
  return children;
};

const AppRoutes = () => (
  <Routes>
    <Route path="/" element={<LandingPage />} />
    <Route path="/login" element={<AuthRoute><LoginPage /></AuthRoute>} />
    <Route path="/register" element={<AuthRoute><RegisterPage /></AuthRoute>} />
    <Route path="/verify-email" element={<VerifyEmailPage />} />

    <Route path="/donations/:id" element={<ProtectedRoute><DonationDetailPage /></ProtectedRoute>} />
    <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
    <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />

    <Route path="/donor" element={<ProtectedRoute roles={['donor']}><DonorDashboard /></ProtectedRoute>} />
    <Route path="/donor/donations" element={<ProtectedRoute roles={['donor']}><DonorDonationsPage /></ProtectedRoute>} />
    <Route path="/donor/create" element={<ProtectedRoute roles={['donor']}><CreateDonationPage /></ProtectedRoute>} />
    <Route path="/donor/donations/:id/edit" element={<ProtectedRoute roles={['donor']}><EditDonationPage /></ProtectedRoute>} />
    <Route path="/donor/insights" element={<ProtectedRoute roles={['donor']}><DonorInsightsPage /></ProtectedRoute>} />

    <Route path="/ngo" element={<ProtectedRoute roles={['ngo']}><NgoDashboard /></ProtectedRoute>} />
    <Route path="/ngo/browse" element={<ProtectedRoute roles={['ngo']}><NgoBrowsePage /></ProtectedRoute>} />
    <Route path="/ngo/claims" element={<ProtectedRoute roles={['ngo']}><NgoClaimsPage /></ProtectedRoute>} />
    <Route path="/ngo/payouts" element={<ProtectedRoute roles={['ngo']}><NgoPayoutsPage /></ProtectedRoute>} />
    <Route path="/ngo/requirements" element={<ProtectedRoute roles={['ngo']}><NgoRequirementsPage /></ProtectedRoute>} />
    <Route path="/ngo/matches" element={<ProtectedRoute roles={['ngo']}><NgoMatchesPage /></ProtectedRoute>} />
    <Route path="/ngo/profile" element={<ProtectedRoute roles={['ngo']}><NgoProfilePage /></ProtectedRoute>} />

    <Route path="/volunteer" element={<ProtectedRoute roles={['volunteer']}><VolunteerDashboard /></ProtectedRoute>} />
    <Route path="/volunteer/tasks" element={<ProtectedRoute roles={['volunteer']}><VolunteerTasksPage /></ProtectedRoute>} />
    <Route path="/volunteer/assignments" element={<ProtectedRoute roles={['volunteer']}><VolunteerAssignmentsPage /></ProtectedRoute>} />
    <Route path="/volunteer/earnings" element={<ProtectedRoute roles={['volunteer']}><VolunteerEarningsPage /></ProtectedRoute>} />
    <Route path="/volunteer/rewards" element={<ProtectedRoute roles={['volunteer']}><VolunteerRewardsPage /></ProtectedRoute>} />

    <Route path="/admin" element={<ProtectedRoute roles={['admin']}><AdminDashboard /></ProtectedRoute>} />
    <Route path="/admin/analytics" element={<ProtectedRoute roles={['admin']}><AdminAnalyticsPage /></ProtectedRoute>} />
    <Route path="/admin/users" element={<ProtectedRoute roles={['admin']}><AdminUsersPage /></ProtectedRoute>} />
    <Route path="/admin/verifications" element={<ProtectedRoute roles={['admin']}><AdminVerificationsPage /></ProtectedRoute>} />
    <Route path="/admin/payouts" element={<ProtectedRoute roles={['admin']}><AdminPayoutsPage /></ProtectedRoute>} />
    <Route path="/admin/delays" element={<ProtectedRoute roles={['admin']}><AdminDelaysPage /></ProtectedRoute>} />
    <Route path="/admin/reports" element={<ProtectedRoute roles={['admin']}><AdminReportsPage /></ProtectedRoute>} />
    <Route path="/admin/audit-logs" element={<ProtectedRoute roles={['admin']}><AdminAuditLogsPage /></ProtectedRoute>} />
    <Route path="/admin/donations" element={<ProtectedRoute roles={['admin']}><AdminDonationsPage /></ProtectedRoute>} />

    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);

const App = () => (
  <BrowserRouter>
    <AuthProvider>
      <Toaster
        position="top-right"
        toastOptions={{ duration: 4000, style: { borderRadius: '12px', fontSize: '14px', fontFamily: 'Inter, sans-serif' } }}
      />
      <AppRoutes />
    </AuthProvider>
  </BrowserRouter>
);

export default App;
