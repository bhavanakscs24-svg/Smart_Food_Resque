import { useState, useEffect } from 'react';
import { adminApi, analyticsApi, donationApi } from '../../api';
import { Users, Package, ShieldCheck, BarChart3, FileText, CheckCircle, XCircle, AlertTriangle, Download, TrendingUp } from 'lucide-react';
import { Spinner, EmptyState, Pagination, Modal, Alert } from '../../components/ui';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line } from 'recharts';
import { STATUS_COLORS, STATUS_LABELS, formatDateTime, getErrorMessage } from '../../utils/helpers';
import toast from 'react-hot-toast';

const CHART_COLORS = ['#166534', '#22c55e', '#f97316', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6'];

export const AdminDashboard = () => {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    analyticsApi.overview().then(({ data }) => setOverview(data.data)).catch(() => {}).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;

  return (
    <div>
      <div className="page-header"><h1 className="page-title">Admin Dashboard</h1><p className="page-subtitle">Platform overview and key metrics</p></div>

      {overview && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
            {[
              { label: 'Total Donations', value: overview.donations.total, icon: Package, color: 'bg-blue-100 text-blue-600' },
              { label: 'Completed', value: overview.donations.completed, icon: CheckCircle, color: 'bg-forest-100 text-forest-600' },
              { label: 'Total Users', value: overview.users.total, icon: Users, color: 'bg-purple-100 text-purple-600' },
              { label: 'Kg Redistributed', value: `${overview.impact.quantityRedistributedKg}kg`, icon: TrendingUp, color: 'bg-amber-100 text-amber-600' },
            ].map(({ label, value, icon: Icon, color }) => (
              <div key={label} className="stat-card">
                <div className={`stat-icon ${color}`}><Icon className="w-6 h-6" /></div>
                <div><div className="stat-value">{value}</div><div className="stat-label">{label}</div></div>
              </div>
            ))}
          </div>

          <div className="grid md:grid-cols-3 gap-4 mb-8">
            {[
              { label: 'Donors', value: overview.users.donors },
              { label: 'NGOs', value: overview.users.ngos },
              { label: 'Volunteers', value: overview.users.volunteers },
            ].map(({ label, value }) => (
              <div key={label} className="card text-center">
                <div className="text-3xl font-bold text-gray-900">{value}</div>
                <div className="text-sm text-gray-500 mt-1">{label}</div>
              </div>
            ))}
          </div>

          <div className="card mb-6">
            <p className="text-sm text-gray-500 mb-1">Estimated Servings Redistributed</p>
            <p className="text-3xl font-bold text-forest-700">{overview.impact.estimatedServings || 0}</p>
            <p className="text-xs text-gray-400 mt-1 italic">{overview.impact.servingsNote}</p>
          </div>
        </>
      )}
    </div>
  );
};

export const AdminAnalyticsPage = () => {
  const [trends, setTrends] = useState(null);
  const [loading, setLoading] = useState(true);
  const [days, setDays] = useState(30);

  useEffect(() => {
    setLoading(true);
    analyticsApi.trends({ days }).then(({ data }) => setTrends(data.data)).catch(() => {}).finally(() => setLoading(false));
  }, [days]);

  const handleExport = async () => {
    try {
      const { data } = await analyticsApi.exportCsv();
      const url = URL.createObjectURL(new Blob([data]));
      const a = document.createElement('a');
      a.href = url; a.download = `donations-${Date.now()}.csv`; a.click();
      URL.revokeObjectURL(url);
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  return (
    <div>
      <div className="page-header flex items-center justify-between">
        <div><h1 className="page-title">Analytics</h1></div>
        <div className="flex gap-3">
          <select className="input w-32" value={days} onChange={e => setDays(parseInt(e.target.value))}>
            <option value={7}>7 days</option>
            <option value={30}>30 days</option>
            <option value={90}>90 days</option>
          </select>
          <button onClick={handleExport} className="btn btn-secondary btn-sm"><Download className="w-4 h-4" /> Export CSV</button>
        </div>
      </div>

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : trends && (
        <div className="space-y-6">
          <div className="card">
            <h3 className="font-semibold mb-4">Donation Activity (Last {days} days)</h3>
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={trends.trends}>
                <XAxis dataKey="_id" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="count" stroke="#166534" strokeWidth={2} dot={false} name="Total" />
                <Line type="monotone" dataKey="completed" stroke="#22c55e" strokeWidth={2} dot={false} name="Completed" />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="card">
              <h3 className="font-semibold mb-4">Donations by Category</h3>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={trends.byCategory} dataKey="count" nameKey="_id" cx="50%" cy="50%" outerRadius={80} label={({ _id, percent }) => `${_id} ${(percent * 100).toFixed(0)}%`}>
                    {trends.byCategory.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="card">
              <h3 className="font-semibold mb-4">Donations by Status</h3>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={trends.byStatus} layout="vertical">
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis dataKey="_id" type="category" tick={{ fontSize: 11 }} width={100} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#166534" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const AdminUsersPage = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [roleFilter, setRoleFilter] = useState('');
  const [search, setSearch] = useState('');

  const fetch = () => {
    setLoading(true);
    adminApi.getUsers({ page, limit: 20, role: roleFilter || undefined, search: search || undefined }).then(({ data }) => {
      setUsers(data.users);
      setPages(data.pages);
    }).catch(() => {}).finally(() => setLoading(false));
  };

  useEffect(() => { fetch(); }, [page, roleFilter, search]);

  const handleToggle = async (userId) => {
    try {
      await adminApi.toggleUser(userId);
      toast.success('User status updated');
      fetch();
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  return (
    <div>
      <div className="page-header"><h1 className="page-title">User Management</h1></div>
      <div className="flex gap-3 mb-4 flex-wrap">
        <input className="input w-48" placeholder="Search name or email..." value={search} onChange={e => setSearch(e.target.value)} />
        <select className="input w-36" value={roleFilter} onChange={e => setRoleFilter(e.target.value)}>
          <option value="">All Roles</option>
          {['donor', 'ngo', 'volunteer', 'admin'].map(r => <option key={r} value={r}>{r}</option>)}
        </select>
      </div>

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        <>
          <div className="card p-0">
            <div className="table-wrapper">
              <table className="table">
                <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Joined</th><th>Actions</th></tr></thead>
                <tbody>
                  {users.map(u => (
                    <tr key={u._id}>
                      <td className="font-medium">{u.name}</td>
                      <td className="text-gray-500">{u.email}</td>
                      <td><span className="badge badge-blue capitalize">{u.role}</span></td>
                      <td><span className={u.isActive ? 'badge badge-green' : 'badge badge-red'}>{u.isActive ? 'Active' : 'Inactive'}</span></td>
                      <td className="text-xs">{formatDateTime(u.createdAt)}</td>
                      <td>
                        {u.role !== 'admin' && (
                          <button onClick={() => handleToggle(u._id)} className={`text-xs ${u.isActive ? 'text-red-500' : 'text-forest-600'} hover:underline`}>
                            {u.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <Pagination page={page} pages={pages} onPage={setPage} />
        </>
      )}
    </div>
  );
};

export const AdminVerificationsPage = () => {
  const [pending, setPending] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [decision, setDecision] = useState({ decision: 'approved', notes: '' });
  const [submitting, setSubmitting] = useState(false);

  const fetch = () => {
    adminApi.pendingVerifications().then(({ data }) => setPending(data.users)).catch(() => {}).finally(() => setLoading(false));
  };

  useEffect(() => { fetch(); }, []);

  const handleDecision = async () => {
    setSubmitting(true);
    try {
      await adminApi.verifyOrg(selected._id, decision);
      toast.success(`Organization ${decision.decision}`);
      setSelected(null);
      fetch();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSubmitting(false); }
  };

  return (
    <div>
      <div className="page-header"><h1 className="page-title">Organization Verifications</h1><p className="page-subtitle">Review and approve NGO registration requests</p></div>

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        pending.length === 0 ? (
          <EmptyState icon={ShieldCheck} title="No pending verifications" description="All organizations have been reviewed." />
        ) : (
          <div className="space-y-4">
            {pending.map(u => (
              <div key={u._id} className="card flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-semibold">{u.orgProfile?.orgName || u.name}</h3>
                  <p className="text-sm text-gray-500">{u.email}</p>
                  <div className="mt-2 space-y-1 text-xs text-gray-500">
                    <p>Registration: {u.orgProfile?.registrationNumber || '—'}</p>
                    <p>Contact: {u.orgProfile?.contactPerson} · {u.orgProfile?.phone}</p>
                    <p>Registered: {formatDateTime(u.createdAt)}</p>
                  </div>
                </div>
                <button onClick={() => { setSelected(u); setDecision({ decision: 'approved', notes: '' }); }} className="btn btn-primary btn-sm flex-shrink-0">Review</button>
              </div>
            ))}
          </div>
        )
      )}

      <Modal isOpen={!!selected} onClose={() => setSelected(null)} title="Review Organization" size="sm">
        {selected && (
          <div className="space-y-4">
            <div className="p-3 bg-gray-50 rounded-xl text-sm">
              <p className="font-medium">{selected.orgProfile?.orgName}</p>
              <p className="text-gray-500">{selected.email}</p>
              <p className="text-gray-500">Reg: {selected.orgProfile?.registrationNumber}</p>
            </div>
            <div className="form-group">
              <label className="label">Decision</label>
              <select className="input" value={decision.decision} onChange={e => setDecision(p => ({ ...p, decision: e.target.value }))}>
                <option value="approved">Approve</option>
                <option value="rejected">Reject</option>
              </select>
            </div>
            <div className="form-group">
              <label className="label">Notes (sent to organization)</label>
              <textarea className="input" rows={3} value={decision.notes} onChange={e => setDecision(p => ({ ...p, notes: e.target.value }))} placeholder="Optional notes..." />
            </div>
            <div className="flex gap-3">
              <button className="btn btn-secondary flex-1" onClick={() => setSelected(null)}>Cancel</button>
              <button className={`btn flex-1 ${decision.decision === 'approved' ? 'btn-primary' : 'btn-danger'}`} onClick={handleDecision} disabled={submitting}>
                {submitting ? 'Submitting...' : decision.decision === 'approved' ? 'Approve' : 'Reject'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export const AdminReportsPage = () => {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [resolution, setResolution] = useState({ status: 'resolved', adminNotes: '' });

  const fetch = () => {
    adminApi.getReports({ status: 'open' }).then(({ data }) => setReports(data.reports)).catch(() => {}).finally(() => setLoading(false));
  };

  useEffect(() => { fetch(); }, []);

  const handleResolve = async () => {
    try {
      await adminApi.resolveReport(selected._id, resolution);
      toast.success('Report resolved');
      setSelected(null);
      fetch();
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  return (
    <div>
      <div className="page-header"><h1 className="page-title">Reports & Disputes</h1></div>
      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        reports.length === 0 ? (
          <EmptyState icon={FileText} title="No open reports" />
        ) : (
          <div className="space-y-3">
            {reports.map(r => (
              <div key={r._id} className="card flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="badge badge-red">{r.category}</span>
                    <span className="text-xs text-gray-400">{r.entityType}</span>
                  </div>
                  <p className="text-sm text-gray-700">{r.reason}</p>
                  <p className="text-xs text-gray-400 mt-1">By: {r.reporterId?.name} · {formatDateTime(r.createdAt)}</p>
                </div>
                <button onClick={() => { setSelected(r); setResolution({ status: 'resolved', adminNotes: '' }); }} className="btn btn-secondary btn-sm flex-shrink-0">Resolve</button>
              </div>
            ))}
          </div>
        )
      )}

      <Modal isOpen={!!selected} onClose={() => setSelected(null)} title="Resolve Report" size="sm">
        {selected && (
          <div className="space-y-4">
            <div className="p-3 bg-gray-50 rounded-xl text-sm">
              <p className="font-medium">{selected.category}</p>
              <p className="text-gray-600">{selected.reason}</p>
            </div>
            <div className="form-group">
              <label className="label">Resolution</label>
              <select className="input" value={resolution.status} onChange={e => setResolution(p => ({ ...p, status: e.target.value }))}>
                <option value="resolved">Resolved</option>
                <option value="dismissed">Dismissed</option>
                <option value="under_review">Under Review</option>
              </select>
            </div>
            <div className="form-group">
              <label className="label">Admin Notes</label>
              <textarea className="input" rows={3} value={resolution.adminNotes} onChange={e => setResolution(p => ({ ...p, adminNotes: e.target.value }))} />
            </div>
            <div className="flex gap-3">
              <button className="btn btn-secondary flex-1" onClick={() => setSelected(null)}>Cancel</button>
              <button className="btn btn-primary flex-1" onClick={handleResolve}>Save Resolution</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export const AdminAuditLogsPage = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);

  useEffect(() => {
    setLoading(true);
    adminApi.getAuditLogs({ page, limit: 50 }).then(({ data }) => {
      setLogs(data.logs);
      setPages(data.pages);
    }).catch(() => {}).finally(() => setLoading(false));
  }, [page]);

  return (
    <div>
      <div className="page-header"><h1 className="page-title">Audit Logs</h1><p className="page-subtitle">Append-only record of important system actions</p></div>
      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        <>
          <div className="card p-0">
            <div className="table-wrapper">
              <table className="table">
                <thead><tr><th>Action</th><th>Actor</th><th>Entity</th><th>Time</th></tr></thead>
                <tbody>
                  {logs.map(l => (
                    <tr key={l._id}>
                      <td><code className="text-xs bg-gray-100 px-1.5 py-0.5 rounded">{l.action}</code></td>
                      <td className="text-sm">{l.actor?.name || 'System'} <span className="text-xs text-gray-400">({l.actorRole})</span></td>
                      <td className="text-xs text-gray-500">{l.entityType} {l.entityId?.toString().slice(-6)}</td>
                      <td className="text-xs">{formatDateTime(l.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <Pagination page={page} pages={pages} onPage={setPage} />
        </>
      )}
    </div>
  );
};
