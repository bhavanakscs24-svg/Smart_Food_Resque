import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { donationApi, claimApi, volunteerApi, reportApi } from '../api';
import { useAuth } from '../context/AuthContext';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Clock, AlertTriangle, CheckCircle, QrCode, Navigation, Flag, Camera, Keyboard } from 'lucide-react';
import { Spinner, Alert, Modal, StatusBadge } from '../components/ui';
import TrackingMap from '../components/ui/TrackingMap';
import QrScanner from '../components/ui/QrScanner';
import { CATEGORY_ICONS, CATEGORY_LABELS, formatDateTime, timeLeft, getErrorMessage, getUploadUrl } from '../utils/helpers';
import toast from 'react-hot-toast';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({ iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png', iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png', shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png' });

const DonationDetailPage = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [donation, setDonation] = useState(null);
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [assignment, setAssignment] = useState(null);
  const [claimModal, setClaimModal] = useState(false);
  const [claimForm, setClaimForm] = useState({ requestedQuantity: '', message: '', deliveryType: 'volunteer', dropAddress: '' });
  const [claimLoading, setClaimLoading] = useState(false);
  const [scanModal, setScanModal] = useState(false);
  const [scanMode, setScanMode] = useState('camera');
  const [qrToken, setQrToken] = useState('');
  const [scanLoading, setScanLoading] = useState(false);
  const [trackData, setTrackData] = useState(null);
  const [reportModal, setReportModal] = useState(false);
  const [reportForm, setReportForm] = useState({ category: 'unsafe_food', reason: '' });
  const [reportLoading, setReportLoading] = useState(false);
  const trackInterval = useRef(null);

  const fetchData = async () => {
    try {
      const { data } = await donationApi.getOne(id);
      setDonation(data.donation);
      const isDonationOwner = user?.role === 'donor' && data.donation.donorId?._id === user._id;
      if (isDonationOwner || user?.role === 'admin') {
        try {
          const claimsRes = await claimApi.forDonation(id);
          setClaims(claimsRes.data.claims);
        } catch {}
      }
      const hasAssignmentStatus = ['volunteer_assigned', 'pickup_in_progress', 'picked_up', 'delayed', 'reassignment_required', 'delivered', 'completed'].includes(data.donation.status);
      if (hasAssignmentStatus && user) {
        try {
          const asgRes = await volunteerApi.getAssignmentByDonation(id);
          setAssignment(asgRes.data.assignment);
        } catch {}
      }
    } catch { navigate('/'); }
    finally { setLoading(false); }
  };

  const fetchTrack = async (assignmentId) => {
    try {
      const { data } = await volunteerApi.track(assignmentId);
      setTrackData(data);
    } catch {}
  };

  useEffect(() => { fetchData(); }, [id]);

  useEffect(() => {
    const trackableStatuses = ['assigned', 'accepted', 'pickup_in_progress', 'picked_up', 'in_transit', 'delayed'];
    if (assignment?._id && trackableStatuses.includes(assignment.status)) {
      fetchTrack(assignment._id);
      trackInterval.current = setInterval(() => fetchTrack(assignment._id), 15000);
    }
    return () => clearInterval(trackInterval.current);
  }, [assignment?._id, assignment?.status]);

  const handleClaim = async () => {
    setClaimLoading(true);
    try {
      await claimApi.create({ donationId: id, requestedQuantity: parseFloat(claimForm.requestedQuantity), message: claimForm.message, deliveryType: claimForm.deliveryType, dropAddress: claimForm.dropAddress, needsVolunteer: claimForm.deliveryType === 'volunteer' });
      toast.success('Claim submitted!');
      setClaimModal(false);
      fetchData();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setClaimLoading(false); }
  };

  const handleClaimResponse = async (claimId, action) => {
    try {
      await claimApi.respond(claimId, { action });
      toast.success(`Claim ${action}d`);
      fetchData();
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  const handleCompleteDirect = async (claimId) => {
    try {
      await claimApi.complete(claimId);
      toast.success('Handover marked as completed!');
      fetchData();
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  const handleDonorScan = async (overrideToken) => {
    const tokenToUse = (typeof overrideToken === 'string' ? overrideToken : qrToken).trim();
    if (!tokenToUse) return;
    setScanLoading(true);
    try {
      await volunteerApi.donorVerifyPickup(assignment._id, tokenToUse);
      toast.success('Pickup confirmed! Food handed over to volunteer.');
      setScanModal(false);
      setQrToken('');
      setScanMode('camera');
      fetchData();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setScanLoading(false); }
  };

  const handleReportSubmit = async (e) => {
    e.preventDefault();
    setReportLoading(true);
    try {
      await reportApi.create({
        entityType: 'donation',
        entityId: donation._id,
        category: reportForm.category,
        reason: reportForm.reason.trim(),
      });
      toast.success('Report submitted for admin review.');
      setReportModal(false);
      setReportForm({ category: 'unsafe_food', reason: '' });
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setReportLoading(false); }
  };

  if (loading) return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;
  if (!donation) return null;

  const coords = donation.location?.coordinates;
  const isOwner = user?.role === 'donor' && donation.donorId?._id === user?._id;
  const isNgo = user?.role === 'ngo';
  const isNgoVerified = user?.orgProfile?.verificationStatus === 'approved';
  const remainingQty = ['available', 'claim_requested'].includes(donation.status)
    ? donation.quantity
    : Math.max(0, donation.quantity - (donation.claimedQuantity || 0));
  const canClaim = isNgo && ['available', 'claim_requested'].includes(donation.status) && remainingQty > 0 && timeLeft(donation.availableUntil) !== 'Expired';
  const canScanQR = isOwner && assignment && !assignment.pickupVerifiedAt && ['volunteer_assigned', 'pickup_in_progress'].includes(donation.status);

  const CHECKLIST = [
    ['isProperlyStored', 'Properly stored'],
    ['isWithinSafeTemp', 'Within safe temperature'],
    ['hasNoVisibleSpoilage', 'No visible spoilage'],
    ['isOriginallyPackaged', 'Originally packaged'],
    ['allergenInfoProvided', 'Allergen info provided'],
  ];

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-4">
        <button onClick={() => navigate(-1)} className="btn btn-ghost btn-sm">← Back</button>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {/* Main info */}
        <div className="md:col-span-2 space-y-6">
          {donation.images?.length > 0 ? (
            <div className="grid grid-cols-3 gap-2">
              {donation.images.map((img, i) => <img key={i} src={getUploadUrl(img)} alt="" className="w-full h-32 object-cover rounded-xl" />)}
            </div>
          ) : (
            <div className="w-full h-48 bg-forest-50 rounded-2xl flex items-center justify-center text-6xl">{CATEGORY_ICONS[donation.category]}</div>
          )}

          <div className="card">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h1 className="text-xl font-bold text-gray-900">{donation.title}</h1>
                <p className="text-sm text-gray-500 mt-1">{donation.donorId?.name}</p>
              </div>
              <StatusBadge status={donation.status} />
            </div>

            {donation.safetyFlagged && <Alert type="warning" message={`Safety flag: ${donation.safetyFlagReason}`} />}
            {donation.description && <p className="text-gray-600 text-sm mt-4">{donation.description}</p>}

            <div className="grid grid-cols-2 gap-4 mt-4 text-sm">
              <div><span className="text-gray-400">Category</span><p className="font-medium">{CATEGORY_ICONS[donation.category]} {CATEGORY_LABELS[donation.category]}</p></div>
              <div><span className="text-gray-400">Type</span><p className="font-medium">{donation.isVegetarian ? '🌿 Vegetarian' : '🍗 Non-Vegetarian'}</p></div>
              <div><span className="text-gray-400">Quantity</span><p className="font-medium">{donation.quantity} {donation.quantityUnit}</p></div>
              {donation.estimatedServings && <div><span className="text-gray-400">Est. Servings</span><p className="font-medium">~{donation.estimatedServings}</p></div>}
              <div><span className="text-gray-400">Available From</span><p className="font-medium">{formatDateTime(donation.availableFrom)}</p></div>
              <div><span className="text-gray-400">Available Until</span><p className={`font-medium ${timeLeft(donation.availableUntil) === 'Expired' ? 'text-red-600' : ''}`}>{formatDateTime(donation.availableUntil)}</p></div>
              {donation.storageConditions && <div className="col-span-2"><span className="text-gray-400">Storage</span><p className="font-medium">{donation.storageConditions}</p></div>}
              {donation.allergenInfo && <div className="col-span-2"><span className="text-gray-400">Allergens</span><p className="font-medium text-amber-700">⚠ {donation.allergenInfo}</p></div>}
              {donation.specialInstructions && <div className="col-span-2"><span className="text-gray-400">Special Instructions</span><p className="font-medium">{donation.specialInstructions}</p></div>}
            </div>
          </div>

          {/* Live Tracking — shown when volunteer is active */}
          {trackData && ['assigned', 'accepted', 'pickup_in_progress', 'picked_up', 'in_transit', 'delayed'].includes(assignment?.status) && (
            <div className="card border-2 border-blue-200">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold text-blue-900 flex items-center gap-2">
                  <Navigation className="w-4 h-4 animate-pulse" /> Live Volunteer Tracking
                </h3>
                <span className="text-xs text-gray-400">
                  {trackData.locationUpdatedAt ? `Updated ${new Date(trackData.locationUpdatedAt).toLocaleTimeString()}` : 'Waiting for GPS...'}
                </span>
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
                <div className="p-6 text-center text-gray-500 bg-gray-50 rounded-xl text-sm">
                  Volunteer ({trackData.volunteerName || 'Assigned'}) hasn&apos;t shared GPS yet. Location refreshes automatically every 15s.
                </div>
              )}
              <p className="text-xs text-gray-400 mt-2">🔵 Volunteer &nbsp; 🟢 Pickup &nbsp; 🔴 NGO &nbsp; — Refreshes every 15s</p>
            </div>
          )}

          {/* Delivery Proof — shown once recorded */}
          {assignment && (assignment.proofPhoto || assignment.quantityReceived !== undefined || assignment.deliveryNgoConfirmedBy) && (
            <div className="card border border-forest-200 bg-forest-50/40">
              <h3 className="font-semibold text-forest-900 mb-3 flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-forest-600" /> Proof of Delivery
              </h3>
              <div className="grid sm:grid-cols-2 gap-4 items-start">
                {assignment.proofPhoto && (
                  <a href={getUploadUrl(assignment.proofPhoto)} target="_blank" rel="noopener noreferrer">
                    <img src={getUploadUrl(assignment.proofPhoto)} alt="Delivery proof" className="w-full h-44 object-cover rounded-xl border border-gray-200" />
                  </a>
                )}
                <div className="space-y-2 text-sm">
                  <div>
                    <span className="text-gray-400">Volunteer</span>
                    <p className="font-medium">{assignment.volunteerId?.name || '—'}</p>
                  </div>
                  {assignment.quantityReceived !== undefined && (
                    <div>
                      <span className="text-gray-400">Quantity Received</span>
                      <p className="font-medium">
                        {assignment.quantityReceived} {donation.quantityUnit}
                        {assignment.quantityDispatched ? ` (of ${assignment.quantityDispatched} ${donation.quantityUnit} dispatched)` : ''}
                      </p>
                    </div>
                  )}
                  {assignment.deliveryNgoConfirmedBy && (
                    <div>
                      <span className="text-gray-400">Confirmed By (NGO Rep)</span>
                      <p className="font-medium">{assignment.deliveryNgoConfirmedBy}</p>
                    </div>
                  )}
                  <div>
                    <span className="text-gray-400">Food Condition</span>
                    <p className={`font-medium ${assignment.foodConditionOk ? 'text-forest-700' : 'text-amber-700'}`}>
                      {assignment.foodConditionOk ? 'Good condition' : 'Condition issue noted'}
                    </p>
                  </div>
                  {assignment.deliveryGps?.lat && (
                    <div>
                      <span className="text-gray-400">Delivery GPS</span>
                      <p className="font-mono text-xs text-gray-600">
                        {assignment.deliveryGps.lat.toFixed(5)}, {assignment.deliveryGps.lng.toFixed(5)}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* NGO 6-Digit Delivery Code banner — shown after volunteer picks up food */}
          {isNgo && assignment?.deliveryCode && !assignment.deliveryVerifiedAt && (
            <div className="card border-2 border-forest-300 bg-forest-50">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <h3 className="font-semibold text-forest-900">Your 6-Digit Delivery Confirmation Code</h3>
                  <p className="text-xs text-forest-700 mt-1">
                    Share this code with <strong>{assignment.volunteerId?.name || 'the volunteer'}</strong> only after inspecting and receiving the food.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-2xl font-bold tracking-widest bg-white px-4 py-2 rounded-xl border border-forest-200 text-forest-900 select-all">
                    {assignment.deliveryCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => { navigator.clipboard?.writeText(assignment.deliveryCode); toast.success('Delivery code copied!'); }}
                    className="btn btn-primary btn-sm"
                  >
                    Copy
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Donor QR scan section — shown when volunteer is assigned */}
          {canScanQR && (
            <div className="card border-2 border-forest-200 bg-forest-50">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 bg-forest-100 rounded-xl flex items-center justify-center flex-shrink-0">
                  <QrCode className="w-5 h-5 text-forest-700" />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-forest-900">Volunteer Arriving for Pickup</h3>
                  <p className="text-sm text-forest-700 mt-1">
                    <span className="font-medium">{assignment?.volunteerId?.name || 'A volunteer'}</span> is assigned to collect this donation.
                    When they arrive, scan their QR code to confirm the handover.
                  </p>
                  <button onClick={() => setScanModal(true)} className="btn btn-primary btn-sm mt-3 flex items-center gap-2">
                    <QrCode className="w-4 h-4" /> Scan Volunteer QR / Enter Token
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Safety Checklist */}
          {donation.safetyChecklist && (
            <div className="card">
              <h3 className="font-semibold mb-3">Safety Checklist</h3>
              <div className="space-y-2">
                {CHECKLIST.map(([key, label]) => (
                  <div key={key} className="flex items-center gap-2 text-sm">
                    {donation.safetyChecklist[key] ? <CheckCircle className="w-4 h-4 text-forest-500" /> : <AlertTriangle className="w-4 h-4 text-amber-500" />}
                    <span className={donation.safetyChecklist[key] ? 'text-gray-700' : 'text-amber-700'}>{label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Timeline */}
          {donation.timeline?.length > 0 && (
            <div className="card">
              <h3 className="font-semibold mb-3">Donation Timeline</h3>
              <div className="space-y-3">
                {donation.timeline.map((event, i) => (
                  <div key={i} className="flex items-start gap-3">
                    <div className="w-2 h-2 bg-forest-500 rounded-full mt-1.5 flex-shrink-0" />
                    <div>
                      <p className="text-sm font-medium capitalize">{event.status?.replace(/_/g, ' ')}</p>
                      {event.note && <p className="text-xs text-gray-500">{event.note}</p>}
                      <p className="text-xs text-gray-400">{formatDateTime(event.timestamp)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Claims (donor view) */}
          {isOwner && claims.length > 0 && (
            <div className="card">
              <h3 className="font-semibold mb-3">Claim Requests ({claims.length})</h3>
              <div className="space-y-3">
                {claims.map(c => (
                  <div key={c._id} className="p-3 bg-gray-50 rounded-xl">
                    <div className="flex items-center justify-between mb-2">
                      <p className="font-medium text-sm">{c.ngoId?.name}</p>
                      <span className={`badge ${c.status === 'pending' ? 'badge-yellow' : c.status === 'approved' ? 'badge-green' : 'badge-red'}`}>{c.status}</span>
                    </div>
                    <p className="text-xs text-gray-500">Requesting: {c.requestedQuantity} {donation.quantityUnit}</p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {c.deliveryType === 'volunteer' && '🚴 Needs a volunteer for pickup/delivery'}
                      {c.deliveryType === 'self_pickup' && '🏃 NGO will self-collect'}
                      {c.deliveryType === 'direct_drop' && `📍 Direct drop to: ${c.dropAddress}`}
                    </p>
                    {c.message && <p className="text-xs text-gray-600 mt-1">"{c.message}"</p>}
                    {c.status === 'pending' && (
                      <div className="flex gap-2 mt-2">
                        <button onClick={() => handleClaimResponse(c._id, 'approve')} className="btn btn-primary btn-sm">Approve</button>
                        <button onClick={() => handleClaimResponse(c._id, 'reject')} className="btn btn-danger btn-sm">Reject</button>
                      </div>
                    )}
                    {c.status === 'approved' && ['self_pickup', 'direct_drop'].includes(c.deliveryType) && donation.status === 'claimed' && (
                      <div className="mt-2">
                        <button onClick={() => handleCompleteDirect(c._id)} className="btn btn-primary btn-sm">
                          Confirm Handover Completed
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          <div className="card">
            <h3 className="font-semibold mb-3 flex items-center gap-2"><MapPin className="w-4 h-4" /> Pickup Location</h3>
            <p className="text-sm text-gray-600 mb-3">{donation.pickupAddress}</p>
            {coords && coords[0] !== 0 && (
              <div className="rounded-xl overflow-hidden h-48">
                <MapContainer center={[coords[1], coords[0]]} zoom={15} style={{ height: '100%', width: '100%' }} scrollWheelZoom={false}>
                  <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='© OpenStreetMap' />
                  <Marker position={[coords[1], coords[0]]}>
                    <Popup>{donation.title}<br />{donation.pickupAddress}</Popup>
                  </Marker>
                </MapContainer>
              </div>
            )}
            {coords && (
              <a href={`https://www.google.com/maps/dir/?api=1&destination=${coords[1]},${coords[0]}`}
                target="_blank" rel="noopener noreferrer"
                className="btn btn-secondary btn-sm w-full mt-3 flex items-center justify-center gap-2">
                <MapPin className="w-3.5 h-3.5" /> Open in Google Maps
              </a>
            )}
            <p className="text-xs text-gray-400 mt-2">📍 Exact address shared after claim approval.</p>
          </div>

          <div className="card">
            <h3 className="font-semibold mb-2 flex items-center gap-2"><Clock className="w-4 h-4" /> Time Remaining</h3>
            <p className={`text-lg font-bold ${timeLeft(donation.availableUntil) === 'Expired' ? 'text-red-600' : 'text-forest-700'}`}>{timeLeft(donation.availableUntil)}</p>
            <p className="text-xs text-gray-400 mt-1">Until {formatDateTime(donation.availableUntil)}</p>
          </div>

          {canClaim && isNgoVerified && (
            <button onClick={() => { setClaimModal(true); setClaimForm(p => ({ ...p, requestedQuantity: remainingQty })); }} className="btn btn-primary w-full">
              Request This Donation
            </button>
          )}
          {canClaim && !isNgoVerified && (
            <Alert type="warning" message="Your organization is awaiting admin verification. Claiming will be enabled once approved." />
          )}
          {user && !isOwner && (
            <button onClick={() => setReportModal(true)} className="btn btn-secondary btn-sm w-full flex items-center justify-center gap-2 text-red-600 border-red-200 hover:bg-red-50">
              <Flag className="w-4 h-4" /> Report Safety / Quality Issue
            </button>
          )}
        </div>
      </div>

      {/* Claim Modal */}
      <Modal isOpen={claimModal} onClose={() => setClaimModal(false)} title="Request Donation" size="md">
        <div className="space-y-4">
          <div className="form-group">
            <label className="label">Quantity Needed *</label>
            <input className="input" type="number" min="0.1" max={donation.quantity} step="0.1" value={claimForm.requestedQuantity} onChange={e => setClaimForm(p => ({ ...p, requestedQuantity: e.target.value }))} />
          </div>
          <div className="form-group">
            <label className="label">Message to Donor</label>
            <textarea className="input" rows={3} value={claimForm.message} onChange={e => setClaimForm(p => ({ ...p, message: e.target.value }))} placeholder="How will you use this food?" />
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
              {claimForm.deliveryType === 'direct_drop' && 'Specify where the food should be dropped off.'}
            </p>
          </div>
          {claimForm.deliveryType === 'direct_drop' && (
            <div className="form-group">
              <label className="label">Drop-off Address *</label>
              <input className="input" value={claimForm.dropAddress} onChange={e => setClaimForm(p => ({ ...p, dropAddress: e.target.value }))} placeholder="e.g. Community Hall, 12 Main St, Bengaluru" />
            </div>
          )}
          <div className="flex gap-3">
            <button className="btn btn-secondary flex-1" onClick={() => setClaimModal(false)}>Cancel</button>
            <button className="btn btn-primary flex-1" onClick={handleClaim} disabled={claimLoading || !claimForm.requestedQuantity || (claimForm.deliveryType === 'direct_drop' && !claimForm.dropAddress)}>
              {claimLoading ? 'Submitting...' : 'Submit Claim'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Donor QR Scan Modal */}
      <Modal
        isOpen={scanModal}
        onClose={() => { setScanModal(false); setQrToken(''); setScanMode('camera'); }}
        title="Confirm Volunteer Pickup"
        size="sm"
      >
        <div className="space-y-4">
          {/* Mode toggle */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100 rounded-xl">
            <button
              type="button"
              onClick={() => setScanMode('camera')}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium transition-all ${scanMode === 'camera' ? 'bg-white text-forest-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
            >
              <Camera className="w-4 h-4" /> Scan QR Camera
            </button>
            <button
              type="button"
              onClick={() => setScanMode('manual')}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium transition-all ${scanMode === 'manual' ? 'bg-white text-forest-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
            >
              <Keyboard className="w-4 h-4" /> Enter 6-Char Code
            </button>
          </div>

          {scanMode === 'camera' ? (
            <div className="space-y-3">
              {scanLoading ? (
                <div className="flex flex-col items-center justify-center py-12 gap-2 text-sm text-forest-700">
                  <Spinner />
                  <span>Confirming handover...</span>
                </div>
              ) : (
                <QrScanner
                  disabled={scanLoading}
                  onScan={(decoded) => {
                    setQrToken(decoded);
                    handleDonorScan(decoded);
                  }}
                />
              )}
              <button
                type="button"
                className="btn btn-secondary w-full"
                onClick={() => { setScanModal(false); setQrToken(''); setScanMode('camera'); }}
              >
                Cancel
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-3 bg-forest-50 rounded-xl text-sm text-forest-800">
                Ask the volunteer for the <strong>6-character Pickup Code</strong> shown below their QR code.
              </div>
              <div className="form-group">
                <label className="label">6-Character Pickup Code</label>
                <input
                  className="input font-mono text-center text-lg tracking-widest uppercase"
                  value={qrToken}
                  onChange={e => setQrToken(e.target.value)}
                  placeholder="e.g. A3F9C2"
                  autoFocus
                />
              </div>
              <div className="flex gap-3">
                <button className="btn btn-secondary flex-1" onClick={() => { setScanModal(false); setQrToken(''); setScanMode('camera'); }}>Cancel</button>
                <button className="btn btn-primary flex-1" onClick={() => handleDonorScan()} disabled={scanLoading || !qrToken.trim()}>
                  {scanLoading ? 'Confirming...' : 'Confirm Handover'}
                </button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Report Issue Modal */}
      <Modal isOpen={reportModal} onClose={() => setReportModal(false)} title="Report Issue" size="sm">
        <form onSubmit={handleReportSubmit} className="space-y-4">
          <div className="form-group">
            <label className="label">Category</label>
            <select className="input" value={reportForm.category} onChange={e => setReportForm(p => ({ ...p, category: e.target.value }))}>
              <option value="unsafe_food">Unsafe Food / Spoilage</option>
              <option value="quality_issue">Quality or Packaging Issue</option>
              <option value="fraud">Misleading / Fraudulent Listing</option>
              <option value="inappropriate">Inappropriate Content</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="form-group">
            <label className="label">Details *</label>
            <textarea
              className="input"
              rows={3}
              required
              maxLength={1000}
              value={reportForm.reason}
              onChange={e => setReportForm(p => ({ ...p, reason: e.target.value }))}
              placeholder="Describe the issue clearly for our admin team..."
            />
          </div>
          <div className="flex gap-3">
            <button type="button" className="btn btn-secondary flex-1" onClick={() => setReportModal(false)}>Cancel</button>
            <button type="submit" className="btn btn-danger flex-1" disabled={reportLoading || !reportForm.reason.trim()}>
              {reportLoading ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default DonationDetailPage;
