import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { donationApi, claimApi, requirementApi, matchingApi, authApi, volunteerApi } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../i18n/translations';
import { Search, ClipboardList, Star, Package, CheckCircle, Clock, AlertTriangle, Plus, MapPin, LocateFixed, Navigation, Wallet, Copy, Smartphone } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Spinner, EmptyState, Pagination, Modal, StatusBadge } from '../../components/ui';
import DonationCard from '../../components/ui/DonationCard';
import TrackingMap from '../../components/ui/TrackingMap';
import { STATUS_COLORS, STATUS_LABELS, CATEGORY_LABELS, CATEGORY_ICONS, formatDateTime, getErrorMessage } from '../../utils/helpers';
import toast from 'react-hot-toast';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({ iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png', iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png', shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png' });

const LocationPicker = ({ coords, onChange }) => {
  const map = useMap();
  useEffect(() => {
    if (coords?.length === 2) map.setView([coords[1], coords[0]], map.getZoom());
  }, [coords?.[0], coords?.[1], map]);
  useMapEvents({ click(e) { onChange([e.latlng.lng, e.latlng.lat]); } });
  return coords ? <Marker position={[coords[1], coords[0]]} /> : null;
};

export const NgoDashboard = () => {
  const { user, lang } = useAuth();
  const { t } = useTranslation(lang);
  const [stats, setStats] = useState({ pending: 0, approved: 0, completed: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    claimApi.myClaims({ limit: 100 }).then(({ data }) => {
      const claims = data.claims;
      setStats({
        pending: claims.filter(c => c.status === 'pending').length,
        approved: claims.filter(c => c.status === 'approved').length,
        completed: claims.filter(c => c.status === 'completed').length,
      });
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const isVerified = user?.orgProfile?.verificationStatus === 'approved';

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">{t('ngo.welcome')}, {user?.name} 👋</h1>
        <p className="page-subtitle">{t('ngo.welcomeSub')}</p>
      </div>

      {!isVerified && (
        <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-amber-800">{t('ngo.verificationPending')}</p>
            <p className="text-sm text-amber-700 mt-1">{t('ngo.verificationPendingSub')}</p>
          </div>
        </div>
      )}

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-8">
          {[
            { icon: Clock, label: t('ngo.pendingClaims'), value: stats.pending, color: 'bg-yellow-100 text-yellow-600' },
            { icon: CheckCircle, label: t('ngo.activeClaims'), value: stats.approved, color: 'bg-blue-100 text-blue-600' },
            { icon: Star, label: t('common.completed'), value: stats.completed, color: 'bg-forest-100 text-forest-600' },
          ].map(({ icon: Icon, label, value, color }) => (
            <div key={label} className="stat-card">
              <div className={`stat-icon ${color}`}><Icon className="w-6 h-6" /></div>
              <div><div className="stat-value">{value}</div><div className="stat-label">{label}</div></div>
            </div>
          ))}
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        <Link to="/ngo/browse" className="card-hover flex items-center gap-4 cursor-pointer">
          <div className="w-12 h-12 bg-forest-100 rounded-xl flex items-center justify-center"><Search className="w-6 h-6 text-forest-700" /></div>
          <div><p className="font-semibold">{t('ngo.browseFood')}</p><p className="text-sm text-gray-500">{t('ngo.browseSub')}</p></div>
        </Link>
        <Link to="/ngo/matches" className="card-hover flex items-center gap-4 cursor-pointer">
          <div className="w-12 h-12 bg-amber-100 rounded-xl flex items-center justify-center"><Star className="w-6 h-6 text-amber-600" /></div>
          <div><p className="font-semibold">{t('ngo.smartMatches')}</p><p className="text-sm text-gray-500">{t('ngo.smartMatchesSub')}</p></div>
        </Link>
        <Link to="/ngo/claims" className="card-hover flex items-center gap-4 cursor-pointer">
          <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center"><ClipboardList className="w-6 h-6 text-blue-600" /></div>
          <div><p className="font-semibold">{t('ngo.myClaims')}</p><p className="text-sm text-gray-500">{t('ngo.myClaimsSub')}</p></div>
        </Link>
        <Link to="/ngo/requirements" className="card-hover flex items-center gap-4 cursor-pointer">
          <div className="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center"><Package className="w-6 h-6 text-purple-600" /></div>
          <div><p className="font-semibold">{t('ngo.foodRequirements')}</p><p className="text-sm text-gray-500">{t('ngo.foodRequirementsSub')}</p></div>
        </Link>
        <Link to="/ngo/payouts" className="card-hover flex items-center gap-4 cursor-pointer">
          <div className="w-12 h-12 bg-emerald-100 rounded-xl flex items-center justify-center"><Wallet className="w-6 h-6 text-emerald-700" /></div>
          <div><p className="font-semibold">Volunteer Payouts</p><p className="text-sm text-gray-500">Pay volunteers for admin-approved deliveries</p></div>
        </Link>
      </div>
    </div>
  );
};

export const NgoBrowsePage = () => {
  const { user } = useAuth();
  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [filters, setFilters] = useState({ category: '', vegetarian: '', search: '' });
  const [claimModal, setClaimModal] = useState(null);
  const [claimForm, setClaimForm] = useState({ requestedQuantity: '', message: '', deliveryType: 'volunteer', dropAddress: '' });
  const [claimLoading, setClaimLoading] = useState(false);

  const isVerified = user?.orgProfile?.verificationStatus === 'approved';
  const ngoLng = user?.location?.coordinates?.[0];
  const ngoLat = user?.location?.coordinates?.[1];
  const ngoCoords = (ngoLng !== undefined && ngoLat !== undefined && (ngoLng !== 0 || ngoLat !== 0))
    ? [ngoLng, ngoLat] : null;

  const fetch = async () => {
    setLoading(true);
    try {
      const params = { page, limit: 12, status: 'available', ...filters };
      if (ngoCoords) { params.lat = ngoCoords[1]; params.lng = ngoCoords[0]; params.radius = 20; }
      const { data } = await donationApi.list(params);
      setDonations(data.donations);
      setPages(data.pages);
    } catch (err) { toast.error(getErrorMessage(err)); } finally { setLoading(false); }
  };

  useEffect(() => { fetch(); }, [page, filters, ngoLng, ngoLat]);

  const handleClaim = async () => {
    setClaimLoading(true);
    try {
      await claimApi.create({ donationId: claimModal._id, requestedQuantity: parseFloat(claimForm.requestedQuantity), message: claimForm.message, deliveryType: claimForm.deliveryType, dropAddress: claimForm.dropAddress, needsVolunteer: claimForm.deliveryType === 'volunteer' });
      toast.success('Claim submitted successfully!');
      setClaimModal(null);
      setClaimForm({ requestedQuantity: '', message: '', deliveryType: 'volunteer', dropAddress: '' });
      fetch();
    } catch (err) {
      toast.error(getErrorMessage(err));
      fetch();
    }
    finally { setClaimLoading(false); }
  };

  const CATEGORIES = ['', 'cooked_meals', 'bakery', 'fruits', 'vegetables', 'packaged', 'beverages', 'other'];

  return (
    <div>
      <div className="page-header flex items-start justify-between">
        <div>
          <h1 className="page-title">Browse Available Food</h1>
          <p className="page-subtitle">
            {ngoCoords ? `📍 Showing donations within 20 km of your location` : 'Set your location in your profile to see nearby donations'}
          </p>
        </div>
        {!ngoCoords && (
          <Link to="/ngo/profile" className="btn btn-secondary btn-sm flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5" /> Set My Location
          </Link>
        )}
      </div>

      {!isVerified && (
        <div className="mb-4 p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-amber-800">
            Your organization is awaiting admin verification ({user?.orgProfile?.verificationStatus || 'pending'}). You can browse available food, but claiming requires admin approval.
          </p>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-6">
        <input className="input w-48" placeholder="Search..." value={filters.search} onChange={e => { setPage(1); setFilters(p => ({ ...p, search: e.target.value })); }} />
        <select className="input w-40" value={filters.category} onChange={e => { setPage(1); setFilters(p => ({ ...p, category: e.target.value })); }}>
          {CATEGORIES.map(c => <option key={c} value={c}>{c ? `${CATEGORY_ICONS[c]} ${CATEGORY_LABELS[c]}` : 'All Categories'}</option>)}
        </select>
        <select className="input w-40" value={filters.vegetarian} onChange={e => { setPage(1); setFilters(p => ({ ...p, vegetarian: e.target.value })); }}>
          <option value="">All Types</option>
          <option value="true">🌿 Vegetarian Only</option>
        </select>
      </div>

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        <>
          {donations.length === 0 ? (
            <EmptyState icon={Package} title="No donations available" description="Check back later or adjust your filters." />
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {donations.map(d => (
                <DonationCard key={d._id} donation={d} actions={
                  <button
                    disabled={!isVerified}
                    title={!isVerified ? 'Admin verification required to claim donations' : undefined}
                    onClick={() => {
                      const avail = ['available', 'claim_requested'].includes(d.status)
                        ? d.quantity
                        : Math.max(0.1, d.quantity - (d.claimedQuantity || 0));
                      setClaimModal(d);
                      setClaimForm(p => ({ ...p, requestedQuantity: avail }));
                    }}
                    className="btn btn-primary btn-sm flex-1"
                  >
                    Claim
                  </button>
                } />
              ))}
            </div>
          )}
          <Pagination page={page} pages={pages} onPage={setPage} />
        </>
      )}

      <Modal isOpen={!!claimModal} onClose={() => setClaimModal(null)} title="Request Donation" size="md">
        {claimModal && (
          <div className="space-y-4">
            <div className="p-3 bg-forest-50 rounded-xl">
              <p className="font-medium text-forest-800">{claimModal.title}</p>
              <p className="text-sm text-gray-500">Available: {claimModal.quantity} {claimModal.quantityUnit}</p>
            </div>
            <div className="form-group">
              <label className="label">Quantity Needed *</label>
              <input className="input" type="number" min="0.1" max={claimModal.quantity} step="0.1" value={claimForm.requestedQuantity} onChange={e => setClaimForm(p => ({ ...p, requestedQuantity: e.target.value }))} />
            </div>
            <div className="form-group">
              <label className="label">Message to Donor</label>
              <textarea className="input" rows={3} value={claimForm.message} onChange={e => setClaimForm(p => ({ ...p, message: e.target.value }))} placeholder="Briefly explain how you'll use this food..." />
            </div>
            <div className="form-group">
              <label className="label">Delivery Method *</label>
              <div className="grid grid-cols-3 gap-2">
                {[['volunteer', '🚴', 'Need Volunteer'], ['self_pickup', '🏃', 'Self Pickup'], ['direct_drop', '📍', 'Direct Drop']].map(([val, icon, label]) => (
                  <button key={val} type="button" onClick={() => setClaimForm(p => ({ ...p, deliveryType: val, dropAddress: '' }))}
                    className={`p-2 rounded-xl border-2 text-center text-xs font-medium transition-all ${claimForm.deliveryType === val ? 'border-forest-500 bg-forest-50 text-forest-700' : 'border-gray-200 hover:border-gray-300'}`}>
                    <div className="text-lg mb-0.5">{icon}</div>{label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-gray-400 mt-1">
                {claimForm.deliveryType === 'volunteer' && 'A volunteer will pick up from donor and deliver to your NGO.'}
                {claimForm.deliveryType === 'self_pickup' && 'Your team will collect directly from the donor.'}
                {claimForm.deliveryType === 'direct_drop' && 'Donor or volunteer drops food directly to a location you specify.'}
              </p>
            </div>
            {claimForm.deliveryType === 'direct_drop' && (
              <div className="form-group">
                <label className="label">Drop-off Address *</label>
                <input className="input" value={claimForm.dropAddress} onChange={e => setClaimForm(p => ({ ...p, dropAddress: e.target.value }))} placeholder="e.g. Community Hall, 12 Main St, Bengaluru" />
              </div>
            )}
            <div className="flex gap-3">
              <button className="btn btn-secondary flex-1" onClick={() => setClaimModal(null)}>Cancel</button>
              <button className="btn btn-primary flex-1" onClick={handleClaim} disabled={claimLoading || !claimForm.requestedQuantity || (claimForm.deliveryType === 'direct_drop' && !claimForm.dropAddress)}>
                {claimLoading ? 'Submitting...' : 'Submit Claim'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export const NgoClaimsPage = () => {
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [deliveryModal, setDeliveryModal] = useState(null);
  const [trackModal, setTrackModal] = useState(null);
  const [trackData, setTrackData] = useState(null);
  const trackInterval = useRef(null);

  const fetchClaims = (silent = false) => {
    if (!silent) setLoading(true);
    claimApi.myClaims({ page, limit: 10 }).then(({ data }) => {
      setClaims(data.claims);
      setPages(data.pages);
    }).catch(() => {}).finally(() => { if (!silent) setLoading(false); });
  };

  useEffect(() => { fetchClaims(); }, [page]);

  // Auto-refresh active claims every 15s so the 6-digit delivery code appears automatically once donor confirms pickup
  useEffect(() => {
    const hasInFlight = claims.some(c =>
      c.status === 'approved' && !['completed', 'cancelled', 'expired'].includes(c.donationId?.status)
    );
    if (!hasInFlight) return;
    const timer = setInterval(() => fetchClaims(true), 15000);
    return () => clearInterval(timer);
  }, [claims, page]);

  useEffect(() => () => clearInterval(trackInterval.current), []);

  const openTrack = async (claim) => {
    setTrackData(null);
    let assignmentId = claim.assignmentId;
    if (!assignmentId) {
      try {
        const { data } = await volunteerApi.getAssignmentByClaim(claim._id);
        assignmentId = data.assignment?._id;
      } catch (err) {
        toast.error(getErrorMessage(err));
        return;
      }
    }
    if (!assignmentId) {
      toast.error('No volunteer assignment found yet');
      return;
    }
    setTrackModal(assignmentId);
    const poll = async () => {
      try { const { data } = await volunteerApi.track(assignmentId); setTrackData(data); } catch {}
    };
    poll();
    clearInterval(trackInterval.current);
    trackInterval.current = setInterval(poll, 15000);
  };

  const closeTrack = () => {
    clearInterval(trackInterval.current);
    setTrackModal(null);
    setTrackData(null);
  };

  const handleCancel = async (claimId) => {
    try {
      await claimApi.cancel(claimId);
      toast.success('Claim cancelled');
      setClaims(prev => prev.map(c => c._id === claimId ? { ...c, status: 'cancelled' } : c));
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  const handleCompleteDirect = async (claimId) => {
    try {
      await claimApi.complete(claimId);
      toast.success('Receipt confirmed! Donation marked completed.');
      fetchClaims();
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  const volunteerActiveStatuses = ['volunteer_assigned', 'pickup_in_progress', 'picked_up', 'delayed'];

  return (
    <div>
      <div className="page-header flex items-center justify-between">
        <h1 className="page-title">My Claims</h1>
        <button type="button" onClick={() => fetchClaims()} className="btn btn-secondary btn-sm">Refresh</button>
      </div>
      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        <>
          {claims.length === 0 ? (
            <EmptyState icon={ClipboardList} title="No claims yet" description="Browse available donations and submit a claim." action={<Link to="/ngo/browse" className="btn btn-primary btn-sm">Browse Food</Link>} />
          ) : (
            <div className="card p-0">
              <div className="table-wrapper">
                <table className="table">
                  <thead><tr><th>Donation</th><th>Quantity</th><th>Status</th><th>Submitted</th><th>Actions</th></tr></thead>
                  <tbody>
                    {claims.map(c => {
                      const donationStatus = c.donationId?.status;
                      const volunteerAssigned = volunteerActiveStatuses.includes(donationStatus) || ['assigned', 'accepted', 'pickup_in_progress', 'picked_up', 'in_transit', 'delayed'].includes(c.assignmentStatus);
                      const hasDeliveryCode = Boolean(c.deliveryCode);
                      return (
                        <tr key={c._id}>
                          <td><Link to={`/donations/${c.donationId?._id}`} className="font-medium text-forest-700 hover:underline">{c.donationId?.title || 'Donation'}</Link></td>
                          <td>{c.requestedQuantity} {c.donationId?.quantityUnit}</td>
                          <td>
                            <span className={STATUS_COLORS[c.status] || 'badge-gray'}>{STATUS_LABELS[c.status] || c.status}</span>
                            {volunteerAssigned && <span className="ml-2 text-xs text-blue-600">🚴 Volunteer en route</span>}
                            {donationStatus === 'delayed' && <span className="ml-2 badge badge-orange">Delayed</span>}
                          </td>
                          <td className="text-xs">{formatDateTime(c.createdAt)}</td>
                          <td>
                            <div className="flex gap-2 items-center flex-wrap">
                              {volunteerAssigned && (c.assignmentId || c.donationId?.assignedVolunteer) && (
                                <button onClick={() => openTrack(c)}
                                  className="btn btn-secondary btn-sm flex items-center gap-1">
                                  <Navigation className="w-3 h-3" /> Track
                                </button>
                              )}
                              {hasDeliveryCode && (
                                <button onClick={() => setDeliveryModal(c)} className="btn btn-primary btn-sm font-mono">
                                  Delivery Code: {c.deliveryCode}
                                </button>
                              )}
                              {!hasDeliveryCode && volunteerAssigned && c.status === 'approved' && !c.pickupVerifiedAt && (
                                <span className="text-xs text-gray-400">Code unlocks after donor pickup</span>
                              )}
                              {c.status === 'approved' && ['self_pickup', 'direct_drop'].includes(c.deliveryType) && donationStatus === 'claimed' && (
                                <button onClick={() => handleCompleteDirect(c._id)} className="btn btn-primary btn-sm">
                                  Confirm Receipt
                                </button>
                              )}
                              {['pending', 'approved'].includes(c.status) && !volunteerAssigned && (
                                <button onClick={() => handleCancel(c._id)} className="text-xs text-red-500 hover:underline">Cancel</button>
                              )}
                              {volunteerAssigned && !hasDeliveryCode && (
                                <span className="text-xs text-gray-400">Cannot cancel — volunteer assigned</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <Pagination page={page} pages={pages} onPage={setPage} />
        </>
      )}

      {/* Delivery Code Modal — NGO gives 6-digit code to volunteer on arrival */}
      <Modal isOpen={!!deliveryModal} onClose={() => setDeliveryModal(null)} title="Delivery Confirmation Code" size="sm">
        {deliveryModal && (
          <div className="space-y-4 text-center">
            <p className="text-sm text-gray-600">The volunteer has picked up the food and is at your location. Share this 6-digit code with them to confirm delivery.</p>
            <div className="p-6 bg-forest-50 rounded-2xl">
              <p className="text-4xl font-bold font-mono tracking-widest text-forest-700">
                {deliveryModal.deliveryCode || '——'}
              </p>
            </div>
            <p className="text-xs text-gray-400">Only share this code when the volunteer is physically present with the food.</p>
            <button className="btn btn-secondary w-full" onClick={() => setDeliveryModal(null)}>Close</button>
          </div>
        )}
      </Modal>

      {/* Live Tracking Modal */}
      <Modal isOpen={!!trackModal} onClose={closeTrack} title="Live Volunteer Tracking" size="lg">
        <div className="space-y-3">
          {!trackData ? (
            <div className="flex justify-center py-8"><Spinner /></div>
          ) : (
            <>
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">🚴 {trackData.volunteerName}</span>
                <span className="text-gray-400">Updated {trackData.locationUpdatedAt ? new Date(trackData.locationUpdatedAt).toLocaleTimeString() : '—'}</span>
              </div>
              {trackData.volunteerLocation ? (
                <TrackingMap
                  volunteer={[trackData.volunteerLocation.lat, trackData.volunteerLocation.lng]}
                  pickup={trackData.pickupCoords ? [trackData.pickupCoords[1], trackData.pickupCoords[0]] : null}
                  ngo={trackData.ngoCoords ? [trackData.ngoCoords[1], trackData.ngoCoords[0]] : null}
                  volunteerName={trackData.volunteerName}
                  status={trackData.status}
                />
              ) : (
                <div className="p-6 text-center text-gray-400 bg-gray-50 rounded-xl">
                  Volunteer hasn’t shared location yet. Location updates every 15 seconds once they start moving.
                </div>
              )}
              <p className="text-xs text-gray-400">🔵 Volunteer &nbsp; 🟢 Pickup &nbsp; 🔴 Your NGO &nbsp; — Auto-refreshes every 15s</p>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
};

export const NgoRequirementsPage = () => {
  const [requirements, setRequirements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: '', categories: [], quantityNeeded: '', quantityUnit: 'kg', urgency: 'medium', notes: '', isVegetarianOnly: false });

  const fetch = () => {
    requirementApi.list().then(({ data }) => setRequirements(data.requirements)).catch(() => {}).finally(() => setLoading(false));
  };

  useEffect(() => { fetch(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await requirementApi.create(form);
      toast.success('Requirement posted');
      setShowForm(false);
      setForm({ title: '', categories: [], quantityNeeded: '', quantityUnit: 'kg', urgency: 'medium', notes: '', isVegetarianOnly: false });
      fetch();
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  const toggleCategory = (cat) => setForm(p => ({
    ...p, categories: p.categories.includes(cat) ? p.categories.filter(c => c !== cat) : [...p.categories, cat]
  }));

  const CATS = ['cooked_meals', 'bakery', 'fruits', 'vegetables', 'packaged', 'beverages', 'other'];

  return (
    <div>
      <div className="page-header flex items-center justify-between">
        <h1 className="page-title">Food Requirements</h1>
        <button onClick={() => setShowForm(true)} className="btn btn-primary btn-sm"><Plus className="w-4 h-4" /> Add Requirement</button>
      </div>

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        requirements.length === 0 ? (
          <EmptyState icon={Package} title="No requirements posted" description="Post what food your organization needs." action={<button onClick={() => setShowForm(true)} className="btn btn-primary btn-sm">Add Requirement</button>} />
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {requirements.map(r => (
              <div key={r._id} className="card">
                <div className="flex items-start justify-between mb-2">
                  <h3 className="font-semibold text-gray-900">{r.title}</h3>
                  <span className={`badge ${r.urgency === 'critical' ? 'badge-red' : r.urgency === 'high' ? 'badge-orange' : r.urgency === 'medium' ? 'badge-yellow' : 'badge-gray'}`}>{r.urgency}</span>
                </div>
                <p className="text-sm text-gray-500 mb-3">{r.quantityNeeded} {r.quantityUnit} needed</p>
                <div className="flex flex-wrap gap-1">
                  {r.categories?.map(c => <span key={c} className="text-xs bg-forest-50 text-forest-700 px-2 py-0.5 rounded-full">{CATEGORY_ICONS[c]} {c}</span>)}
                </div>
                <div className="mt-3 flex gap-2">
                  <button onClick={async () => { await requirementApi.update(r._id, { isActive: !r.isActive }); fetch(); }} className="btn btn-secondary btn-sm">
                    {r.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                  <button onClick={async () => { await requirementApi.delete(r._id); fetch(); }} className="btn btn-danger btn-sm">Delete</button>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      <Modal isOpen={showForm} onClose={() => setShowForm(false)} title="Post Food Requirement">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="form-group">
            <label className="label">Title *</label>
            <input className="input" required value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} placeholder="e.g. Daily meals for 50 residents" />
          </div>
          <div className="form-group">
            <label className="label">Food Categories Needed</label>
            <div className="flex flex-wrap gap-2">
              {CATS.map(c => (
                <button key={c} type="button" onClick={() => toggleCategory(c)}
                  className={`text-xs px-3 py-1.5 rounded-full border transition-all ${form.categories.includes(c) ? 'bg-forest-600 text-white border-forest-600' : 'border-gray-300 text-gray-600 hover:border-forest-400'}`}>
                  {CATEGORY_ICONS[c]} {c.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="label">Quantity Needed *</label>
              <input className="input" type="number" min="1" required value={form.quantityNeeded} onChange={e => setForm(p => ({ ...p, quantityNeeded: e.target.value }))} />
            </div>
            <div className="form-group">
              <label className="label">Urgency</label>
              <select className="input" value={form.urgency} onChange={e => setForm(p => ({ ...p, urgency: e.target.value }))}>
                {['low', 'medium', 'high', 'critical'].map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={form.isVegetarianOnly} onChange={e => setForm(p => ({ ...p, isVegetarianOnly: e.target.checked }))} className="w-4 h-4 text-forest-600 rounded" />
            <span className="text-sm">Vegetarian only</span>
          </label>
          <div className="flex gap-3">
            <button type="button" className="btn btn-secondary flex-1" onClick={() => setShowForm(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary flex-1">Post Requirement</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export const NgoMatchesPage = () => {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [requirements, setRequirements] = useState([]);
  const [selectedReq, setSelectedReq] = useState('');

  useEffect(() => {
    requirementApi.list().then(({ data }) => setRequirements(data.requirements)).catch(() => {});
  }, []);

  const { user } = useAuth();
  const ngoLng = user?.location?.coordinates?.[0];
  const ngoLat = user?.location?.coordinates?.[1];
  const ngoCoords = (ngoLng !== undefined && ngoLat !== undefined && (ngoLng !== 0 || ngoLat !== 0))
    ? [ngoLng, ngoLat] : null;

  useEffect(() => {
    setLoading(true);
    const params = { requirementId: selectedReq || undefined, radius: 20 };
    if (ngoCoords) { params.lat = ngoCoords[1]; params.lng = ngoCoords[0]; }
    matchingApi.forNgo(params).then(({ data }) => {
      setMatches(data.matches);
    }).catch(() => {}).finally(() => setLoading(false));
  }, [selectedReq, ngoLng, ngoLat]);

  return (
    <div>
      <div className="page-header flex items-start justify-between">
        <div>
          <h1 className="page-title">Smart Matches</h1>
          <p className="page-subtitle">
            {ngoCoords ? '📍 Distance scoring active based on your saved location' : 'Set your location in your profile to enable distance-based ranking'}
          </p>
        </div>
        {!ngoCoords && (
          <Link to="/ngo/profile" className="btn btn-secondary btn-sm flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5" /> Set My Location
          </Link>
        )}
      </div>

      <div className="mb-6">
        <select className="input w-64" value={selectedReq} onChange={e => setSelectedReq(e.target.value)}>
          <option value="">Match against all requirements</option>
          {requirements.map(r => <option key={r._id} value={r._id}>{r.title}</option>)}
        </select>
      </div>

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        matches.length === 0 ? (
          <EmptyState icon={Star} title="No matches found" description="Post food requirements to get personalized matches." />
        ) : (
          <div className="space-y-4">
            {matches.map(({ donation, score, label, reasons, matchedRequirement }) => (
              <div key={donation._id} className="card flex items-start gap-4">
                <div className="text-center flex-shrink-0 w-16">
                  <div className={`text-2xl font-bold ${score >= 60 ? 'text-forest-600' : score >= 35 ? 'text-blue-600' : 'text-gray-500'}`}>{score}</div>
                  <div className="text-xs text-gray-400">score</div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <Link to={`/donations/${donation._id}`} className="font-semibold text-gray-900 hover:text-forest-700">{donation.title}</Link>
                    <span className={`badge ${score >= 60 ? 'badge-green' : score >= 35 ? 'badge-blue' : 'badge-gray'}`}>{label}</span>
                    {matchedRequirement && !selectedReq && (
                      <span className="text-xs bg-forest-50 text-forest-700 px-2 py-0.5 rounded-full">For: {matchedRequirement.title}</span>
                    )}
                  </div>
                  <p className="text-sm text-gray-500 mb-2">{donation.quantity} {donation.quantityUnit} · {donation.pickupAddress}</p>
                  <div className="flex flex-wrap gap-1">
                    {reasons.map((r, i) => <span key={i} className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">{r}</span>)}
                  </div>
                </div>
                <Link to={`/donations/${donation._id}`} className="btn btn-primary btn-sm flex-shrink-0">Claim</Link>
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
};

export const NgoProfilePage = () => {
  const { user, updateUser } = useAuth();
  const savedCoords = user?.location?.coordinates?.length && user.location.coordinates[0] !== 0
    ? user.location.coordinates : [77.5946, 12.9716];

  const [coords, setCoords] = useState(savedCoords);
  const [address, setAddress] = useState(user?.location?.address || '');
  const [city, setCity] = useState(user?.location?.city || '');
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);

  const detectLocation = () => {
    if (!navigator.geolocation) return toast.error('Geolocation not supported');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setCoords([pos.coords.longitude, pos.coords.latitude]); setLocating(false); toast.success('Location detected!'); },
      () => { setLocating(false); toast.error('Could not detect location'); }
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const { data } = await authApi.updateProfile({
        location: { type: 'Point', coordinates: coords, address, city },
      });
      updateUser(data.user);
      toast.success('Location saved! Browse and Smart Matches will now show nearby donations.');
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSaving(false); }
  };

  const hasLocation = user?.location?.coordinates?.[0] !== 0 && user?.location?.coordinates?.[0] !== undefined;

  return (
    <div className="max-w-2xl">
      <div className="page-header">
        <h1 className="page-title">My Profile & Location</h1>
        <p className="page-subtitle">Set your exact location so we can show you nearby food donations</p>
      </div>

      {!hasLocation && (
        <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-amber-800">Your location is not set yet. Without it, Browse and Smart Matches show all donations without distance filtering.</p>
        </div>
      )}

      <div className="card space-y-4">
        <h3 className="font-semibold text-gray-900">Organization Info</h3>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div><span className="text-gray-400">Name</span><p className="font-medium">{user?.name}</p></div>
          <div><span className="text-gray-400">Email</span><p className="font-medium">{user?.email}</p></div>
          <div><span className="text-gray-400">Verification</span>
            <p className={`font-medium ${user?.orgProfile?.verificationStatus === 'approved' ? 'text-forest-600' : 'text-amber-600'}`}>
              {user?.orgProfile?.verificationStatus || 'pending'}
            </p>
          </div>
        </div>
      </div>

      <div className="card space-y-4 mt-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-gray-900">Pickup / Service Location</h3>
          <button type="button" onClick={detectLocation} disabled={locating}
            className="btn btn-secondary btn-sm flex items-center gap-1">
            <LocateFixed className="w-3.5 h-3.5" />{locating ? 'Detecting...' : 'Detect My Location'}
          </button>
        </div>

        <div className="rounded-xl overflow-hidden border border-gray-200" style={{ height: 320 }}>
          <MapContainer center={[coords[1], coords[0]]} zoom={14} style={{ height: '100%', width: '100%' }} scrollWheelZoom>
            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='© OpenStreetMap' />
            <LocationPicker coords={coords} onChange={setCoords} />
          </MapContainer>
        </div>
        <p className="text-xs text-gray-400">📍 Click on the map to pin your exact location. Coordinates: {coords[1].toFixed(5)}, {coords[0].toFixed(5)}</p>

        <div className="grid grid-cols-2 gap-3">
          <div className="form-group">
            <label className="label">Address</label>
            <input className="input" value={address} onChange={e => setAddress(e.target.value)} placeholder="Street address" />
          </div>
          <div className="form-group">
            <label className="label">City</label>
            <input className="input" value={city} onChange={e => setCity(e.target.value)} placeholder="City" />
          </div>
        </div>

        <button onClick={handleSave} disabled={saving} className="btn btn-primary w-full">
          {saving ? 'Saving...' : 'Save Location'}
        </button>
      </div>
    </div>
  );
};

export const NgoPayoutsPage = () => {
  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [payModal, setPayModal] = useState(null);
  const [payForm, setPayForm] = useState({ payoutMethod: 'upi', upiId: '', paymentRef: '', note: '' });
  const [submitting, setSubmitting] = useState(false);

  const isValidUpiId = (val) => /^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(String(val || '').trim());
  const buildUpiLink = ({ upiId, name, amount, title }) => {
    const params = new URLSearchParams({
      pa: String(upiId).trim(),
      pn: name || 'Volunteer',
      am: Number(amount || 0).toFixed(2),
      cu: 'INR',
      tn: `Smart Food Rescue - ${(title || 'Delivery').slice(0, 40)}`,
    });
    return `upi://pay?${params.toString()}`;
  };

  const fetchPayouts = () => {
    setLoading(true);
    volunteerApi.getNgoPayouts({ page, limit: 20, status: statusFilter || undefined })
      .then(({ data }) => {
        setPayments(data.payments || []);
        setSummary(data.summary || []);
        setPages(data.pages || 1);
      })
      .catch(err => toast.error(getErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchPayouts(); }, [page, statusFilter]);

  const sumBy = (statuses) => summary
    .filter(s => statuses.includes(s._id))
    .reduce((acc, s) => acc + (s.total || 0), 0);

  const countBy = (statuses) => summary
    .filter(s => statuses.includes(s._id))
    .reduce((acc, s) => acc + (s.count || 0), 0);

  const openPayModal = (p) => {
    const detectedUpi = isValidUpiId(p.payoutDetails)
      ? p.payoutDetails.trim()
      : isValidUpiId(p.volunteerId?.volunteerProfile?.payoutHandle)
        ? p.volunteerId.volunteerProfile.payoutHandle.trim()
        : '';
    setPayModal(p);
    setPayForm({
      payoutMethod: detectedUpi ? 'upi' : (p.payoutMethod || 'upi'),
      upiId: detectedUpi,
      paymentRef: '',
      note: '',
    });
  };

  const handleMarkPaid = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await volunteerApi.ngoMarkPaid(payModal._id, {
        payoutMethod: payForm.payoutMethod,
        paymentRef: payForm.paymentRef.trim(),
        note: payForm.note.trim() || undefined,
      });
      toast.success(`Payment of ₹${payModal.totalAmount} recorded as paid to volunteer!`);
      setPayModal(null);
      fetchPayouts();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSubmitting(false); }
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Volunteer Payouts</h1>
        <p className="page-subtitle">Once an admin approves a volunteer&apos;s payout request, transfer the amount directly to the volunteer and record the reference here</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        {[
          { label: `Ready to Pay (${countBy(['approved'])})`, value: `₹${sumBy(['approved']).toFixed(2)}`, icon: Wallet, color: 'bg-blue-100 text-blue-600' },
          { label: `Awaiting Admin Approval (${countBy(['payout_requested', 'available'])})`, value: `₹${sumBy(['payout_requested', 'available']).toFixed(2)}`, icon: Clock, color: 'bg-yellow-100 text-yellow-600' },
          { label: `Total Paid (${countBy(['paid'])})`, value: `₹${sumBy(['paid']).toFixed(2)}`, icon: CheckCircle, color: 'bg-forest-100 text-forest-600' },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="stat-card">
            <div className={`stat-icon ${color}`}><Icon className="w-5 h-5" /></div>
            <div><div className="stat-value text-xl">{value}</div><div className="stat-label">{label}</div></div>
          </div>
        ))}
      </div>

      <div className="flex gap-2 mb-4 flex-wrap">
        {[
          ['', 'All'],
          ['approved', 'Approved (Pay Now)'],
          ['payout_requested', 'Awaiting Admin Approval'],
          ['paid', 'Paid'],
          ['available', 'Not Requested Yet'],
          ['on_hold', 'On Hold'],
        ].map(([val, label]) => (
          <button key={val} onClick={() => { setStatusFilter(val); setPage(1); }}
            className={`btn btn-sm ${statusFilter === val ? 'btn-primary' : 'btn-secondary'}`}>
            {label}
          </button>
        ))}
      </div>

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        payments.length === 0 ? (
          <EmptyState icon={Wallet} title="No volunteer payouts yet" description="Volunteer deliveries completed for your NGO will appear here for payment after admin approval." />
        ) : (
          <div className="space-y-3">
            {payments.map(p => (
              <div key={p._id} className="card">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      {p.volunteerId?.name || 'Volunteer'} <span className="text-xs font-normal text-gray-400">({p.volunteerId?.email})</span>
                    </h3>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Donation: <strong>{p.donationId?.title || '—'}</strong> · {formatDateTime(p.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xl font-bold text-forest-700">₹{p.totalAmount}</span>
                    <StatusBadge status={p.status} />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-3 p-3 bg-gray-50 rounded-xl text-xs text-gray-600">
                  <div><span className="text-gray-400 block">Base</span>₹{p.baseAmount}</div>
                  <div><span className="text-gray-400 block">Distance ({p.distanceKm} km)</span>₹{p.distanceAmount}</div>
                  <div><span className="text-gray-400 block">Time ({p.durationMinutes} min)</span>₹{p.timeAmount}</div>
                  <div><span className="text-gray-400 block">Handling</span>₹{p.handlingAllowance}</div>
                  <div><span className="text-gray-400 block">Urgency Bonus</span>₹{p.urgencyBonus}</div>
                </div>

                {p.status === 'approved' && (
                  <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-xl flex items-center justify-between gap-3 flex-wrap">
                    <div className="text-xs text-blue-900 space-y-0.5">
                      <p className="font-semibold flex items-center gap-1.5">
                        Admin Approved — Ready for NGO Payment
                        {(p.hasUpiAvailable || isValidUpiId(p.payoutDetails)) && (
                          <span className="px-2 py-0.5 rounded-full bg-forest-100 text-forest-800 text-[11px] font-medium">
                            🔒 Secure UPI Ready
                          </span>
                        )}
                      </p>
                      <p>
                        Method: <span className="uppercase font-medium">{p.payoutMethod || 'upi'}</span>
                        {p.payoutDetails ? (
                          <>
                            {' · '}Volunteer Handle: <span className="font-mono font-semibold">{p.payoutDetails}</span>
                            <button
                              type="button"
                              onClick={() => { navigator.clipboard?.writeText(p.payoutDetails); toast.success('Copied payout handle!'); }}
                              className="inline-flex items-center gap-1 ml-2 text-blue-700 underline hover:text-blue-900"
                            >
                              <Copy className="w-3 h-3" /> Copy
                            </button>
                          </>
                        ) : (
                          <span className="text-amber-800"> · Waiting for volunteer to share UPI ID remotely (or pay via cash/enter UPI manually)</span>
                        )}
                      </p>
                    </div>
                    <button onClick={() => openPayModal(p)} className="btn btn-primary btn-sm">
                      Pay Volunteer &amp; Mark Paid
                    </button>
                  </div>
                )}

                {p.status === 'payout_requested' && (
                  <p className="text-xs text-amber-700 mt-3">⏳ Volunteer requested payout — waiting for Admin approval before you can pay.</p>
                )}
                {p.status === 'available' && (
                  <p className="text-xs text-gray-500 mt-3">Delivery completed — waiting for volunteer to submit a payout request.</p>
                )}
                {p.status === 'paid' && (
                  <p className="text-xs text-forest-700 mt-3">
                    ✅ Paid via <span className="uppercase">{p.payoutMethod}</span> on {formatDateTime(p.paidAt)}
                    {p.paymentRef ? <> · Ref: <span className="font-mono">{p.paymentRef}</span></> : null}
                  </p>
                )}
                {p.status === 'on_hold' && p.holdReason && (
                  <p className="text-xs text-orange-600 mt-3">On hold by Admin: {p.holdReason}</p>
                )}
                {p.status === 'rejected' && p.rejectionReason && (
                  <p className="text-xs text-red-600 mt-3">Rejected by Admin: {p.rejectionReason}</p>
                )}
              </div>
            ))}
            <Pagination page={page} pages={pages} onPage={setPage} />
          </div>
        )
      )}

      <Modal isOpen={!!payModal} onClose={() => setPayModal(null)} title="Pay Volunteer & Record Reference" size="md">
        {payModal && (() => {
          const hasValidUpi = isValidUpiId(payForm.upiId);
          const upiLink = hasValidUpi
            ? buildUpiLink({
                upiId: payForm.upiId,
                name: payModal.volunteerId?.name,
                amount: payModal.totalAmount,
                title: payModal.donationId?.title,
              })
            : '';
          return (
          <form onSubmit={handleMarkPaid} className="space-y-4">
            <div className="p-3 bg-forest-50 border border-forest-200 rounded-xl text-sm text-forest-900 space-y-1">
              <p>Volunteer: <strong>{payModal.volunteerId?.name}</strong></p>
              <p>Amount to pay: <strong className="text-lg text-forest-700">₹{payModal.totalAmount}</strong></p>
              {payModal.payoutDetails && (
                <p className="text-xs">
                  Preferred {(payModal.payoutMethod || 'upi').toUpperCase()}: <span className="font-mono font-semibold">{payModal.payoutDetails}</span>
                  <button
                    type="button"
                    onClick={() => { navigator.clipboard?.writeText(payModal.payoutDetails); toast.success('Copied!'); }}
                    className="ml-2 text-forest-700 underline"
                  >
                    Copy
                  </button>
                </p>
              )}
            </div>

            <div className="form-group">
              <label className="label">Payment Method</label>
              <select className="input" value={payForm.payoutMethod} onChange={e => setPayForm(p => ({ ...p, payoutMethod: e.target.value }))}>
                <option value="upi">UPI (Instant QR / GPay / PhonePe / Paytm)</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cash">Cash</option>
              </select>
            </div>

            {payForm.payoutMethod === 'upi' && (
              <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl space-y-3">
                <div className="form-group mb-0">
                  <label className="label text-xs">Volunteer UPI ID</label>
                  <input
                    className="input font-mono text-sm"
                    value={payForm.upiId}
                    onChange={e => setPayForm(p => ({ ...p, upiId: e.target.value }))}
                    placeholder="e.g. volunteer@okaxis or 9876543210@ybl"
                  />
                </div>
                {hasValidUpi ? (
                  <div className="flex flex-col items-center gap-3 pt-1">
                    <div className="p-3 bg-white rounded-xl border border-gray-200 shadow-sm">
                      <QRCodeSVG value={upiLink} size={172} level="M" includeMargin />
                    </div>
                    <p className="text-xs text-gray-500 text-center">
                      Scan with <strong>GPay, PhonePe, Paytm, or BHIM</strong> — ₹{Number(payModal.totalAmount).toFixed(2)} is pre-filled.
                    </p>
                    <a
                      href={upiLink}
                      className="btn btn-primary btn-sm w-full flex items-center justify-center gap-2"
                    >
                      <Smartphone className="w-4 h-4" /> Pay ₹{Number(payModal.totalAmount).toFixed(2)} in UPI App
                    </a>
                  </div>
                ) : (
                  <p className="text-xs text-amber-700">
                    Enter the volunteer&apos;s UPI ID (like <code>name@okicici</code>) to generate a live scannable UPI QR code &amp; 1-tap UPI app link.
                  </p>
                )}
              </div>
            )}

            <div className="form-group">
              <label className="label">Transaction Reference / UTR / Receipt ID *</label>
              <input
                className="input font-mono"
                required
                value={payForm.paymentRef}
                onChange={e => setPayForm(p => ({ ...p, paymentRef: e.target.value }))}
                placeholder={payForm.payoutMethod === 'upi' ? 'Paste 12-digit UPI UTR after paying' : 'e.g. UTR1234567890 or CASH-01'}
              />
            </div>
            <div className="form-group">
              <label className="label">Note (optional)</label>
              <input
                className="input"
                value={payForm.note}
                onChange={e => setPayForm(p => ({ ...p, note: e.target.value }))}
                placeholder="e.g. Paid via GPay"
              />
            </div>
            <div className="flex gap-3">
              <button type="button" className="btn btn-secondary flex-1" onClick={() => setPayModal(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary flex-1" disabled={submitting || !payForm.paymentRef.trim()}>
                {submitting ? 'Recording...' : 'Confirm Paid'}
              </button>
            </div>
          </form>
          );
        })()}
      </Modal>
    </div>
  );
};
