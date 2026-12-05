import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { adminApi, analyticsApi, donationApi } from '../../api';
import { Users, Package, ShieldCheck, FileText, CheckCircle, Download, TrendingUp, Wallet, Award, Sliders, Flag, RefreshCw } from 'lucide-react';
import { Spinner, EmptyState, Pagination, Modal, StatusBadge } from '../../components/ui';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line } from 'recharts';
import { STATUS_LABELS, CATEGORY_ICONS, formatDateTime, getErrorMessage } from '../../utils/helpers';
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
  const [tab, setTab] = useState('ngos');
  const [pendingNgos, setPendingNgos] = useState([]);
  const [pendingVolunteers, setPendingVolunteers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null); // { user, kind: 'ngo' | 'volunteer' }
  const [decision, setDecision] = useState({ decision: 'approved', notes: '' });
  const [submitting, setSubmitting] = useState(false);

  const fetchAll = () => {
    setLoading(true);
    Promise.all([
      adminApi.pendingVerifications(),
      adminApi.pendingVolunteers(),
    ]).then(([ngoRes, volRes]) => {
      setPendingNgos(ngoRes.data.users || []);
      setPendingVolunteers(volRes.data.volunteers || []);
    }).catch(() => {}).finally(() => setLoading(false));
  };

  useEffect(() => { fetchAll(); }, []);

  const handleDecision = async () => {
    setSubmitting(true);
    try {
      if (selected.kind === 'ngo') {
        await adminApi.verifyOrg(selected.user._id, decision);
        toast.success(`Organization ${decision.decision}`);
      } else {
        await adminApi.verifyVolunteer(selected.user._id, decision);
        toast.success(`Volunteer ${decision.decision}`);
      }
      setSelected(null);
      fetchAll();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSubmitting(false); }
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Verifications</h1>
        <p className="page-subtitle">Review and approve NGO organizations and volunteer accounts</p>
      </div>

      <div className="flex gap-2 mb-6">
        <button onClick={() => setTab('ngos')} className={`btn btn-sm ${tab === 'ngos' ? 'btn-primary' : 'btn-secondary'}`}>
          NGO Organizations ({pendingNgos.length})
        </button>
        <button onClick={() => setTab('volunteers')} className={`btn btn-sm ${tab === 'volunteers' ? 'btn-primary' : 'btn-secondary'}`}>
          Volunteers ({pendingVolunteers.length})
        </button>
      </div>

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        tab === 'ngos' ? (
          pendingNgos.length === 0 ? (
            <EmptyState icon={ShieldCheck} title="No pending NGO verifications" description="All organizations have been reviewed." />
          ) : (
            <div className="space-y-4">
              {pendingNgos.map(u => (
                <div key={u._id} className="card flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-semibold">{u.orgProfile?.orgName || u.name}</h3>
                    <p className="text-sm text-gray-500">{u.email}</p>
                    <div className="mt-2 space-y-1 text-xs text-gray-500">
                      <p>Registration: {u.orgProfile?.registrationNumber || '—'}</p>
                      <p>Contact: {u.orgProfile?.contactPerson || u.name} · {u.orgProfile?.phone || '—'}</p>
                      <p>Registered: {formatDateTime(u.createdAt)}</p>
                    </div>
                  </div>
                  <button onClick={() => { setSelected({ user: u, kind: 'ngo' }); setDecision({ decision: 'approved', notes: '' }); }} className="btn btn-primary btn-sm flex-shrink-0">Review</button>
                </div>
              ))}
            </div>
          )
        ) : (
          pendingVolunteers.length === 0 ? (
            <EmptyState icon={ShieldCheck} title="No pending volunteer verifications" description="All volunteers have been reviewed." />
          ) : (
            <div className="space-y-4">
              {pendingVolunteers.map(u => (
                <div key={u._id} className="card flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-semibold">{u.name}</h3>
                    <p className="text-sm text-gray-500">{u.email}</p>
                    <div className="mt-2 space-y-1 text-xs text-gray-500">
                      <p>Phone: {u.volunteerProfile?.phone || '—'} · Transport: {u.volunteerProfile?.transportType || 'motorcycle'} ({u.volunteerProfile?.maxCapacityKg || 10} kg)</p>
                      <p>Service Area: {u.volunteerProfile?.serviceArea || u.location?.address || '—'}</p>
                      <p>Registered: {formatDateTime(u.createdAt)}</p>
                    </div>
                  </div>
                  <button onClick={() => { setSelected({ user: u, kind: 'volunteer' }); setDecision({ decision: 'approved', notes: '' }); }} className="btn btn-primary btn-sm flex-shrink-0">Review</button>
                </div>
              ))}
            </div>
          )
        )
      )}

      <Modal isOpen={!!selected} onClose={() => setSelected(null)} title={selected?.kind === 'volunteer' ? 'Review Volunteer' : 'Review Organization'} size="sm">
        {selected && (
          <div className="space-y-4">
            <div className="p-3 bg-gray-50 rounded-xl text-sm">
              <p className="font-medium">{selected.kind === 'ngo' ? (selected.user.orgProfile?.orgName || selected.user.name) : selected.user.name}</p>
              <p className="text-gray-500">{selected.user.email}</p>
              {selected.kind === 'ngo' ? (
                <p className="text-gray-500">Reg: {selected.user.orgProfile?.registrationNumber || '—'}</p>
              ) : (
                <p className="text-gray-500">Transport: {selected.user.volunteerProfile?.transportType || 'motorcycle'} · Phone: {selected.user.volunteerProfile?.phone || '—'}</p>
              )}
            </div>
            <div className="form-group">
              <label className="label">Decision</label>
              <select className="input" value={decision.decision} onChange={e => setDecision(p => ({ ...p, decision: e.target.value }))}>
                <option value="approved">Approve</option>
                <option value="rejected">Reject</option>
              </select>
            </div>
            <div className="form-group">
              <label className="label">Notes (sent in notification)</label>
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
  const [statusFilter, setStatusFilter] = useState('open');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [selected, setSelected] = useState(null);
  const [resolution, setResolution] = useState({ status: 'resolved', adminNotes: '' });

  const fetchReports = () => {
    setLoading(true);
    adminApi.getReports({ status: statusFilter || undefined, page, limit: 20 })
      .then(({ data }) => {
        setReports(data.reports || []);
        setPages(data.pages || 1);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchReports(); }, [statusFilter, page]);

  const handleResolve = async () => {
    try {
      await adminApi.resolveReport(selected._id, resolution);
      toast.success('Report updated');
      setSelected(null);
      fetchReports();
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  return (
    <div>
      <div className="page-header"><h1 className="page-title">Reports &amp; Disputes</h1></div>

      <div className="flex gap-2 mb-4 flex-wrap">
        {[['open', 'Open'], ['under_review', 'Under Review'], ['resolved', 'Resolved'], ['dismissed', 'Dismissed'], ['', 'All']].map(([val, label]) => (
          <button key={val} onClick={() => { setStatusFilter(val); setPage(1); }}
            className={`btn btn-sm ${statusFilter === val ? 'btn-primary' : 'btn-secondary'}`}>
            {label}
          </button>
        ))}
      </div>

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        reports.length === 0 ? (
          <EmptyState icon={FileText} title="No reports found" description="No reports match the selected status filter." />
        ) : (
          <div className="space-y-3">
            {reports.map(r => (
              <div key={r._id} className="card flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className="badge badge-red">{r.category?.replace(/_/g, ' ')}</span>
                    <StatusBadge status={r.status} />
                    <span className="text-xs text-gray-400">{r.entityType}</span>
                    {r.entityType === 'donation' && r.entityId && (
                      <Link to={`/donations/${r.entityId}`} className="text-xs text-forest-700 hover:underline">View Donation →</Link>
                    )}
                  </div>
                  <p className="text-sm text-gray-700">{r.reason}</p>
                  {r.adminNotes && <p className="text-xs text-gray-500 mt-1">Admin notes: {r.adminNotes}</p>}
                  <p className="text-xs text-gray-400 mt-1">By: {r.reporterId?.name || 'User'} · {formatDateTime(r.createdAt)}</p>
                </div>
                <button onClick={() => { setSelected(r); setResolution({ status: r.status === 'open' ? 'resolved' : r.status, adminNotes: r.adminNotes || '' }); }} className="btn btn-secondary btn-sm flex-shrink-0">
                  {r.status === 'open' || r.status === 'under_review' ? 'Resolve' : 'Update'}
                </button>
              </div>
            ))}
            <Pagination page={page} pages={pages} onPage={setPage} />
          </div>
        )
      )}

      <Modal isOpen={!!selected} onClose={() => setSelected(null)} title="Resolve Report" size="sm">
        {selected && (
          <div className="space-y-4">
            <div className="p-3 bg-gray-50 rounded-xl text-sm">
              <p className="font-medium">{selected.category?.replace(/_/g, ' ')}</p>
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
  const [actionFilter, setActionFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');

  useEffect(() => {
    setLoading(true);
    adminApi.getAuditLogs({
      page,
      limit: 50,
      action: actionFilter.trim() || undefined,
      entityType: entityFilter || undefined,
    }).then(({ data }) => {
      setLogs(data.logs || []);
      setPages(data.pages || 1);
    }).catch(() => {}).finally(() => setLoading(false));
  }, [page, actionFilter, entityFilter]);

  return (
    <div>
      <div className="page-header"><h1 className="page-title">Audit Logs</h1><p className="page-subtitle">Append-only record of important system actions</p></div>

      <div className="flex gap-3 mb-4 flex-wrap">
        <input
          className="input w-56"
          placeholder="Filter by action (e.g. payout, login)..."
          value={actionFilter}
          onChange={e => { setPage(1); setActionFilter(e.target.value); }}
        />
        <select className="input w-44" value={entityFilter} onChange={e => { setPage(1); setEntityFilter(e.target.value); }}>
          <option value="">All Entities</option>
          {['user', 'donation', 'claim', 'assignment', 'payment', 'report', 'config', 'achievement'].map(e => (
            <option key={e} value={e}>{e}</option>
          ))}
        </select>
      </div>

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

export const AdminDonationsPage = () => {
  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [flagModal, setFlagModal] = useState(null);
  const [flagReason, setFlagReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchDonations = () => {
    setLoading(true);
    donationApi.list({
      status: statusFilter,
      includeExpired: 'true',
      search: search.trim() || undefined,
      page,
      limit: 15,
    }).then(({ data }) => {
      setDonations(data.donations || []);
      setPages(data.pages || 1);
    }).catch(() => {}).finally(() => setLoading(false));
  };

  useEffect(() => { fetchDonations(); }, [statusFilter, search, page]);

  const handleFlag = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await adminApi.flagDonation(flagModal._id, flagReason.trim());
      toast.success('Donation flagged for safety review');
      setFlagModal(null);
      setFlagReason('');
      fetchDonations();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSubmitting(false); }
  };

  const handleChangeStatus = async (donationId, status, note) => {
    try {
      await donationApi.changeStatus(donationId, { status, note });
      toast.success(`Donation marked ${status}`);
      fetchDonations();
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">All Donations</h1>
        <p className="page-subtitle">Monitor listings, investigate safety flags, and moderate donations</p>
      </div>

      <div className="flex gap-3 mb-4 flex-wrap">
        <input className="input w-56" placeholder="Search donation title..." value={search} onChange={e => { setPage(1); setSearch(e.target.value); }} />
        <select className="input w-48" value={statusFilter} onChange={e => { setPage(1); setStatusFilter(e.target.value); }}>
          <option value="all">All Statuses</option>
          {['available', 'claim_requested', 'claimed', 'volunteer_assigned', 'picked_up', 'delayed', 'reassignment_required', 'flagged', 'completed', 'cancelled', 'expired', 'draft'].map(s => (
            <option key={s} value={s}>{STATUS_LABELS[s] || s}</option>
          ))}
        </select>
      </div>

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        donations.length === 0 ? (
          <EmptyState icon={Package} title="No donations found" description="Try adjusting the status or search filters." />
        ) : (
          <>
            <div className="card p-0">
              <div className="table-wrapper">
                <table className="table">
                  <thead><tr><th>Title</th><th>Donor</th><th>Qty</th><th>Status</th><th>Expires</th><th>Actions</th></tr></thead>
                  <tbody>
                    {donations.map(d => (
                      <tr key={d._id}>
                        <td>
                          <Link to={`/donations/${d._id}`} className="font-medium text-forest-700 hover:underline">
                            {CATEGORY_ICONS[d.category]} {d.title}
                          </Link>
                          {d.safetyFlagged && <span className="ml-2 badge badge-red">Safety Flag</span>}
                        </td>
                        <td className="text-sm">{d.donorId?.name || '—'}</td>
                        <td>{d.quantity} {d.quantityUnit}</td>
                        <td><StatusBadge status={d.status} /></td>
                        <td className="text-xs">{formatDateTime(d.availableUntil)}</td>
                        <td>
                          <div className="flex gap-2 flex-wrap">
                            {!['flagged', 'completed', 'cancelled', 'expired'].includes(d.status) && (
                              <button onClick={() => { setFlagModal(d); setFlagReason(''); }} className="text-xs text-red-600 hover:underline flex items-center gap-1">
                                <Flag className="w-3 h-3" /> Flag
                              </button>
                            )}
                            {d.status === 'flagged' && (
                              <>
                                <button onClick={() => handleChangeStatus(d._id, 'available', 'Cleared by admin')} className="text-xs text-forest-700 hover:underline">Restore</button>
                                <button onClick={() => handleChangeStatus(d._id, 'cancelled', 'Removed by admin')} className="text-xs text-red-600 hover:underline">Remove</button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <Pagination page={page} pages={pages} onPage={setPage} />
          </>
        )
      )}

      <Modal isOpen={!!flagModal} onClose={() => setFlagModal(null)} title="Flag Donation" size="sm">
        {flagModal && (
          <form onSubmit={handleFlag} className="space-y-4">
            <p className="text-sm text-gray-600">Flag <strong>{flagModal.title}</strong> for food safety or policy review.</p>
            <div className="form-group">
              <label className="label">Reason *</label>
              <textarea className="input" rows={3} required value={flagReason} onChange={e => setFlagReason(e.target.value)} placeholder="Describe the safety or policy concern..." />
            </div>
            <div className="flex gap-3">
              <button type="button" className="btn btn-secondary flex-1" onClick={() => setFlagModal(null)}>Cancel</button>
              <button type="submit" className="btn btn-danger flex-1" disabled={submitting}>{submitting ? 'Flagging...' : 'Flag Donation'}</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

export const AdminDelaysPage = () => {
  const [assignments, setAssignments] = useState([]);
  const [volunteers, setVolunteers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reassignModal, setReassignModal] = useState(null);
  const [selectedVolId, setSelectedVolId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchData = () => {
    setLoading(true);
    Promise.all([
      adminApi.getDelayedAssignments(),
      adminApi.getUsers({ role: 'volunteer', isActive: 'true', limit: 100 }),
    ]).then(([asgRes, volRes]) => {
      setAssignments(asgRes.data.assignments || []);
      const verifiedVols = (volRes.data.users || []).filter(v => v.volunteerProfile?.verificationStatus === 'approved');
      setVolunteers(verifiedVols);
    }).catch(() => {}).finally(() => setLoading(false));
  };

  useEffect(() => { fetchData(); }, []);

  const handleReassign = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await adminApi.reassignVolunteer(reassignModal._id, selectedVolId);
      toast.success('Assignment reassigned to new volunteer!');
      setReassignModal(null);
      setSelectedVolId('');
      fetchData();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSubmitting(false); }
  };

  return (
    <div>
      <div className="page-header flex items-center justify-between">
        <div>
          <h1 className="page-title">Delayed &amp; Stuck Deliveries</h1>
          <p className="page-subtitle">Monitor overdue assignments and reassign them to verified volunteers</p>
        </div>
        <button onClick={fetchData} className="btn btn-secondary btn-sm flex items-center gap-1">
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        assignments.length === 0 ? (
          <EmptyState icon={CheckCircle} title="No delayed deliveries" description="All active deliveries are currently on schedule." />
        ) : (
          <div className="space-y-4">
            {assignments.map(a => (
              <div key={a._id} className="card border-l-4 border-l-orange-500">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <Link to={`/donations/${a.donationId?._id}`} className="font-semibold text-gray-900 hover:text-forest-700">
                        {a.donationId?.title || 'Donation'}
                      </Link>
                      <StatusBadge status={a.status} />
                    </div>
                    <p className="text-xs text-gray-500">
                      Donor: {a.donationId?.donorId?.name || '—'} · NGO: {a.claimId?.ngoId?.name || '—'}
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Current Volunteer: <strong>{a.volunteerId?.name || '—'}</strong> · Assigned: {formatDateTime(a.createdAt)}
                    </p>
                    {a.timeline?.length > 0 && (
                      <p className="text-xs text-orange-700 mt-1">
                        Latest update: {a.timeline[a.timeline.length - 1]?.note} ({formatDateTime(a.timeline[a.timeline.length - 1]?.timestamp)})
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => { setReassignModal(a); setSelectedVolId(''); }}
                    className="btn btn-primary btn-sm flex-shrink-0"
                  >
                    Reassign Volunteer
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      <Modal isOpen={!!reassignModal} onClose={() => setReassignModal(null)} title="Reassign Delivery Task" size="sm">
        {reassignModal && (
          <form onSubmit={handleReassign} className="space-y-4">
            <div className="p-3 bg-orange-50 rounded-xl text-sm text-orange-900">
              Reassigning <strong>{reassignModal.donationId?.title}</strong> from {reassignModal.volunteerId?.name}. A fresh pickup QR token will be issued.
            </div>
            <div className="form-group">
              <label className="label">Select Verified Volunteer *</label>
              <select className="input" required value={selectedVolId} onChange={e => setSelectedVolId(e.target.value)}>
                <option value="">Choose a volunteer...</option>
                {volunteers
                  .filter(v => v._id !== reassignModal.volunteerId?._id)
                  .map(v => (
                    <option key={v._id} value={v._id}>
                      {v.name} ({v.volunteerProfile?.transportType || 'volunteer'}{v.volunteerProfile?.serviceArea ? ` · ${v.volunteerProfile.serviceArea}` : ''})
                    </option>
                  ))}
              </select>
            </div>
            <div className="flex gap-3">
              <button type="button" className="btn btn-secondary flex-1" onClick={() => setReassignModal(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary flex-1" disabled={submitting || !selectedVolId}>
                {submitting ? 'Reassigning...' : 'Confirm Reassignment'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

export const AdminPayoutsPage = () => {
  const [tab, setTab] = useState('payouts');
  const [payouts, setPayouts] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [actionModal, setActionModal] = useState(null); // { type: 'reject' | 'hold' | 'mark_paid', payment }
  const [actionInput, setActionInput] = useState('');
  const [actionNote, setActionNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Payment config state
  const [config, setConfig] = useState(null);
  const [savingConfig, setSavingConfig] = useState(false);

  // Achievements & points adjustment state
  const [achievements, setAchievements] = useState([]);
  const [volunteers, setVolunteers] = useState([]);
  const [pointsForm, setPointsForm] = useState({ volunteerId: '', points: '', reason: '' });
  const [adjustingPts, setAdjustingPts] = useState(false);

  const fetchPayouts = () => {
    setLoading(true);
    adminApi.getPayouts({ page, limit: 20, status: statusFilter || undefined })
      .then(({ data }) => {
        setPayouts(data.payments || []);
        setPages(data.pages || 1);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (tab === 'payouts') fetchPayouts();
  }, [tab, page, statusFilter]);

  useEffect(() => {
    if (tab === 'config') {
      adminApi.getPaymentConfig().then(({ data }) => setConfig(data.config)).catch(() => {});
    } else if (tab === 'rewards') {
      Promise.all([
        adminApi.getAchievements(),
        adminApi.getUsers({ role: 'volunteer', limit: 100 }),
      ]).then(([achRes, volRes]) => {
        setAchievements(achRes.data.achievements || []);
        setVolunteers(volRes.data.users || []);
      }).catch(() => {});
    }
  }, [tab]);

  const handleApprove = async (paymentId) => {
    try {
      await adminApi.approvePayout(paymentId);
      toast.success('Payout approved');
      fetchPayouts();
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  const handleActionSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (actionModal.type === 'reject') {
        await adminApi.rejectPayout(actionModal.payment._id, actionInput.trim());
        toast.success('Payout rejected');
      } else if (actionModal.type === 'hold') {
        await adminApi.holdPayout(actionModal.payment._id, actionInput.trim());
        toast.success('Payout placed on hold');
      } else if (actionModal.type === 'mark_paid') {
        await adminApi.markPayoutPaid(actionModal.payment._id, { paymentRef: actionInput.trim(), note: actionNote.trim() || undefined });
        toast.success('Payment marked as paid');
      }
      setActionModal(null);
      setActionInput('');
      setActionNote('');
      fetchPayouts();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSubmitting(false); }
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const { data } = await adminApi.updatePaymentConfig(config);
      setConfig(data.config);
      toast.success('Payment & points rates updated');
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSavingConfig(false); }
  };

  const handleAdjustPoints = async (e) => {
    e.preventDefault();
    setAdjustingPts(true);
    try {
      await adminApi.adjustPoints(pointsForm.volunteerId, {
        points: parseInt(pointsForm.points, 10),
        reason: pointsForm.reason.trim(),
        description: pointsForm.reason.trim(),
      });
      toast.success('Volunteer points adjusted');
      setPointsForm({ volunteerId: '', points: '', reason: '' });
      const volRes = await adminApi.getUsers({ role: 'volunteer', limit: 100 });
      setVolunteers(volRes.data.users || []);
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setAdjustingPts(false); }
  };

  const toggleAchievement = async (ach) => {
    try {
      const { data } = await adminApi.updateAchievement(ach._id, { isActive: !ach.isActive });
      setAchievements(prev => prev.map(a => a._id === ach._id ? data.achievement : a));
      toast.success(`Achievement ${data.achievement.isActive ? 'enabled' : 'disabled'}`);
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Payouts &amp; Rewards Management</h1>
        <p className="page-subtitle">Review volunteer payout requests, configure delivery rates, and manage impact rewards</p>
      </div>

      <div className="flex gap-2 mb-6 flex-wrap">
        <button onClick={() => setTab('payouts')} className={`btn btn-sm flex items-center gap-1 ${tab === 'payouts' ? 'btn-primary' : 'btn-secondary'}`}>
          <Wallet className="w-4 h-4" /> Payout Requests
        </button>
        <button onClick={() => setTab('config')} className={`btn btn-sm flex items-center gap-1 ${tab === 'config' ? 'btn-primary' : 'btn-secondary'}`}>
          <Sliders className="w-4 h-4" /> Rates &amp; Points Config
        </button>
        <button onClick={() => setTab('rewards')} className={`btn btn-sm flex items-center gap-1 ${tab === 'rewards' ? 'btn-primary' : 'btn-secondary'}`}>
          <Award className="w-4 h-4" /> Achievements &amp; Adjustments
        </button>
      </div>

      {tab === 'payouts' && (
        <>
          <div className="flex gap-2 mb-4 flex-wrap">
            {['', 'payout_requested', 'approved', 'paid', 'on_hold', 'rejected', 'available'].map(s => (
              <button key={s} onClick={() => { setStatusFilter(s); setPage(1); }}
                className={`btn btn-sm ${statusFilter === s ? 'btn-primary' : 'btn-secondary'}`}>
                {s ? s.replace(/_/g, ' ') : 'All'}
              </button>
            ))}
          </div>

          {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
            payouts.length === 0 ? (
              <EmptyState icon={Wallet} title="No payment records found" description="Completed volunteer deliveries will appear here." />
            ) : (
              <div className="space-y-3">
                {payouts.map(p => (
                  <div key={p._id} className="card">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div>
                        <p className="font-semibold text-gray-900">{p.volunteerId?.name || 'Volunteer'} <span className="text-xs font-normal text-gray-400">({p.volunteerId?.email})</span></p>
                        <p className="text-xs text-gray-500 mt-0.5">Donation: {p.donationId?.title || '—'} · {formatDateTime(p.createdAt)}</p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Method: <span className="uppercase font-medium">{p.payoutMethod}</span>
                          {p.payoutDetails ? ` · Handle: ${p.payoutDetails}` : ''}
                          {p.paymentRef ? ` · Ref: ${p.paymentRef}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-xl font-bold text-forest-700">₹{p.totalAmount}</span>
                        <StatusBadge status={p.status} />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 mt-3">
                      {['payout_requested', 'on_hold'].includes(p.status) && (
                        <button onClick={() => handleApprove(p._id)} className="btn btn-primary btn-sm">Approve</button>
                      )}
                      {p.status === 'approved' && (
                        <button onClick={() => { setActionModal({ type: 'mark_paid', payment: p }); setActionInput(''); setActionNote(''); }} className="btn btn-primary btn-sm">
                          Mark Paid
                        </button>
                      )}
                      {['payout_requested', 'approved', 'on_hold'].includes(p.status) && (
                        <button onClick={() => { setActionModal({ type: 'reject', payment: p }); setActionInput(''); }} className="btn btn-danger btn-sm">
                          Reject
                        </button>
                      )}
                      {['available', 'payout_requested', 'approved'].includes(p.status) && (
                        <button onClick={() => { setActionModal({ type: 'hold', payment: p }); setActionInput(''); }} className="btn btn-secondary btn-sm">
                          Put On Hold
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                <Pagination page={page} pages={pages} onPage={setPage} />
              </div>
            )
          )}
        </>
      )}

      {tab === 'config' && config && (
        <form onSubmit={handleSaveConfig} className="card max-w-2xl space-y-6">
          <div>
            <h3 className="font-semibold text-gray-900 mb-3">Delivery Payment Rates (₹)</h3>
            <div className="grid sm:grid-cols-2 gap-4">
              {[
                ['baseAmount', 'Base Delivery Fee (₹)'],
                ['ratePerKm', 'Distance Rate (₹/km)'],
                ['ratePerHour', 'Time Rate (₹/hour)'],
                ['maxHandling', 'Max Handling Allowance (₹)'],
                ['maxUrgencyBonus', 'Max Urgency Bonus (₹)'],
              ].map(([key, label]) => (
                <div key={key} className="form-group">
                  <label className="label">{label}</label>
                  <input className="input" type="number" min="0" step="0.5" value={config[key] ?? 0}
                    onChange={e => setConfig(p => ({ ...p, [key]: e.target.value }))} />
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-gray-100 pt-4">
            <h3 className="font-semibold text-gray-900 mb-3">Impact Points Configuration</h3>
            <div className="grid sm:grid-cols-2 gap-4">
              {[
                ['pointsDelivery', 'Base Delivery Points'],
                ['pointsOnTime', 'On-Time Pickup Bonus'],
                ['pointsAccurateQty', 'Accurate Quantity Bonus'],
                ['pointsSafeHandling', 'Safe Handling Bonus'],
                ['pointsUrgent', 'Urgent Delivery Bonus'],
              ].map(([key, label]) => (
                <div key={key} className="form-group">
                  <label className="label">{label}</label>
                  <input className="input" type="number" min="0" step="1" value={config[key] ?? 0}
                    onChange={e => setConfig(p => ({ ...p, [key]: e.target.value }))} />
                </div>
              ))}
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={savingConfig}>
            {savingConfig ? 'Saving...' : 'Save Configuration'}
          </button>
        </form>
      )}

      {tab === 'rewards' && (
        <div className="space-y-6">
          <form onSubmit={handleAdjustPoints} className="card max-w-2xl space-y-4">
            <h3 className="font-semibold text-gray-900">Manual Volunteer Points Adjustment</h3>
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="form-group">
                <label className="label">Volunteer *</label>
                <select className="input" required value={pointsForm.volunteerId} onChange={e => setPointsForm(p => ({ ...p, volunteerId: e.target.value }))}>
                  <option value="">Select volunteer...</option>
                  {volunteers.map(v => <option key={v._id} value={v._id}>{v.name} ({v.impactScore || 0} pts)</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="label">Points (+ or -) *</label>
                <input className="input" type="number" required value={pointsForm.points} onChange={e => setPointsForm(p => ({ ...p, points: e.target.value }))} placeholder="e.g. 25 or -10" />
              </div>
            </div>
            <div className="form-group">
              <label className="label">Reason *</label>
              <input className="input" required value={pointsForm.reason} onChange={e => setPointsForm(p => ({ ...p, reason: e.target.value }))} placeholder="e.g. Bonus for community event support" />
            </div>
            <button type="submit" className="btn btn-primary" disabled={adjustingPts}>
              {adjustingPts ? 'Applying...' : 'Apply Points Adjustment'}
            </button>
          </form>

          <div className="card">
            <h3 className="font-semibold text-gray-900 mb-4">Achievements ({achievements.length})</h3>
            <div className="table-wrapper">
              <table className="table">
                <thead><tr><th>Badge</th><th>Condition</th><th>Bonus Pts</th><th>Certificate</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {achievements.map(a => (
                    <tr key={a._id}>
                      <td className="font-medium">{a.icon} {a.title}</td>
                      <td className="text-xs text-gray-500">{a.condition?.type} ≥ {a.condition?.threshold}</td>
                      <td>+{a.pointsReward}</td>
                      <td>{a.isCertificate ? 'Yes' : 'No'}</td>
                      <td><span className={a.isActive ? 'badge badge-green' : 'badge badge-gray'}>{a.isActive ? 'Active' : 'Inactive'}</span></td>
                      <td>
                        <button onClick={() => toggleAchievement(a)} className="text-xs text-forest-700 hover:underline">
                          {a.isActive ? 'Disable' : 'Enable'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <Modal
        isOpen={!!actionModal}
        onClose={() => setActionModal(null)}
        title={actionModal?.type === 'mark_paid' ? 'Confirm Payment Sent' : actionModal?.type === 'reject' ? 'Reject Payout' : 'Put Payment On Hold'}
        size="sm"
      >
        {actionModal && (
          <form onSubmit={handleActionSubmit} className="space-y-4">
            <p className="text-sm text-gray-600">
              {actionModal.payment.volunteerId?.name} — <strong>₹{actionModal.payment.totalAmount}</strong>
            </p>
            <div className="form-group">
              <label className="label">
                {actionModal.type === 'mark_paid' ? 'Transaction Reference (UPI / Bank Ref) *' : 'Reason *'}
              </label>
              <input
                className="input"
                required
                value={actionInput}
                onChange={e => setActionInput(e.target.value)}
                placeholder={actionModal.type === 'mark_paid' ? 'e.g. UTR1234567890' : 'Enter reason...'}
              />
            </div>
            {actionModal.type === 'mark_paid' && (
              <div className="form-group">
                <label className="label">Note (optional)</label>
                <input className="input" value={actionNote} onChange={e => setActionNote(e.target.value)} placeholder="Optional payment note" />
              </div>
            )}
            <div className="flex gap-3">
              <button type="button" className="btn btn-secondary flex-1" onClick={() => setActionModal(null)}>Cancel</button>
              <button type="submit" className={`btn flex-1 ${actionModal.type === 'reject' ? 'btn-danger' : 'btn-primary'}`} disabled={submitting}>
                {submitting ? 'Saving...' : 'Confirm'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
