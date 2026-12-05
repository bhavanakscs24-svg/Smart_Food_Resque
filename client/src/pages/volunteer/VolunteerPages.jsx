import { useState, useEffect, useRef } from 'react';
import { volunteerApi } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { Truck, CheckCircle, Clock, Star, QrCode, MapPin, Navigation, DollarSign } from 'lucide-react';
import { Spinner, EmptyState, Modal, Alert } from '../../components/ui';
import { STATUS_COLORS, STATUS_LABELS, formatDateTime, getErrorMessage, timeLeft } from '../../utils/helpers';
import toast from 'react-hot-toast';

export const VolunteerDashboard = () => {
  const { user } = useAuth();
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    volunteerApi.getAssignments().then(({ data }) => setAssignments(data.assignments)).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const active = assignments.filter(a => !['completed', 'cancelled'].includes(a.status));
  const completed = assignments.filter(a => a.status === 'completed');
  const totalEarned = assignments.filter(a => a.feeStatus === 'paid').reduce((s, a) => s + (a.volunteerFee || 0), 0);
  const pendingFee = assignments.filter(a => a.feeStatus === 'pending').reduce((s, a) => s + (a.volunteerFee || 0), 0);

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Welcome, {user?.name} 👋</h1>
        <p className="page-subtitle">Help rescue food by picking up and delivering donations</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-8">
        {[
          { icon: Truck, label: 'Active Tasks', value: active.length, color: 'bg-blue-100 text-blue-600' },
          { icon: CheckCircle, label: 'Completed', value: completed.length, color: 'bg-forest-100 text-forest-600' },
          { icon: Star, label: 'Impact Score', value: user?.impactScore || 0, color: 'bg-amber-100 text-amber-600' },
          { icon: DollarSign, label: 'Total Earned', value: `₹${totalEarned}`, color: 'bg-green-100 text-green-600' },
          { icon: Clock, label: 'Pending Pay', value: `₹${pendingFee}`, color: 'bg-orange-100 text-orange-600' },
        ].map(({ icon: Icon, label, value, color }) => (
          <div key={label} className="stat-card">
            <div className={`stat-icon ${color}`}><Icon className="w-6 h-6" /></div>
            <div><div className="stat-value">{value}</div><div className="stat-label">{label}</div></div>
          </div>
        ))}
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
                  <span className={STATUS_COLORS[a.status]}>{STATUS_LABELS[a.status]}</span>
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
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(null);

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
        <p className="page-subtitle">Claimed donations waiting for a volunteer pickup</p>
      </div>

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
                  <p>⏰ {timeLeft(task.availableUntil)}</p>
                  <p>👤 Donor: {task.donorId?.name}</p>
                  <p className={`text-xs font-medium px-2 py-0.5 rounded-full inline-block ${
                    task.status === 'claimed' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'
                  }`}>{task.status === 'claimed' ? '✅ Claim approved' : '⏳ Awaiting donor approval'}</p>
                </div>
                <button onClick={() => handleAccept(task._id)} disabled={accepting === task._id} className="btn btn-primary w-full">
                  {accepting === task._id ? 'Accepting...' : 'Accept Task'}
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
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [qrModal, setQrModal] = useState(null);
  const [qrData, setQrData] = useState(null);
  const [deliveryModal, setDeliveryModal] = useState(null);
  const [deliveryCode, setDeliveryCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const locationIntervals = useRef({});

  const fetchAssignments = () => {
    setLoading(true);
    volunteerApi.getAssignments().then(({ data }) => setAssignments(data.assignments)).catch(() => {}).finally(() => setLoading(false));
  };

  useEffect(() => { fetchAssignments(); }, []);

  // Start/stop GPS sharing per active assignment
  useEffect(() => {
    assignments.forEach(a => {
      const active = ['assigned', 'accepted', 'pickup_in_progress', 'picked_up'].includes(a.status);
      if (active && !locationIntervals.current[a._id]) {
        const pushLocation = () => {
          navigator.geolocation?.getCurrentPosition(pos => {
            volunteerApi.updateLocation(a._id, pos.coords.latitude, pos.coords.longitude).catch(() => {});
          });
        };
        pushLocation();
        locationIntervals.current[a._id] = setInterval(pushLocation, 15000);
      } else if (!active && locationIntervals.current[a._id]) {
        clearInterval(locationIntervals.current[a._id]);
        delete locationIntervals.current[a._id];
      }
    });
    return () => Object.values(locationIntervals.current).forEach(clearInterval);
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
      await volunteerApi.verifyDelivery(deliveryModal._id, deliveryCode.trim());
      toast.success('Delivery confirmed! +10 impact points earned.');
      setDeliveryModal(null);
      setDeliveryCode('');
      fetchAssignments();
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setVerifying(false); }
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
                    <span className={STATUS_COLORS[a.status]}>{STATUS_LABELS[a.status]}</span>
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
                      <span className="text-sm text-forest-600 font-medium flex items-center gap-1">
                        <CheckCircle className="w-4 h-4" /> Completed
                      </span>
                    )}
                  </div>

                  {/* Fee info */}
                  {a.status === 'completed' && (
                    <div className={`mt-3 p-3 rounded-xl text-sm flex items-center gap-2 ${
                      a.feeStatus === 'paid' ? 'bg-green-50 text-green-700' :
                      a.feeStatus === 'pending' ? 'bg-orange-50 text-orange-700' :
                      'bg-gray-50 text-gray-500'
                    }`}>
                      <DollarSign className="w-4 h-4 flex-shrink-0" />
                      {a.feeStatus === 'paid' && <span>Payment received: <strong>₹{a.volunteerFee}</strong>{a.feeNote ? ` — ${a.feeNote}` : ''}</span>}
                      {a.feeStatus === 'pending' && <span>Payment pending: <strong>₹{a.volunteerFee}</strong></span>}
                      {a.feeStatus === 'none' && <span>No payment set for this delivery</span>}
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
            <p className="text-sm text-gray-500">Show this screen to the donor. They will enter the token to confirm handover.</p>
            <div className="flex justify-center p-4 bg-white border-2 border-gray-200 rounded-xl">
              <img src={qrData.qrCode} alt="Pickup QR Code" className="w-48 h-48" />
            </div>
            <div className="p-3 bg-gray-50 rounded-xl">
              <p className="text-xs text-gray-400 mb-1">Token (donor types this manually)</p>
              <p className="font-mono text-xs text-gray-700 break-all select-all">{qrData.token}</p>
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
    </div>
  );
};
