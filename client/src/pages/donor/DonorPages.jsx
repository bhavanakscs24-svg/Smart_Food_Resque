import { useState, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { donationApi, analyticsApi } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../i18n/translations';
import { Package, Plus, TrendingUp, CheckCircle, Star, LocateFixed } from 'lucide-react';
import { Spinner, EmptyState, Pagination, ConfirmDialog } from '../../components/ui';
import { STATUS_COLORS, STATUS_LABELS, CATEGORY_ICONS, formatDateTime, toLocalDateTimeInput, timeLeft, getErrorMessage } from '../../utils/helpers';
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

export const DonorDashboard = () => {
  const { user } = useAuth();
  const { lang } = useAuth();
  const { t } = useTranslation(lang);
  const [stats, setStats] = useState(null);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      donationApi.myDonations({ limit: 5 }),
      analyticsApi.donorInsights(),
    ]).then(([donRes, insRes]) => {
      setRecent(donRes.data.donations);
      setStats(insRes.data.insights);
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;

  return (
    <div>
      <div className="page-header flex items-center justify-between">
        <div>
          <h1 className="page-title">{t('donor.welcome')}, {user?.name} 👋</h1>
          <p className="page-subtitle">{t('donor.welcomeSub')}</p>
        </div>
        <Link to="/donor/create" className="btn btn-primary"><Plus className="w-4 h-4" /> {t('donor.donateFood')}</Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {[
          { icon: Package, label: t('donor.totalDonations'), value: stats?.totalDonations || 0, color: 'bg-blue-100 text-blue-600' },
          { icon: CheckCircle, label: t('donor.kgRedistributed'), value: `${stats?.totalQuantityKg || 0}kg`, color: 'bg-purple-100 text-purple-600' },
          { icon: Star, label: t('donor.impactScore'), value: user?.impactScore || 0, color: 'bg-amber-100 text-amber-600' },
        ].map(({ icon: Icon, label, value, color }) => (
          <div key={label} className="stat-card">
            <div className={`stat-icon ${color}`}><Icon className="w-6 h-6" /></div>
            <div><div className="stat-value">{value}</div><div className="stat-label">{label}</div></div>
          </div>
        ))}
      </div>

      {/* Insights */}
      {stats?.suggestions?.length > 0 && (
        <div className="card mb-6 bg-forest-50 border-forest-200">
          <h3 className="font-semibold text-forest-800 mb-3">💡 {t('donor.insights')}</h3>
          <ul className="space-y-2">
            {stats.suggestions.map((s, i) => <li key={i} className="text-sm text-forest-700 flex items-start gap-2"><span>•</span>{s}</li>)}
          </ul>
          <p className="text-xs text-forest-500 mt-3 italic">{stats.note}</p>
        </div>
      )}

      {/* Recent donations */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-gray-900">{t('donor.recentDonations')}</h3>
          <Link to="/donor/donations" className="text-sm text-forest-600 hover:underline">{t('donor.viewAll')}</Link>
        </div>
        {recent.length === 0 ? (
          <EmptyState icon={Package} title={t('donor.noDonations')} description={t('donor.noDonationsSub')} action={<Link to="/donor/create" className="btn btn-primary btn-sm">{t('donor.donateFood')}</Link>} />
        ) : (
          <div className="table-wrapper">
            <table className="table">
              <thead><tr><th>Title</th><th>Category</th><th>Quantity</th><th>Status</th><th>Expires</th><th></th></tr></thead>
              <tbody>
                {recent.map(d => (
                  <tr key={d._id}>
                    <td className="font-medium">{d.title}</td>
                    <td>{CATEGORY_ICONS[d.category]} {d.category}</td>
                    <td>{d.quantity} {d.quantityUnit}</td>
                    <td><span className={STATUS_COLORS[d.status]}>{STATUS_LABELS[d.status]}</span></td>
                    <td className="text-xs">{timeLeft(d.availableUntil)}</td>
                    <td><Link to={`/donations/${d._id}`} className="text-forest-600 text-xs hover:underline">View</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export const DonorDonationsPage = () => {
  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const fetch = async () => {
    setLoading(true);
    try {
      const { data } = await donationApi.myDonations({ page, limit: 10, status: statusFilter || undefined });
      setDonations(data.donations);
      setPages(data.pages);
    } catch {} finally { setLoading(false); }
  };

  useEffect(() => { fetch(); }, [page, statusFilter]);

  const handleDelete = async () => {
    try {
      await donationApi.delete(deleteTarget);
      toast.success('Donation deleted');
      fetch();
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  const handleCancel = async (id) => {
    try {
      await donationApi.changeStatus(id, { status: 'cancelled', note: 'Cancelled by donor' });
      toast.success('Donation cancelled');
      fetch();
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  return (
    <div>
      <div className="page-header flex items-center justify-between">
        <div><h1 className="page-title">My Donations</h1></div>
        <Link to="/donor/create" className="btn btn-primary btn-sm"><Plus className="w-4 h-4" /> New Donation</Link>
      </div>

      <div className="flex gap-2 mb-4 flex-wrap">
        {['', 'draft', 'available', 'claim_requested', 'claimed', 'volunteer_assigned', 'picked_up', 'delayed', 'completed', 'cancelled', 'expired', 'flagged'].map(s => (
          <button key={s} onClick={() => { setStatusFilter(s); setPage(1); }}
            className={`btn btn-sm ${statusFilter === s ? 'btn-primary' : 'btn-secondary'}`}>
            {s ? (STATUS_LABELS[s] || s.replace(/_/g, ' ')) : 'All'}
          </button>
        ))}
      </div>

      {loading ? <div className="flex justify-center py-12"><Spinner /></div> : (
        <>
          {donations.length === 0 ? (
            <EmptyState icon={Package} title="No donations found" action={<Link to="/donor/create" className="btn btn-primary btn-sm">Create Donation</Link>} />
          ) : (
            <div className="card p-0">
              <div className="table-wrapper">
                <table className="table">
                  <thead><tr><th>Title</th><th>Category</th><th>Qty</th><th>Status</th><th>Available Until</th><th>Actions</th></tr></thead>
                  <tbody>
                    {donations.map(d => (
                      <tr key={d._id}>
                        <td><Link to={`/donations/${d._id}`} className="font-medium text-forest-700 hover:underline">{d.title}</Link></td>
                        <td>{CATEGORY_ICONS[d.category]} {d.category}</td>
                        <td>{d.quantity} {d.quantityUnit}</td>
                        <td><span className={STATUS_COLORS[d.status]}>{STATUS_LABELS[d.status]}</span></td>
                        <td className="text-xs">{formatDateTime(d.availableUntil)}</td>
                        <td>
                          <div className="flex gap-2">
                            {['draft', 'available'].includes(d.status) && (
                              <Link to={`/donor/donations/${d._id}/edit`} className="text-xs text-blue-600 hover:underline">Edit</Link>
                            )}
                            {['available', 'draft', 'claim_requested', 'claimed'].includes(d.status) && (
                              <button onClick={() => handleCancel(d._id)} className="text-xs text-red-500 hover:underline">Cancel</button>
                            )}
                            {['draft', 'cancelled', 'expired'].includes(d.status) && (
                              <button onClick={() => setDeleteTarget(d._id)} className="text-xs text-red-500 hover:underline">Delete</button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <Pagination page={page} pages={pages} onPage={setPage} />
        </>
      )}

      <ConfirmDialog isOpen={!!deleteTarget} onClose={() => setDeleteTarget(null)} onConfirm={handleDelete} title="Delete Donation" message="This will permanently delete the donation. This action cannot be undone." confirmLabel="Delete" danger />
    </div>
  );
};

export const CreateDonationPage = () => {
  const navigate = useNavigate();
  const { lang } = useAuth();
  const { t } = useTranslation(lang);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    title: '', description: '', category: 'cooked_meals', isVegetarian: true,
    quantity: '', quantityUnit: 'kg', estimatedServings: '', availableFrom: '', availableUntil: '',
    pickupAddress: '', storageConditions: '', allergenInfo: '', specialInstructions: '',
    safetyChecklist: { isProperlyStored: false, isWithinSafeTemp: false, hasNoVisibleSpoilage: false, isOriginallyPackaged: false, allergenInfoProvided: false },
    status: 'available',
  });
  const [images, setImages] = useState([]);
  const [coords, setCoords] = useState([77.5946, 12.9716]);
  const [locating, setLocating] = useState(false);

  const set = (k) => (e) => setForm(p => ({ ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const setChecklist = (k) => (e) => setForm(p => ({ ...p, safetyChecklist: { ...p.safetyChecklist, [k]: e.target.checked } }));

  const detectLocation = () => {
    if (!navigator.geolocation) return toast.error('Geolocation not supported');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setCoords([pos.coords.longitude, pos.coords.latitude]); setLocating(false); toast.success('Location detected!'); },
      () => { setLocating(false); toast.error('Could not detect location'); }
    );
  };

  // Auto-detect on mount
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setCoords([pos.coords.longitude, pos.coords.latitude]),
        () => {} // silently fall back to Bengaluru default
      );
    }
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const fromDt = new Date(form.availableFrom);
    const untilDt = new Date(form.availableUntil);
    if (untilDt <= fromDt) {
      setError('Available until must be after available from.');
      return;
    }
    if (untilDt <= new Date()) {
      setError('Available until must be in the future.');
      return;
    }
    const unchecked = CHECKLIST_ITEMS.filter(([key]) => !form.safetyChecklist[key]).map(([, label]) => label);
    if (unchecked.length > 0) {
      setError(`Please confirm all food safety items before submitting. Missing: ${unchecked.length} item(s).`);
      document.getElementById('safety-checklist')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    setLoading(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (k === 'safetyChecklist') fd.append(k, JSON.stringify(v));
        else if (k === 'availableFrom' || k === 'availableUntil') fd.append(k, new Date(v).toISOString());
        else if (v !== '' && v !== null && v !== undefined) fd.append(k, v);
      });
      images.forEach(img => fd.append('images', img));
      fd.append('location', JSON.stringify({ type: 'Point', coordinates: coords }));

      await donationApi.create(fd);
      toast.success('Donation listed successfully!');
      navigate('/donor/donations');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const CATEGORIES = ['cooked_meals', 'bakery', 'fruits', 'vegetables', 'packaged', 'beverages', 'other'];
  const UNITS = ['kg', 'litres', 'portions', 'packets', 'boxes', 'pieces'];
  const CHECKLIST_ITEMS = [
    ['isProperlyStored', t('donation.check1')],
    ['isWithinSafeTemp', t('donation.check2')],
    ['hasNoVisibleSpoilage', t('donation.check3')],
    ['isOriginallyPackaged', t('donation.check4')],
    ['allergenInfoProvided', t('donation.check5')],
  ];

  return (
    <div className="max-w-2xl">
      <div className="page-header">
        <h1 className="page-title">{t('donation.create')}</h1>
        <p className="page-subtitle">{t('donation.createSub')}</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {error && <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">{error}</div>}

        <div className="card space-y-4">
          <h3 className="font-semibold text-gray-900">{t('donation.basicInfo')}</h3>
          <div className="form-group">
            <label className="label">{t('donation.foodTitle')} *</label>
            <input className="input" required value={form.title} onChange={set('title')} placeholder={t('donation.titlePlaceholder')} />
          </div>
          <div className="form-group">
            <label className="label">{t('donation.description')}</label>
            <textarea className="input" rows={3} value={form.description} onChange={set('description')} placeholder={t('donation.descPlaceholder')} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="form-group">
              <label className="label">Category *</label>
              <select className="input" value={form.category} onChange={set('category')}>
                {CATEGORIES.map(c => <option key={c} value={c}>{CATEGORY_ICONS[c]} {c.replace('_', ' ')}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="label">{t('donation.vegetarian')}</label>
              <select className="input" value={form.isVegetarian} onChange={e => setForm(p => ({ ...p, isVegetarian: e.target.value === 'true' }))}>
                <option value="true">{t('donation.vegOption')}</option>
                <option value="false">{t('donation.nonVegOption')}</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="form-group">
              <label className="label">{t('donation.quantity')} *</label>
              <input className="input" type="number" min="0.1" step="0.1" required value={form.quantity} onChange={set('quantity')} placeholder="e.g. 10" />
            </div>
            <div className="form-group">
              <label className="label">{t('donation.unit')}</label>
              <select className="input" value={form.quantityUnit} onChange={set('quantityUnit')}>
                {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="label">{t('donation.estimatedServings')}</label>
            <input className="input" type="number" min="1" value={form.estimatedServings} onChange={set('estimatedServings')} placeholder={t('donation.servingsPlaceholder')} />
            <p className="text-xs text-gray-400 mt-1">{t('donation.servingsNote')}</p>
          </div>
        </div>

        <div className="card space-y-4">
          <h3 className="font-semibold text-gray-900">{t('donation.availabilityPickup')}</h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="form-group">
              <label className="label">{t('donation.availableFrom')} *</label>
              <input className="input" type="datetime-local" required value={form.availableFrom} onChange={set('availableFrom')} />
            </div>
            <div className="form-group">
              <label className="label">{t('donation.availableUntil')} *</label>
              <input className="input" type="datetime-local" required value={form.availableUntil} onChange={set('availableUntil')} />
            </div>
          </div>
          <div className="form-group">
            <label className="label">{t('donation.pickupAddress')} *</label>
            <input className="input" required value={form.pickupAddress} onChange={set('pickupAddress')} placeholder={t('donation.pickupAddressPlaceholder')} />
          </div>

          <div className="form-group">
            <div className="flex items-center justify-between mb-2">
              <label className="label mb-0">{t('donation.pinLocation')}</label>
              <button type="button" onClick={detectLocation} disabled={locating}
                className="btn btn-secondary btn-sm flex items-center gap-1">
                <LocateFixed className="w-3.5 h-3.5" />{locating ? t('donation.detecting') : t('donation.detectLocation')}
              </button>
            </div>
            <div className="rounded-xl overflow-hidden border border-gray-200" style={{ height: 280 }}>
              <MapContainer center={[coords[1], coords[0]]} zoom={14} style={{ height: '100%', width: '100%' }} scrollWheelZoom>
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='© OpenStreetMap' />
                <LocationPicker coords={coords} onChange={setCoords} />
              </MapContainer>
            </div>
            <p className="text-xs text-gray-400 mt-1">📍 {t('donation.coordsNote')} {coords[1].toFixed(5)}, {coords[0].toFixed(5)}</p>
          </div>
          <div className="form-group">
            <label className="label">{t('donation.storageConditions')}</label>
            <input className="input" value={form.storageConditions} onChange={set('storageConditions')} placeholder={t('donation.storageConditionsPlaceholder')} />
          </div>
          <div className="form-group">
            <label className="label">{t('donation.allergenInfo')}</label>
            <input className="input" value={form.allergenInfo} onChange={set('allergenInfo')} placeholder={t('donation.allergenPlaceholder')} />
          </div>
          <div className="form-group">
            <label className="label">{t('donation.specialInstructions')}</label>
            <textarea className="input" rows={2} value={form.specialInstructions} onChange={set('specialInstructions')} placeholder={t('donation.specialPlaceholder')} />
          </div>
        </div>

        <div id="safety-checklist" className="card space-y-3">
          <h3 className="font-semibold text-gray-900">{t('donation.safetyChecklist')} <span className="text-red-500">*</span></h3>
          <p className="text-sm text-gray-500">{t('donation.safetyChecklistNote')}</p>
          {CHECKLIST_ITEMS.map(([key, label]) => (
            <label key={key} className={`flex items-start gap-3 cursor-pointer p-2 rounded-lg transition-colors ${!form.safetyChecklist[key] ? 'bg-red-50' : 'bg-green-50'}`}>
              <input type="checkbox" className="mt-0.5 w-4 h-4 text-forest-600 rounded" checked={form.safetyChecklist[key]} onChange={setChecklist(key)} />
              <span className={`text-sm ${!form.safetyChecklist[key] ? 'text-red-700' : 'text-green-800'}`}>{label}</span>
            </label>
          ))}
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-700">
            ⚠ {t('donation.safetyWarning')}
          </div>
        </div>

        <div className="card space-y-3">
          <h3 className="font-semibold text-gray-900">{t('donation.photos')}</h3>
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="input" onChange={e => setImages(Array.from(e.target.files))} />
          <p className="text-xs text-gray-400">{t('donation.photosNote')}</p>
        </div>

        <div className="flex gap-3">
          <button type="button" onClick={() => navigate('/donor/donations')} className="btn btn-secondary flex-1">{t('common.cancel')}</button>
          <button type="submit" className="btn btn-primary flex-1" disabled={loading}>
            {loading ? t('donation.listing') : t('donation.listDonation')}
          </button>
        </div>
      </form>
    </div>
  );
};

export const EditDonationPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { lang } = useAuth();
  const { t } = useTranslation(lang);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [coords, setCoords] = useState([77.5946, 12.9716]);

  useEffect(() => {
    donationApi.getOne(id).then(({ data }) => {
      const d = data.donation;
      setForm({
        title: d.title || '',
        description: d.description || '',
        category: d.category || 'cooked_meals',
        isVegetarian: d.isVegetarian ?? true,
        quantity: d.quantity || '',
        quantityUnit: d.quantityUnit || 'kg',
        estimatedServings: d.estimatedServings || '',
        availableFrom: toLocalDateTimeInput(d.availableFrom),
        availableUntil: toLocalDateTimeInput(d.availableUntil),
        pickupAddress: d.pickupAddress || '',
        storageConditions: d.storageConditions || '',
        allergenInfo: d.allergenInfo || '',
        specialInstructions: d.specialInstructions || '',
        safetyChecklist: d.safetyChecklist || { isProperlyStored: false, isWithinSafeTemp: false, hasNoVisibleSpoilage: false, isOriginallyPackaged: false, allergenInfoProvided: false },
      });
      if (d.location?.coordinates) setCoords(d.location.coordinates);
    }).catch(() => { toast.error('Failed to load donation'); navigate('/donor/donations'); })
      .finally(() => setLoading(false));
  }, [id]);

  const set = (k) => (e) => setForm(p => ({ ...p, [k]: e.target.value }));
  const setChecklist = (k) => (e) => setForm(p => ({ ...p, safetyChecklist: { ...p.safetyChecklist, [k]: e.target.checked } }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const fromDt = new Date(form.availableFrom);
    const untilDt = new Date(form.availableUntil);
    if (untilDt <= fromDt) {
      setError('Available until must be after available from.');
      return;
    }
    if (untilDt <= new Date()) {
      setError('Available until must be in the future.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        availableFrom: fromDt.toISOString(),
        availableUntil: untilDt.toISOString(),
        location: { type: 'Point', coordinates: coords },
      };
      if (payload.estimatedServings === '') delete payload.estimatedServings;
      await donationApi.update(id, payload);
      toast.success('Donation updated!');
      navigate('/donor/donations');
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setSaving(false); }
  };

  const CATEGORIES = ['cooked_meals', 'bakery', 'fruits', 'vegetables', 'packaged', 'beverages', 'other'];
  const UNITS = ['kg', 'litres', 'portions', 'packets', 'boxes', 'pieces'];
  const CHECKLIST_ITEMS = [
    ['isProperlyStored', t('donation.check1')],
    ['isWithinSafeTemp', t('donation.check2')],
    ['hasNoVisibleSpoilage', t('donation.check3')],
    ['isOriginallyPackaged', t('donation.check4')],
    ['allergenInfoProvided', t('donation.check5')],
  ];

  if (loading) return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;

  return (
    <div className="max-w-2xl">
      <div className="page-header">
        <h1 className="page-title">{t('donation.edit')}</h1>
      </div>
      <form onSubmit={handleSubmit} className="space-y-6">
        {error && <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">{error}</div>}

        <div className="card space-y-4">
          <h3 className="font-semibold text-gray-900">{t('donation.basicInfo')}</h3>
          <div className="form-group">
            <label className="label">{t('donation.foodTitle')} *</label>
            <input className="input" required value={form.title} onChange={set('title')} />
          </div>
          <div className="form-group">
            <label className="label">{t('donation.description')}</label>
            <textarea className="input" rows={3} value={form.description} onChange={set('description')} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="form-group">
              <label className="label">Category *</label>
              <select className="input" value={form.category} onChange={set('category')}>
                {CATEGORIES.map(c => <option key={c} value={c}>{CATEGORY_ICONS[c]} {c.replace('_', ' ')}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="label">{t('donation.vegetarian')}</label>
              <select className="input" value={form.isVegetarian} onChange={e => setForm(p => ({ ...p, isVegetarian: e.target.value === 'true' }))}>
                <option value="true">{t('donation.vegOption')}</option>
                <option value="false">{t('donation.nonVegOption')}</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="form-group">
              <label className="label">{t('donation.quantity')} *</label>
              <input className="input" type="number" min="0.1" step="0.1" required value={form.quantity} onChange={set('quantity')} />
            </div>
            <div className="form-group">
              <label className="label">{t('donation.unit')}</label>
              <select className="input" value={form.quantityUnit} onChange={set('quantityUnit')}>
                {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="label">{t('donation.estimatedServings')}</label>
            <input className="input" type="number" min="1" value={form.estimatedServings} onChange={set('estimatedServings')} />
          </div>
        </div>

        <div className="card space-y-4">
          <h3 className="font-semibold text-gray-900">{t('donation.availabilityPickup')}</h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="form-group">
              <label className="label">{t('donation.availableFrom')} *</label>
              <input className="input" type="datetime-local" required value={form.availableFrom} onChange={set('availableFrom')} />
            </div>
            <div className="form-group">
              <label className="label">{t('donation.availableUntil')} *</label>
              <input className="input" type="datetime-local" required value={form.availableUntil} onChange={set('availableUntil')} />
            </div>
          </div>
          <div className="form-group">
            <label className="label">{t('donation.pickupAddress')} *</label>
            <input className="input" required value={form.pickupAddress} onChange={set('pickupAddress')} />
          </div>
          <div className="rounded-xl overflow-hidden border border-gray-200" style={{ height: 260 }}>
            <MapContainer center={[coords[1], coords[0]]} zoom={14} style={{ height: '100%', width: '100%' }} scrollWheelZoom>
              <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='© OpenStreetMap' />
              <LocationPicker coords={coords} onChange={setCoords} />
            </MapContainer>
          </div>
          <p className="text-xs text-gray-400">📍 Click map to update pin. {coords[1].toFixed(5)}, {coords[0].toFixed(5)}</p>
          <div className="form-group">
            <label className="label">{t('donation.storageConditions')}</label>
            <input className="input" value={form.storageConditions} onChange={set('storageConditions')} />
          </div>
          <div className="form-group">
            <label className="label">{t('donation.allergenInfo')}</label>
            <input className="input" value={form.allergenInfo} onChange={set('allergenInfo')} />
          </div>
          <div className="form-group">
            <label className="label">{t('donation.specialInstructions')}</label>
            <textarea className="input" rows={2} value={form.specialInstructions} onChange={set('specialInstructions')} />
          </div>
        </div>

        <div className="card space-y-3">
          <h3 className="font-semibold text-gray-900">{t('donation.safetyChecklist')}</h3>
          {CHECKLIST_ITEMS.map(([key, label]) => (
            <label key={key} className={`flex items-start gap-3 cursor-pointer p-2 rounded-lg transition-colors ${!form.safetyChecklist[key] ? 'bg-red-50' : 'bg-green-50'}`}>
              <input type="checkbox" className="mt-0.5 w-4 h-4 text-forest-600 rounded" checked={form.safetyChecklist[key]} onChange={setChecklist(key)} />
              <span className={`text-sm ${!form.safetyChecklist[key] ? 'text-red-700' : 'text-green-800'}`}>{label}</span>
            </label>
          ))}
        </div>

        <div className="flex gap-3">
          <button type="button" onClick={() => navigate('/donor/donations')} className="btn btn-secondary flex-1">{t('common.cancel')}</button>
          <button type="submit" className="btn btn-primary flex-1" disabled={saving}>
            {saving ? t('common.loading') : t('common.save')}
          </button>
        </div>
      </form>
    </div>
  );
};

export const DonorInsightsPage = () => {
  const [insights, setInsights] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    analyticsApi.donorInsights()
      .then(({ data }) => setInsights(data.insights))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;
  if (!insights) return <EmptyState icon={TrendingUp} title="No insights available" description="List donations to start tracking your impact." />;

  const categories = Object.entries(insights.byCategory || {}).sort((a, b) => b[1] - a[1]);
  const months = Object.entries(insights.byMonth || {}).sort((a, b) => a[0].localeCompare(b[0]));
  const maxCat = Math.max(1, ...categories.map(([, c]) => c));
  const maxMonth = Math.max(1, ...months.map(([, c]) => c));

  return (
    <div className="space-y-6">
      <div className="page-header flex items-center justify-between">
        <div>
          <h1 className="page-title">My Donation Insights</h1>
          <p className="page-subtitle">Trends and recommendations based on your donation history</p>
        </div>
        <Link to="/donor/create" className="btn btn-primary btn-sm"><Plus className="w-4 h-4" /> New Donation</Link>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <div className="stat-card">
          <div className="stat-icon bg-blue-100 text-blue-600"><Package className="w-6 h-6" /></div>
          <div><div className="stat-value">{insights.totalDonations}</div><div className="stat-label">Total Listings</div></div>
        </div>
        <div className="stat-card">
          <div className="stat-icon bg-forest-100 text-forest-600"><CheckCircle className="w-6 h-6" /></div>
          <div><div className="stat-value">{insights.completedDonations}</div><div className="stat-label">Completed</div></div>
        </div>
        <div className="stat-card">
          <div className="stat-icon bg-purple-100 text-purple-600"><TrendingUp className="w-6 h-6" /></div>
          <div><div className="stat-value">{insights.totalQuantityKg} kg</div><div className="stat-label">Food Redistributed</div></div>
        </div>
      </div>

      {insights.suggestions?.length > 0 && (
        <div className="card bg-forest-50 border-forest-200">
          <h3 className="font-semibold text-forest-900 mb-3">💡 Recommendations</h3>
          <ul className="space-y-2">
            {insights.suggestions.map((s, i) => (
              <li key={i} className="text-sm text-forest-800 flex items-start gap-2"><span>•</span><span>{s}</span></li>
            ))}
          </ul>
          <p className="text-xs text-forest-600 mt-3 italic">{insights.note}</p>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-6">
        <div className="card">
          <h3 className="font-semibold text-gray-900 mb-4">Donations by Category</h3>
          {categories.length === 0 ? (
            <p className="text-sm text-gray-400">No donations yet.</p>
          ) : (
            <div className="space-y-3">
              {categories.map(([cat, count]) => (
                <div key={cat}>
                  <div className="flex justify-between text-sm mb-1">
                    <span>{CATEGORY_ICONS[cat] || '🍽️'} {cat.replace(/_/g, ' ')}</span>
                    <span className="font-semibold">{count}</span>
                  </div>
                  <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full bg-forest-600 rounded-full" style={{ width: `${Math.round((count / maxCat) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h3 className="font-semibold text-gray-900 mb-4">Monthly Activity</h3>
          {months.length === 0 ? (
            <p className="text-sm text-gray-400">No monthly activity yet.</p>
          ) : (
            <div className="space-y-3">
              {months.map(([month, count]) => (
                <div key={month}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="font-mono text-xs">{month}</span>
                    <span className="font-semibold">{count}</span>
                  </div>
                  <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full bg-blue-600 rounded-full" style={{ width: `${Math.round((count / maxMonth) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
