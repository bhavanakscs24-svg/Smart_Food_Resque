import { useState, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useAuth } from '../context/AuthContext';
import { authApi } from '../api';
import { LocateFixed, Eye, EyeOff } from 'lucide-react';
import { getErrorMessage } from '../utils/helpers';
import toast from 'react-hot-toast';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const LocPicker = ({ coords, onChange }) => {
  useMapEvents({ click(e) { onChange([e.latlng.lng, e.latlng.lat]); } });
  return coords ? <Marker position={[coords[1], coords[0]]} /> : null;
};

const ProfilePage = () => {
  const { user, updateUser } = useAuth();

  // --- Personal info state ---
  const [info, setInfo] = useState({
    name: user?.name || '',
    phone: user?.volunteerProfile?.phone || user?.orgProfile?.phone || '',
    serviceArea: user?.volunteerProfile?.serviceArea || '',
    transportType: user?.volunteerProfile?.transportType || 'motorcycle',
    maxCapacityKg: user?.volunteerProfile?.maxCapacityKg ?? 10,
    isAvailable: user?.volunteerProfile?.isAvailable ?? true,
    payoutMethod: user?.volunteerProfile?.payoutMethod || 'upi',
    payoutHandle: user?.volunteerProfile?.payoutHandle || '',
  });
  const [savingInfo, setSavingInfo] = useState(false);

  // --- Location state ---
  const defaultCoords = user?.location?.coordinates?.length && user.location.coordinates[0] !== 0
    ? user.location.coordinates : [77.5946, 12.9716];
  const [coords, setCoords] = useState(defaultCoords);
  const [address, setAddress] = useState(user?.location?.address || '');
  const [city, setCity] = useState(user?.location?.city || '');
  const [locating, setLocating] = useState(false);
  const [savingLoc, setSavingLoc] = useState(false);

  // --- Password state ---
  const [pwd, setPwd] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [showPwd, setShowPwd] = useState({ current: false, new: false });
  const [savingPwd, setSavingPwd] = useState(false);

  // Auto-detect location on mount if not set
  useEffect(() => {
    if (coords[0] === 77.5946 && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setCoords([pos.coords.longitude, pos.coords.latitude]),
        () => {}
      );
    }
  }, []);

  const detectLocation = () => {
    if (!navigator.geolocation) return toast.error('Geolocation not supported');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setCoords([pos.coords.longitude, pos.coords.latitude]); setLocating(false); toast.success('Location detected!'); },
      () => { setLocating(false); toast.error('Could not detect location'); }
    );
  };

  const handleSaveInfo = async (e) => {
    e.preventDefault();
    setSavingInfo(true);
    try {
      const updates = { name: info.name };
      if (user.role === 'volunteer') {
        updates.volunteerProfile = {
          phone: info.phone,
          serviceArea: info.serviceArea,
          transportType: info.transportType,
          maxCapacityKg: Number(info.maxCapacityKg) || 10,
          isAvailable: info.isAvailable,
          payoutMethod: info.payoutMethod,
          payoutHandle: info.payoutHandle,
        };
      }
      if (user.role === 'ngo') updates.orgProfile = { phone: info.phone };
      const { data } = await authApi.updateProfile(updates);
      updateUser(data.user);
      toast.success('Profile updated!');
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSavingInfo(false); }
  };

  const handleSaveLocation = async () => {
    setSavingLoc(true);
    try {
      const { data } = await authApi.updateProfile({
        location: { type: 'Point', coordinates: coords, address, city },
      });
      updateUser(data.user);
      toast.success('Location saved!');
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSavingLoc(false); }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwd.newPassword !== pwd.confirm) return toast.error('New passwords do not match');
    if (pwd.newPassword.length < 8) return toast.error('Password must be at least 8 characters');
    setSavingPwd(true);
    try {
      await authApi.changePassword({ currentPassword: pwd.currentPassword, newPassword: pwd.newPassword });
      toast.success('Password changed successfully!');
      setPwd({ currentPassword: '', newPassword: '', confirm: '' });
    } catch (err) { toast.error(getErrorMessage(err)); }
    finally { setSavingPwd(false); }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div className="page-header">
        <h1 className="page-title">My Profile</h1>
        <p className="page-subtitle">Update your personal information, location and password</p>
      </div>

      {/* Personal Info */}
      <div className="card">
        <h3 className="font-semibold text-gray-900 mb-4">Personal Information</h3>
        <form onSubmit={handleSaveInfo} className="space-y-4">
          <div className="form-group">
            <label className="label">Full Name</label>
            <input className="input" required value={info.name}
              onChange={e => setInfo(p => ({ ...p, name: e.target.value }))} />
          </div>
          <div className="form-group">
            <label className="label">Email</label>
            <input className="input bg-gray-50" value={user?.email} disabled
              title="Email cannot be changed" />
            <p className="text-xs text-gray-400 mt-1">Email address cannot be changed.</p>
          </div>
          {(user?.role === 'volunteer' || user?.role === 'ngo') && (
            <div className="form-group">
              <label className="label">Phone Number</label>
              <input className="input" type="tel" value={info.phone}
                onChange={e => setInfo(p => ({ ...p, phone: e.target.value }))}
                placeholder="9876543210" />
            </div>
          )}
          {user?.role === 'volunteer' && (
            <>
              <div className="grid grid-cols-2 gap-3 text-sm p-3 bg-gray-50 rounded-xl">
                <div>
                  <span className="text-gray-400">Verification Status</span>
                  <p className={`font-medium capitalize ${user.volunteerProfile?.verificationStatus === 'approved' ? 'text-forest-600' : user.volunteerProfile?.verificationStatus === 'rejected' ? 'text-red-600' : 'text-amber-600'}`}>
                    {user.volunteerProfile?.verificationStatus || 'pending'}
                  </p>
                </div>
                <div>
                  <span className="text-gray-400">Completed Deliveries</span>
                  <p className="font-medium">{user.volunteerProfile?.completedDeliveries || 0}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="form-group">
                  <label className="label">Service Area</label>
                  <input className="input" value={info.serviceArea} onChange={e => setInfo(p => ({ ...p, serviceArea: e.target.value }))} placeholder="e.g. South Bengaluru" />
                </div>
                <div className="form-group">
                  <label className="label">Transport Type</label>
                  <select className="input" value={info.transportType} onChange={e => setInfo(p => ({ ...p, transportType: e.target.value }))}>
                    {['walk', 'bicycle', 'motorcycle', 'car', 'van'].map(v => <option key={v} value={v}>{v}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="form-group">
                  <label className="label">Max Capacity (kg)</label>
                  <input className="input" type="number" min="1" value={info.maxCapacityKg} onChange={e => setInfo(p => ({ ...p, maxCapacityKg: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="label">Availability</label>
                  <label className="flex items-center gap-2 mt-2 cursor-pointer">
                    <input type="checkbox" className="w-4 h-4 text-forest-600 rounded" checked={info.isAvailable} onChange={e => setInfo(p => ({ ...p, isAvailable: e.target.checked }))} />
                    <span className="text-sm text-gray-700">Available for tasks</span>
                  </label>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="form-group">
                  <label className="label">Preferred Payout Method</label>
                  <select className="input" value={info.payoutMethod} onChange={e => setInfo(p => ({ ...p, payoutMethod: e.target.value }))}>
                    <option value="upi">UPI</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="cash">Cash</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="label">Payout Handle / Masked Bank Ref</label>
                  <input className="input" value={info.payoutHandle} onChange={e => setInfo(p => ({ ...p, payoutHandle: e.target.value }))} placeholder="e.g. arjun@upi" />
                </div>
              </div>
            </>
          )}
          {user?.role === 'ngo' && (
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div><span className="text-gray-400">Org Name</span><p className="font-medium">{user.orgProfile?.orgName || '—'}</p></div>
              <div><span className="text-gray-400">Verification</span>
                <p className={`font-medium ${user.orgProfile?.verificationStatus === 'approved' ? 'text-forest-600' : 'text-amber-600'}`}>
                  {user.orgProfile?.verificationStatus || 'pending'}
                </p>
              </div>
            </div>
          )}
          <button type="submit" className="btn btn-primary" disabled={savingInfo}>
            {savingInfo ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </div>

      {/* Location */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-gray-900">My Location</h3>
          <button type="button" onClick={detectLocation} disabled={locating}
            className="btn btn-secondary btn-sm flex items-center gap-1">
            <LocateFixed className="w-3.5 h-3.5" />{locating ? 'Detecting...' : 'Detect My Location'}
          </button>
        </div>
        <div className="rounded-xl overflow-hidden border border-gray-200 mb-3" style={{ height: 280 }}>
          <MapContainer center={[coords[1], coords[0]]} zoom={14} style={{ height: '100%', width: '100%' }} scrollWheelZoom>
            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='© OpenStreetMap' />
            <LocPicker coords={coords} onChange={setCoords} />
          </MapContainer>
        </div>
        <p className="text-xs text-gray-400 mb-3">📍 Click map to pin your location. Coordinates: {coords[1].toFixed(5)}, {coords[0].toFixed(5)}</p>
        <div className="grid grid-cols-2 gap-3 mb-3">
          <div className="form-group">
            <label className="label">Address</label>
            <input className="input" value={address} onChange={e => setAddress(e.target.value)} placeholder="Street address" />
          </div>
          <div className="form-group">
            <label className="label">City</label>
            <input className="input" value={city} onChange={e => setCity(e.target.value)} placeholder="City" />
          </div>
        </div>
        <button onClick={handleSaveLocation} disabled={savingLoc} className="btn btn-primary">
          {savingLoc ? 'Saving...' : 'Save Location'}
        </button>
      </div>

      {/* Change Password */}
      <div className="card">
        <h3 className="font-semibold text-gray-900 mb-4">Change Password</h3>
        <form onSubmit={handleChangePassword} className="space-y-4">
          {[
            ['currentPassword', 'Current Password', 'current'],
            ['newPassword', 'New Password', 'new'],
            ['confirm', 'Confirm New Password', 'new'],
          ].map(([key, label, showKey]) => (
            <div key={key} className="form-group">
              <label className="label">{label}</label>
              <div className="relative">
                <input className="input pr-10"
                  type={showPwd[showKey] ? 'text' : 'password'}
                  required value={pwd[key]}
                  onChange={e => setPwd(p => ({ ...p, [key]: e.target.value }))}
                  placeholder="••••••••" />
                {key !== 'confirm' && (
                  <button type="button"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                    onClick={() => setShowPwd(p => ({ ...p, [showKey]: !p[showKey] }))}>
                    {showPwd[showKey] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                )}
              </div>
            </div>
          ))}
          <button type="submit" className="btn btn-primary" disabled={savingPwd}>
            {savingPwd ? 'Changing...' : 'Change Password'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default ProfilePage;
