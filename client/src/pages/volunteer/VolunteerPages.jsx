import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { volunteerApi } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { Truck, CheckCircle, Clock, Star, QrCode, Navigation, DollarSign, Camera, LocateFixed, Award, Wallet, Printer } from 'lucide-react';
import { Spinner, EmptyState, Modal, Alert, StatusBadge, Pagination } from '../../components/ui';
import { formatDate, formatDateTime, getErrorMessage, timeLeft, getUploadUrl } from '../../utils/helpers';
import toast from 'react-hot-toast';

export const VolunteerDashboard = () => {
  const { user } = useAuth();
  const [assignments, setAssignments] = useState([]);
  const [earningsSummary, setEarningsSummary] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      volunteerApi.getAssignments(),
      volunteerApi.getEarnings({ limit: 1 }).catch(() => ({ data: { summary: [] } })),
    ]).then(([asgRes, earnRes]) => {
      setAssignments(asgRes.data.assignments || []);
      setEarningsSummary(earnRes.data.summary || []);
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const active = assignments.filter(a => !['completed', 'cancelled'].includes(a.status));
  const completed = assignments.filter(a => a.status === 'completed');
  const sumBy = (statuses) => earningsSummary
    .filter(s => statuses.includes(s._id))
    .reduce((acc, s) => acc + (s.total || 0), 0);
  const availablePay = sumBy(['available']);
  const pendingPay = sumBy(['payout_requested', 'approved', 'processing']);
  const totalPaid = sumBy(['paid']);

  const isVerified = user?.volunteerProfile?.verificationStatus === 'approved';
  const verStatus = user?.volunteerProfile?.verificationStatus || 'pending';

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Welcome, {user?.name} 👋</h1>
        <p className="page-subtitle">Help rescue food by picking up and delivering donations</p>
      </div>

      {!isVerified && (
        <div className="mb-6">
          <Alert
            type={verStatus === 'rejected' ? 'error' : 'warning'}
            message={
              verStatus === 'rejected'
                ? `Your volunteer verification was not approved. ${user?.volunteerProfile?.verificationNotes || 'Please contact support.'}`
                : 'Your volunteer account is awaiting admin verification. You can view available tasks, but accepting deliveries requires admin approval.'
            }
          />
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-6">
        {[
          { icon: Truck, label: 'Active Tasks', value: active.length, color: 'bg-blue-100 text-blue-600' },
          { icon: CheckCircle, label: 'Completed', value: completed.length, color: 'bg-forest-100 text-forest-600' },
          { icon: Star, label: 'Impact Points', value: user?.impactScore || 0, color: 'bg-amber-100 text-amber-600' },
          { icon: Wallet, label: 'Available to Withdraw', value: `₹${availablePay.toFixed(0)}`, color: 'bg-green-100 text-green-600' },
          { icon: Clock, label: 'Payout Pending', value: `₹${pendingPay.toFixed(0)}`, color: 'bg-orange-100 text-orange-600' },
          { icon: DollarSign, label: 'Total Paid', value: `₹${totalPaid.toFixed(0)}`, color: 'bg-purple-100 text-purple-600' },
        ].map(({ icon: Icon, label, value, color }) => (
          <div key={label} className="stat-card">
            <div className={`stat-icon ${color}`}><Icon className="w-6 h-6" /></div>
            <div><div className="stat-value">{value}</div><div className="stat-label">{label}</div></div>
          </div>
        ))}
      </div>

      <div className="grid md:grid-cols-2 gap-4 mb-6">
        <Link to="/volunteer/earnings" className="card-hover flex items-center gap-4">
          <div className="w-12 h-12 bg-green-100 rounded-xl flex items-center justify-center"><Wallet className="w-6 h-6 text-green-700" /></div>
          <div><p className="font-semibold">Earnings &amp; Payouts</p><p className="text-sm text-gray-500">View delivery breakdowns and request payouts</p></div>
        </Link>
        <Link to="/volunteer/rewards" className="card-hover flex items-center gap-4">
          <div className="w-12 h-12 bg-amber-100 rounded-xl flex items-center justify-center"><Award className="w-6 h-6 text-amber-600" /></div>
          <div><p className="font-semibold">Points &amp; Achievements</p><p className="text-sm text-gray-500">Track impact points, badges, and certificates</p></div>
        </Link>
      </div>

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        active.length > 0 && (
          <div className="card">
            <h3 className="font-semibold mb-4">Active Assignments</h3>
            <div className="space-y-3">
              {active.map(a => (
                <div key={a._id} className="flex items-center justify-between p-3 bg-gray-50 rounded-xl">
                  <div>
                    <p className="font-medium text-sm">{a.donationId?.title}</p>
                    <p className="text-xs text-gray-500">{a.donationId?.pickupAddress}</p>
                  </div>
                  <StatusBadge status={a.status} />
                </div>
              ))}
            </div>
          </div>
        )
      )}
    </div>
  );
};

export const VolunteerTasksPage = () => {
  const { user } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(null);
  const isVerified = user?.volunteerProfile?.verificationStatus === 'approved';
  const verStatus = user?.volunteerProfile?.verificationStatus || 'pending';

  const fetchTasks = () => {
    setLoading(true);
    volunteerApi.getTasks().then(({ data }) => setTasks(data.tasks)).catch(() => {}).finally(() => setLoading(false));
  };

  useEffect(() => { fetchTasks(); }, []);

  const handleAccept = async (donationId) => {
    setAccepting(donationId);
    try {
      await volunteerApi.acceptTask(donationId);
      toast.success('Task accepted! Check your assignments.');
      fetchTasks();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setAccepting(null); }
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Available Tasks</h1>
        <p className="page-subtitle">Donor-approved donations waiting for a volunteer pickup</p>
      </div>

      {!isVerified && (
        <div className="mb-6">
          <Alert
            type={verStatus === 'rejected' ? 'error' : 'warning'}
            message={
              verStatus === 'rejected'
                ? `Your volunteer verification was rejected. ${user?.volunteerProfile?.verificationNotes || ''}`
                : 'Your volunteer account is awaiting admin verification. You will be able to accept tasks once approved.'
            }
          />
        </div>
      )}

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        tasks.length === 0 ? (
          <EmptyState icon={Truck} title="No tasks available" description="Check back later for new pickup tasks." />
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {tasks.map(task => (
              <div key={task._id} className="card">
                <h3 className="font-semibold text-gray-900 mb-2">{task.title}</h3>
                <div className="space-y-1.5 text-sm text-gray-500 mb-4">
                  <p>📦 {task.quantity} {task.quantityUnit}</p>
                  <p>📍 Pickup: {task.pickupAddress}</p>
                  {task.claimedBy?.ngoId?.name && <p>🏢 Deliver to: {task.claimedBy.ngoId.name}</p>}
                  <p>⏰ {timeLeft(task.availableUntil)}</p>
                  <p>👤 Donor: {task.donorId?.name}</p>
                  <p className="text-xs font-medium px-2 py-0.5 rounded-full inline-block bg-green-100 text-green-700">
                    ✅ Approved — ready for pickup
                  </p>
                </div>
                <button
                  onClick={() => handleAccept(task._id)}
                  disabled={!isVerified || accepting === task._id}
                  title={!isVerified ? 'Admin verification required to accept tasks' : undefined}
                  className="btn btn-primary w-full"
                >
                  {accepting === task._id ? 'Accepting...' : isVerified ? 'Accept Task' : 'Verification Required'}
                </button>
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
};

export const VolunteerAssignmentsPage = () => {
  const { refetch } = useAuth();
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [qrModal, setQrModal] = useState(null);
  const [qrData, setQrData] = useState(null);
  const [deliveryModal, setDeliveryModal] = useState(null);
  const [deliveryCode, setDeliveryCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [proofModal, setProofModal] = useState(null);
  const [proofForm, setProofForm] = useState({ quantityReceived: '', ngoRepName: '', foodConditionOk: true, deliveryLat: '', deliveryLng: '' });
  const [proofFile, setProofFile] = useState(null);
  const [proofPreview, setProofPreview] = useState('');
  const [submittingProof, setSubmittingProof] = useState(false);
  const [locatingProof, setLocatingProof] = useState(false);
  const locationIntervals = useRef({});

  const fetchAssignments = () => {
    setLoading(true);
    volunteerApi.getAssignments().then(({ data }) => setAssignments(data.assignments)).catch(() => {}).finally(() => setLoading(false));
  };

  useEffect(() => { fetchAssignments(); }, []);

  // Start/stop GPS sharing per active assignment (cleanly resets interval registry)
  useEffect(() => {
    const activeStatuses = ['assigned', 'accepted', 'pickup_in_progress', 'picked_up', 'in_transit', 'delayed'];
    const activeIds = new Set();

    assignments.forEach(a => {
      if (activeStatuses.includes(a.status)) {
        activeIds.add(a._id);
        if (!locationIntervals.current[a._id]) {
          const pushLocation = () => {
            navigator.geolocation?.getCurrentPosition(
              (pos) => {
                volunteerApi.updateLocation(a._id, pos.coords.latitude, pos.coords.longitude).catch(() => {});
              },
              () => {}
            );
          };
          pushLocation();
          locationIntervals.current[a._id] = setInterval(pushLocation, 15000);
        }
      }
    });

    Object.keys(locationIntervals.current).forEach((id) => {
      if (!activeIds.has(id)) {
        clearInterval(locationIntervals.current[id]);
        delete locationIntervals.current[id];
      }
    });

    return () => {
      Object.values(locationIntervals.current).forEach(clearInterval);
      locationIntervals.current = {};
    };
  }, [assignments]);

  const openQR = async (assignment) => {
    try {
      const { data } = await volunteerApi.getQR(assignment._id);
      setQrData(data);
      setQrModal(assignment);
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  const handleDeliveryConfirm = async () => {
    setVerifying(true);
    try {
      const { data } = await volunteerApi.verifyDelivery(deliveryModal._id, deliveryCode.trim());
      const pts = data.pointsAwarded ? `+${data.pointsAwarded} pts` : '';
      const amt = data.payment?.totalAmount ? `₹${data.payment.totalAmount} earned` : '';
      const extras = [pts, amt].filter(Boolean).join(', ');
      toast.success(`Delivery confirmed!${extras ? ` (${extras})` : ''} Upload delivery proof below.`);
      setDeliveryModal(null);
      setDeliveryCode('');
      fetchAssignments();
      refetch?.();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setVerifying(false); }
  };

  const openProofModal = (a) => {
    setProofModal(a);
    setProofFile(null);
    setProofPreview(a.proofPhoto ? getUploadUrl(a.proofPhoto) : '');
    setProofForm({
      quantityReceived: a.quantityReceived ?? a.quantityDispatched ?? a.donationId?.quantity ?? '',
      ngoRepName: a.deliveryNgoConfirmedBy || '',
      foodConditionOk: a.foodConditionOk ?? true,
      deliveryLat: a.deliveryGps?.lat ?? '',
      deliveryLng: a.deliveryGps?.lng ?? '',
    });
    if (!a.deliveryGps?.lat && navigator.geolocation) {
      setLocatingProof(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setProofForm(p => ({ ...p, deliveryLat: pos.coords.latitude, deliveryLng: pos.coords.longitude }));
          setLocatingProof(false);
        },
        () => setLocatingProof(false)
      );
    }
  };

  const captureProofGps = () => {
    if (!navigator.geolocation) return toast.error('Geolocation not supported');
    setLocatingProof(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setProofForm(p => ({ ...p, deliveryLat: pos.coords.latitude, deliveryLng: pos.coords.longitude }));
        setLocatingProof(false);
        toast.success('Delivery GPS captured');
      },
      () => {
        setLocatingProof(false);
        toast.error('Could not capture GPS location');
      }
    );
  };

  const handleProofSubmit = async (e) => {
    e.preventDefault();
    setSubmittingProof(true);
    try {
      const fd = new FormData();
      if (proofFile) fd.append('proofPhoto', proofFile);
      if (proofForm.quantityReceived !== '') fd.append('quantityReceived', proofForm.quantityReceived);
      if (proofForm.ngoRepName.trim()) fd.append('ngoRepName', proofForm.ngoRepName.trim());
      fd.append('foodConditionOk', String(proofForm.foodConditionOk));
      if (proofForm.deliveryLat !== '' && proofForm.deliveryLng !== '') {
        fd.append('deliveryLat', proofForm.deliveryLat);
        fd.append('deliveryLng', proofForm.deliveryLng);
      }
      await volunteerApi.submitProof(proofModal._id, fd);
      toast.success('Delivery proof recorded!');
      setProofModal(null);
      setProofFile(null);
      setProofPreview('');
      fetchAssignments();
      refetch?.();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSubmittingProof(false); }
  };

  const getNgoMapsLink = (a) => {
    const coords = a.claimId?.ngoId?.location?.coordinates;
    if (coords && coords[0] !== 0) return `https://www.google.com/maps/dir/?api=1&destination=${coords[1]},${coords[0]}`;
    return null;
  };

  return (
    <div>
      <div className="page-header"><h1 className="page-title">My Assignments</h1></div>

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        assignments.length === 0 ? (
          <EmptyState icon={Truck} title="No assignments yet" description="Accept a task from the available tasks page." />
        ) : (
          <div className="space-y-4">
            {assignments.map(a => {
              const mapsLink = getNgoMapsLink(a);
              return (
                <div key={a._id} className="card">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h3 className="font-semibold">{a.donationId?.title}</h3>
                      <p className="text-sm text-gray-500">📍 Pickup: {a.donationId?.pickupAddress}</p>
                    </div>
                    <StatusBadge status={a.status} />
                  </div>

                  {/* Delivery destination */}
                  {a.claimId?.ngoId && (
                    <div className="p-3 bg-blue-50 rounded-xl mb-3 text-sm">
                      <p className="font-medium text-blue-800">🏢 Deliver to: {a.claimId.ngoId.name}</p>
                      {a.claimId.ngoId.location?.address && (
                        <p className="text-blue-600 mt-0.5">{a.claimId.ngoId.location.address}, {a.claimId.ngoId.location.city}</p>
                      )}
                      {mapsLink && (
                        <a href={mapsLink} target="_blank" rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 mt-2 text-xs text-blue-700 font-medium hover:underline">
                          <Navigation className="w-3 h-3" /> Navigate to NGO
                        </a>
                      )}
                    </div>
                  )}

                  <p className="text-xs text-gray-400 mb-3">📅 Assigned: {formatDateTime(a.createdAt)}</p>

                  <div className="flex flex-wrap gap-2">
                    {/* Step 1: Show QR to donor for pickup */}
                    {!a.pickupVerifiedAt && ['assigned', 'accepted', 'pickup_in_progress'].includes(a.status) && (
                      <button onClick={() => openQR(a)} className="btn btn-primary btn-sm flex items-center gap-1">
                        <QrCode className="w-4 h-4" /> Show QR to Donor
                      </button>
                    )}

                    {/* Step 2: After pickup confirmed, go deliver and enter NGO's 6-digit code */}
                    {a.pickupVerifiedAt && !a.deliveryVerifiedAt && (
                      <button onClick={() => { setDeliveryModal(a); setDeliveryCode(''); }} className="btn btn-primary btn-sm flex items-center gap-1">
                        <CheckCircle className="w-4 h-4" /> Enter Delivery Code
                      </button>
                    )}

                    {a.status === 'completed' && (
                      <>
                        <span className="text-sm text-forest-600 font-medium flex items-center gap-1">
                          <CheckCircle className="w-4 h-4" /> Completed
                        </span>
                        <button onClick={() => openProofModal(a)} className="btn btn-secondary btn-sm flex items-center gap-1">
                          <Camera className="w-4 h-4" /> {a.proofPhoto ? 'Update Proof' : 'Upload Delivery Proof'}
                        </button>
                      </>
                    )}
                  </div>

                  {/* Delivery Proof summary */}
                  {a.status === 'completed' && (a.proofPhoto || a.quantityReceived !== undefined || a.deliveryNgoConfirmedBy) && (
                    <div className="mt-3 p-3 bg-forest-50 border border-forest-100 rounded-xl flex items-start gap-3 text-xs text-forest-900">
                      {a.proofPhoto && (
                        <a href={getUploadUrl(a.proofPhoto)} target="_blank" rel="noopener noreferrer" className="flex-shrink-0">
                          <img src={getUploadUrl(a.proofPhoto)} alt="Delivery proof" className="w-16 h-16 object-cover rounded-lg border border-forest-200" />
                        </a>
                      )}
                      <div className="space-y-0.5">
                        <p className="font-semibold">Proof of Delivery Recorded</p>
                        {a.quantityReceived !== undefined && <p>Quantity received: {a.quantityReceived} {a.donationId?.quantityUnit || ''}</p>}
                        {a.deliveryNgoConfirmedBy && <p>NGO Rep: {a.deliveryNgoConfirmedBy}</p>}
                        {a.deliveryGps?.lat && <p className="text-forest-600 font-mono">GPS: {a.deliveryGps.lat.toFixed(4)}, {a.deliveryGps.lng.toFixed(4)}</p>}
                      </div>
                    </div>
                  )}

                  {/* Earnings / legacy fee info */}
                  {a.status === 'completed' && (
                    <div className="mt-3 p-3 rounded-xl text-sm flex items-center justify-between gap-2 bg-gray-50 text-gray-600">
                      <span className="flex items-center gap-2">
                        <Wallet className="w-4 h-4 text-forest-600 flex-shrink-0" />
                        {a.feeStatus === 'paid' && !a.paymentId
                          ? <span>Legacy fee received: <strong>₹{a.volunteerFee}</strong>{a.feeNote ? ` — ${a.feeNote}` : ''}</span>
                          : <span>Delivery earnings are tracked in Earnings &amp; Payouts</span>}
                      </span>
                      <Link to="/volunteer/earnings" className="text-xs text-forest-700 font-medium hover:underline">
                        View Earnings →
                      </Link>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      )}

      {/* QR Modal — volunteer shows to donor */}
      <Modal isOpen={!!qrModal} onClose={() => { setQrModal(null); setQrData(null); }} title="Show QR to Donor" size="sm">
        {qrData && (
          <div className="text-center space-y-4">
            <p className="text-sm text-gray-500">Show this QR to the donor to scan with their camera, or share the 6-character code below.</p>
            <div className="flex justify-center p-4 bg-white border-2 border-gray-200 rounded-xl">
              <img src={qrData.qrCode} alt="Pickup QR Code" className="w-52 h-52" />
            </div>
            <div className="p-3 bg-forest-50 border border-forest-200 rounded-xl">
              <p className="text-xs text-forest-700 mb-1">6-Character Pickup Code (if camera unavailable)</p>
              <p className="font-mono text-2xl font-bold tracking-widest text-forest-900 select-all">
                {qrData.shortCode || qrData.token?.slice(0, 6).toUpperCase()}
              </p>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(qrData.shortCode || qrData.token?.slice(0, 6).toUpperCase() || '');
                  toast.success('Pickup code copied!');
                }}
                className="mt-1.5 text-xs text-forest-700 underline hover:text-forest-900"
              >
                Copy code
              </button>
            </div>
            <p className="text-xs text-gray-400">Expires: {formatDateTime(qrData.expiresAt)}</p>
            <Alert type="warning" message="Show this only to the donor at the pickup location." />
          </div>
        )}
      </Modal>

      {/* Delivery Code Modal — volunteer enters 6-digit code given by NGO */}
      <Modal isOpen={!!deliveryModal} onClose={() => setDeliveryModal(null)} title="Confirm Delivery" size="sm">
        <div className="space-y-4">
          <div className="p-3 bg-blue-50 rounded-xl text-sm text-blue-800">
            <p className="font-medium">You are at the NGO location.</p>
            <p className="mt-1">Ask the NGO staff for their 6-digit delivery code and enter it below to confirm the food has been delivered.</p>
          </div>
          <div className="form-group">
            <label className="label">6-Digit Delivery Code</label>
            <input
              className="input font-mono text-2xl text-center tracking-widest"
              value={deliveryCode}
              onChange={e => setDeliveryCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              maxLength={6}
              autoFocus
            />
          </div>
          <div className="flex gap-3">
            <button className="btn btn-secondary flex-1" onClick={() => setDeliveryModal(null)}>Cancel</button>
            <button className="btn btn-primary flex-1" onClick={handleDeliveryConfirm}
              disabled={verifying || deliveryCode.length !== 6}>
              {verifying ? 'Confirming...' : 'Confirm Delivery'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Delivery Proof Modal */}
      <Modal isOpen={!!proofModal} onClose={() => { setProofModal(null); setProofFile(null); setProofPreview(''); }} title="Upload Delivery Proof" size="md">
        {proofModal && (
          <form onSubmit={handleProofSubmit} className="space-y-4">
            <div className="p-3 bg-forest-50 rounded-xl text-sm text-forest-800">
              Record photo proof and handover details for <strong>{proofModal.donationId?.title}</strong>.
            </div>
            <div className="form-group">
              <label className="label">Proof Photo (JPG, PNG, WebP)</label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="input"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  setProofFile(file);
                  setProofPreview(file ? URL.createObjectURL(file) : (proofModal.proofPhoto ? getUploadUrl(proofModal.proofPhoto) : ''));
                }}
              />
              {proofPreview && (
                <img src={proofPreview} alt="Preview" className="mt-2 w-full h-40 object-cover rounded-xl border border-gray-200" />
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="form-group">
                <label className="label">Quantity Received ({proofModal.donationId?.quantityUnit || 'units'})</label>
                <input
                  className="input"
                  type="number"
                  min="0"
                  step="0.1"
                  value={proofForm.quantityReceived}
                  onChange={e => setProofForm(p => ({ ...p, quantityReceived: e.target.value }))}
                  placeholder="e.g. 10"
                />
              </div>
              <div className="form-group">
                <label className="label">NGO Representative Name</label>
                <input
                  className="input"
                  value={proofForm.ngoRepName}
                  onChange={e => setProofForm(p => ({ ...p, ngoRepName: e.target.value }))}
                  placeholder="Staff member name"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={proofForm.foodConditionOk}
                onChange={e => setProofForm(p => ({ ...p, foodConditionOk: e.target.checked }))}
                className="w-4 h-4 text-forest-600 rounded"
              />
              <span className="text-sm text-gray-700">Food delivered in good, safe condition</span>
            </label>
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl text-xs">
              <span className="text-gray-600">
                {proofForm.deliveryLat !== '' && proofForm.deliveryLng !== ''
                  ? `📍 GPS: ${Number(proofForm.deliveryLat).toFixed(5)}, ${Number(proofForm.deliveryLng).toFixed(5)}`
                  : 'GPS coordinates not captured yet'}
              </span>
              <button type="button" onClick={captureProofGps} disabled={locatingProof} className="btn btn-secondary btn-sm flex items-center gap-1">
                <LocateFixed className="w-3.5 h-3.5" /> {locatingProof ? 'Locating...' : 'Capture GPS'}
              </button>
            </div>
            <div className="flex gap-3">
              <button type="button" className="btn btn-secondary flex-1" onClick={() => setProofModal(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary flex-1" disabled={submittingProof}>
                {submittingProof ? 'Uploading...' : 'Save Delivery Proof'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

export const VolunteerEarningsPage = () => {
  const { user, refetch } = useAuth();
  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [payoutModal, setPayoutModal] = useState(null);
  const [payoutModalMode, setPayoutModalMode] = useState('request'); // 'request' | 'update'
  const [payoutForm, setPayoutForm] = useState({
    payoutMethod: user?.volunteerProfile?.payoutMethod || 'upi',
    payoutHandle: user?.volunteerProfile?.payoutHandle || '',
  });
  const [submitting, setSubmitting] = useState(false);

  const fetchEarnings = () => {
    setLoading(true);
    volunteerApi.getEarnings({ page, limit: 15, status: statusFilter || undefined })
      .then(({ data }) => {
        setPayments(data.payments || []);
        setSummary(data.summary || []);
        setPages(data.pages || 1);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchEarnings(); }, [page, statusFilter]);

  const sumBy = (statuses) => summary
    .filter(s => statuses.includes(s._id))
    .reduce((acc, s) => acc + (s.total || 0), 0);

  const openPayoutModal = (p, mode = 'request') => {
    setPayoutModal(p);
    setPayoutModalMode(mode);
    setPayoutForm({
      payoutMethod: mode === 'update' ? (p.payoutMethod === 'cash' ? 'upi' : (p.payoutMethod || 'upi')) : (p.payoutMethod || user?.volunteerProfile?.payoutMethod || 'upi'),
      payoutHandle: p.payoutDetails || user?.volunteerProfile?.payoutHandle || '',
    });
  };

  const handleRequestPayout = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (payoutModalMode === 'update') {
        await volunteerApi.updatePayoutDetails(payoutModal._id, payoutForm);
        toast.success('UPI / payout details securely shared with the NGO!');
      } else {
        await volunteerApi.requestPayout(payoutModal._id, payoutForm);
        toast.success('Payout request submitted for admin review!');
      }
      setPayoutModal(null);
      fetchEarnings();
      refetch?.();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSubmitting(false); }
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Earnings &amp; Payouts</h1>
        <p className="page-subtitle">Delivery earnings — request payout for Admin approval, then receive direct payment from the NGO</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {[
          { label: 'Available', value: `₹${sumBy(['available']).toFixed(2)}`, icon: Wallet, color: 'bg-green-100 text-green-600' },
          { label: 'Requested / Approved', value: `₹${sumBy(['payout_requested', 'approved', 'processing']).toFixed(2)}`, icon: Clock, color: 'bg-yellow-100 text-yellow-600' },
          { label: 'Total Paid', value: `₹${sumBy(['paid']).toFixed(2)}`, icon: CheckCircle, color: 'bg-forest-100 text-forest-600' },
          { label: 'On Hold', value: `₹${sumBy(['on_hold']).toFixed(2)}`, icon: DollarSign, color: 'bg-orange-100 text-orange-600' },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="stat-card">
            <div className={`stat-icon ${color}`}><Icon className="w-5 h-5" /></div>
            <div><div className="stat-value text-xl">{value}</div><div className="stat-label">{label}</div></div>
          </div>
        ))}
      </div>

      <div className="flex gap-2 mb-4 flex-wrap">
        {['', 'available', 'payout_requested', 'approved', 'paid', 'on_hold', 'rejected'].map(s => (
          <button key={s} onClick={() => { setStatusFilter(s); setPage(1); }}
            className={`btn btn-sm ${statusFilter === s ? 'btn-primary' : 'btn-secondary'}`}>
            {s ? s.replace(/_/g, ' ') : 'All'}
          </button>
        ))}
      </div>

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        payments.length === 0 ? (
          <EmptyState icon={Wallet} title="No earnings yet" description="Complete verified deliveries to unlock earnings and request payouts." />
        ) : (
          <div className="space-y-3">
            {payments.map(p => (
              <div key={p._id} className="card">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <h3 className="font-semibold text-gray-900">{p.donationId?.title || 'Delivery'}</h3>
                    <p className="text-xs text-gray-400 mt-0.5">{formatDateTime(p.createdAt)}</p>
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
                  <p className="text-xs text-blue-700 mt-3">
                    ✅ Approved by Admin — waiting for <strong>{p.ngoId?.name || p.assignmentId?.claimId?.ngoId?.name || 'the NGO'}</strong> to transfer ₹{p.totalAmount} to you.
                  </p>
                )}
                {p.status === 'paid' && p.paymentRef && (
                  <p className="text-xs text-forest-700 mt-3">
                    ✅ Paid{p.paidBy?.name ? ` by ${p.paidBy.name}` : ''} on {formatDateTime(p.paidAt)} · Ref: <span className="font-mono">{p.paymentRef}</span>
                  </p>
                )}
                {p.status === 'rejected' && p.rejectionReason && (
                  <p className="text-xs text-red-600 mt-3">Rejected: {p.rejectionReason}</p>
                )}
                {p.status === 'on_hold' && p.holdReason && (
                  <p className="text-xs text-orange-600 mt-3">On hold: {p.holdReason}</p>
                )}

                {['available', 'rejected'].includes(p.status) && (
                  <div className="mt-3">
                    <button onClick={() => openPayoutModal(p, 'request')} className="btn btn-primary btn-sm">
                      {p.status === 'rejected' ? 'Re-submit Payout Request' : 'Request Payout'}
                    </button>
                  </div>
                )}

                {['payout_requested', 'approved'].includes(p.status) && (
                  <div className="mt-3 flex items-center justify-between gap-2 flex-wrap p-2.5 bg-gray-50 rounded-xl border border-gray-200">
                    <p className="text-xs text-gray-600">
                      🔒 {p.payoutDetails
                        ? <>Encrypted payout details saved (<span className="font-mono font-medium">{p.payoutDetails}</span>) — shared only with <strong>{p.ngoId?.name || p.assignmentId?.claimId?.ngoId?.name || 'the NGO'}</strong> once approved.</>
                        : <>No UPI ID shared yet. Share your UPI ID securely so <strong>{p.ngoId?.name || p.assignmentId?.claimId?.ngoId?.name || 'the NGO'}</strong> can pay you remotely even after you leave.</>}
                    </p>
                    <button onClick={() => openPayoutModal(p, 'update')} className="btn btn-secondary btn-sm">
                      {p.payoutDetails ? 'Update UPI ID' : 'Share UPI ID with NGO'}
                    </button>
                  </div>
                )}
              </div>
            ))}
            <Pagination page={page} pages={pages} onPage={setPage} />
          </div>
        )
      )}

      <Modal
        isOpen={!!payoutModal}
        onClose={() => setPayoutModal(null)}
        title={payoutModalMode === 'update' ? 'Share UPI ID Securely with NGO' : 'Request Payout'}
        size="sm"
      >
        {payoutModal && (
          <form onSubmit={handleRequestPayout} className="space-y-4">
            <div className="p-3 bg-forest-50 rounded-xl text-sm text-forest-800 space-y-1">
              <p>
                {payoutModalMode === 'update' ? 'Share secure payout details for' : 'Request payout of'}{' '}
                <strong>₹{payoutModal.totalAmount}</strong> ({payoutModal.donationId?.title}).
              </p>
              <p className="text-xs text-forest-700">
                🔒 Your UPI ID is encrypted at rest and unlocked <strong>only for {payoutModal.ngoId?.name || payoutModal.assignmentId?.claimId?.ngoId?.name || 'this NGO'}</strong> after Admin approval.
              </p>
            </div>
            <div className="form-group">
              <label className="label">Payout Method</label>
              <select className="input" value={payoutForm.payoutMethod} onChange={e => setPayoutForm(p => ({ ...p, payoutMethod: e.target.value }))}>
                <option value="upi">UPI (Recommended — NGO can pay remotely)</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cash">Cash (In-person)</option>
              </select>
            </div>
            {payoutForm.payoutMethod !== 'cash' ? (
              <div className="form-group">
                <label className="label">{payoutForm.payoutMethod === 'upi' ? 'UPI ID *' : 'Masked Bank Account / IFSC Ref *'}</label>
                <input
                  className="input font-mono"
                  required
                  value={payoutForm.payoutHandle}
                  onChange={e => setPayoutForm(p => ({ ...p, payoutHandle: e.target.value }))}
                  placeholder={payoutForm.payoutMethod === 'upi' ? 'e.g. name@okaxis' : 'e.g. HDFC ****1234'}
                />
              </div>
            ) : (
              <div className="form-group">
                <label className="label">Backup UPI ID (optional — if Admin approves after you leave)</label>
                <input
                  className="input font-mono"
                  value={payoutForm.payoutHandle}
                  onChange={e => setPayoutForm(p => ({ ...p, payoutHandle: e.target.value }))}
                  placeholder="e.g. name@okaxis"
                />
              </div>
            )}
            <div className="flex gap-3">
              <button type="button" className="btn btn-secondary flex-1" onClick={() => setPayoutModal(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary flex-1" disabled={submitting}>
                {submitting ? 'Saving...' : payoutModalMode === 'update' ? 'Save & Share with NGO' : 'Submit Request'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

export const VolunteerRewardsPage = () => {
  const { user } = useAuth();
  const [achievements, setAchievements] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [totalPoints, setTotalPoints] = useState(user?.impactScore || 0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [certModal, setCertModal] = useState(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      volunteerApi.getAchievements(),
      volunteerApi.getPoints({ page, limit: 20 }),
    ]).then(([achRes, ptsRes]) => {
      setAchievements(achRes.data.achievements || []);
      setTransactions(ptsRes.data.transactions || []);
      setTotalPoints(ptsRes.data.totalPoints ?? user?.impactScore ?? 0);
      setPages(ptsRes.data.pages || 1);
    }).catch(() => {}).finally(() => setLoading(false));
  }, [page]);

  return (
    <div className="space-y-6">
      <div className="page-header flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="page-title">Points &amp; Achievements</h1>
          <p className="page-subtitle">Your impact history, milestone badges, and recognition certificates</p>
        </div>
        <div className="px-4 py-2 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2">
          <Star className="w-5 h-5 fill-amber-400 text-amber-500" />
          <div>
            <p className="text-xs text-amber-700">Total Impact Points</p>
            <p className="text-xl font-bold text-amber-900 leading-none">{totalPoints}</p>
          </div>
        </div>
      </div>

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        <>
          <div className="card">
            <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Award className="w-5 h-5 text-forest-600" /> Achievements &amp; Badges
            </h3>
            {achievements.length === 0 ? (
              <p className="text-sm text-gray-400">No achievements configured yet.</p>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {achievements.map(ach => (
                  <div key={ach._id} className={`p-4 rounded-xl border ${ach.isEarned ? 'bg-forest-50 border-forest-200' : 'bg-gray-50 border-gray-200'}`}>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <span className="text-3xl">{ach.icon || '🏅'}</span>
                      {ach.isEarned ? (
                        <span className="badge badge-green">Earned</span>
                      ) : (
                        <span className="badge badge-gray">{ach.progress?.pct || 0}%</span>
                      )}
                    </div>
                    <h4 className="font-semibold text-gray-900 text-sm">{ach.title}</h4>
                    <p className="text-xs text-gray-500 mt-0.5">{ach.description}</p>
                    {ach.pointsReward > 0 && (
                      <p className="text-xs text-amber-600 font-medium mt-1">+{ach.pointsReward} bonus points</p>
                    )}
                    <div className="mt-3">
                      <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                        <div className="h-full bg-forest-600 rounded-full transition-all" style={{ width: `${ach.progress?.pct || 0}%` }} />
                      </div>
                      <p className="text-xs text-gray-400 mt-1">
                        {ach.progress?.current || 0} / {ach.progress?.threshold || 0}
                        {ach.isEarned && ach.earnedAt ? ` · Earned ${formatDate(ach.earnedAt)}` : ''}
                      </p>
                    </div>
                    {ach.isEarned && ach.isCertificate && (
                      <button onClick={() => setCertModal(ach)} className="btn btn-secondary btn-sm w-full mt-3 flex items-center justify-center gap-1">
                        <Printer className="w-3.5 h-3.5" /> View / Print Certificate
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <h3 className="font-semibold text-gray-900 mb-4">Impact Points History</h3>
            {transactions.length === 0 ? (
              <EmptyState icon={Star} title="No points transactions yet" description="Complete verified food deliveries to earn impact points." />
            ) : (
              <>
                <div className="table-wrapper">
                  <table className="table">
                    <thead><tr><th>Date</th><th>Reason</th><th>Description</th><th>Points</th></tr></thead>
                    <tbody>
                      {transactions.map(tx => (
                        <tr key={tx._id}>
                          <td className="text-xs">{formatDateTime(tx.createdAt)}</td>
                          <td><code className="text-xs bg-gray-100 px-1.5 py-0.5 rounded">{tx.reason}</code></td>
                          <td className="text-sm text-gray-600">{tx.description || '—'}</td>
                          <td className={`font-semibold ${tx.points >= 0 ? 'text-forest-700' : 'text-red-600'}`}>
                            {tx.points >= 0 ? `+${tx.points}` : tx.points}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination page={page} pages={pages} onPage={setPage} />
              </>
            )}
          </div>
        </>
      )}

      {/* Printable Certificate Modal */}
      <Modal isOpen={!!certModal} onClose={() => setCertModal(null)} title="Volunteer Recognition Certificate" size="lg">
        {certModal && (
          <div className="space-y-4">
            <div className="p-8 border-4 border-double border-forest-700 rounded-2xl bg-gradient-to-br from-forest-50 to-white text-center space-y-4">
              <p className="text-xs uppercase tracking-widest text-forest-600 font-semibold">Smart Food Rescue Platform</p>
              <h2 className="text-2xl font-bold text-forest-900">Certificate of Recognition</h2>
              <p className="text-sm text-gray-600">This certifies that</p>
              <p className="text-3xl font-bold text-gray-900">{user?.name}</p>
              <p className="text-sm text-gray-600">has earned the milestone achievement</p>
              <div className="inline-flex items-center gap-2 px-4 py-2 bg-forest-100 text-forest-800 rounded-full font-semibold">
                <span>{certModal.icon}</span>
                <span>{certModal.title}</span>
              </div>
              <p className="text-xs text-gray-500 max-w-md mx-auto">{certModal.description}</p>
              <div className="pt-4 border-t border-forest-200 flex justify-between text-xs text-gray-500">
                <span>Awarded on: {formatDate(certModal.earnedAt)}</span>
                <span>Total Impact Points: {totalPoints}</span>
              </div>
            </div>
            <div className="flex gap-3 justify-end">
              <button className="btn btn-secondary" onClick={() => setCertModal(null)}>Close</button>
              <button className="btn btn-primary flex items-center gap-2" onClick={() => window.print()}>
                <Printer className="w-4 h-4" /> Print / Save as PDF
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
