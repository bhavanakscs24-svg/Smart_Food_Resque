import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Leaf, Eye, EyeOff } from 'lucide-react';
import { Alert } from '../../components/ui';
import { getErrorMessage } from '../../utils/helpers';
import toast from 'react-hot-toast';

export const LoginPage = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPwd, setShowPwd] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(form);
      toast.success(`Welcome back, ${user.name}!`);
      navigate(`/${user.role}`);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to your account">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <Alert type="error" message={error} onClose={() => setError('')} />}
        <div className="form-group">
          <label className="label">Email address</label>
          <input className="input" type="email" required value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} placeholder="you@example.com" autoComplete="email" />
        </div>
        <div className="form-group">
          <label className="label">Password</label>
          <div className="relative">
            <input className="input pr-10" type={showPwd ? 'text' : 'password'} required value={form.password} onChange={e => setForm(p => ({ ...p, password: e.target.value }))} placeholder="••••••••" autoComplete="current-password" />
            <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600" onClick={() => setShowPwd(p => !p)}>
              {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>
        <button type="submit" className="btn btn-primary w-full" disabled={loading}>
          {loading ? 'Signing in...' : 'Sign In'}
        </button>
      </form>
      <p className="text-center text-sm text-gray-500 mt-6">
        Don't have an account? <Link to="/register" className="text-forest-600 font-medium hover:underline">Register</Link>
      </p>
      <div className="mt-4 p-3 bg-gray-50 rounded-xl text-xs text-gray-500">
        <p className="font-medium mb-1">Demo accounts:</p>
        <p>admin@sfr.local / Admin@123</p>
        <p>sunrise@sfr.local / Donor@123</p>
        <p>asha@sfr.local / Ngo@1234</p>
        <p>arjun@sfr.local / Vol@12345</p>
      </div>
    </AuthLayout>
  );
};

export const RegisterPage = () => {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [form, setForm] = useState({ name: '', email: '', password: '', role: searchParams.get('role') || 'donor', orgName: '', registrationNumber: '', contactPerson: '', phone: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPwd, setShowPwd] = useState(false);

  const set = (k) => (e) => setForm(p => ({ ...p, [k]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const payload = { name: form.name, email: form.email, password: form.password, role: form.role };
      if (form.role === 'ngo') {
        payload.orgProfile = { orgName: form.orgName, registrationNumber: form.registrationNumber, contactPerson: form.contactPerson, phone: form.phone };
      }
      if (form.role === 'volunteer') {
        payload.volunteerProfile = { phone: form.phone };
      }
      const user = await register(payload);
      toast.success('Account created successfully!');
      navigate(`/${user.role}`);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Create account" subtitle="Join Smart Food Rescue today">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <Alert type="error" message={error} onClose={() => setError('')} />}

        <div className="form-group">
          <label className="label">I am a</label>
          <div className="grid grid-cols-3 gap-2">
            {[['donor', '🍱', 'Donor'], ['ngo', '🏢', 'NGO'], ['volunteer', '🚴', 'Volunteer']].map(([val, icon, label]) => (
              <button key={val} type="button" onClick={() => setForm(p => ({ ...p, role: val }))}
                className={`p-3 rounded-xl border-2 text-center text-sm font-medium transition-all ${form.role === val ? 'border-forest-500 bg-forest-50 text-forest-700' : 'border-gray-200 hover:border-gray-300'}`}>
                <div className="text-xl mb-1">{icon}</div>
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="form-group">
          <label className="label">Full Name</label>
          <input className="input" required value={form.name} onChange={set('name')} placeholder={form.role === 'ngo' ? 'Organization representative name' : 'Your full name'} />
        </div>

        <div className="form-group">
          <label className="label">Email</label>
          <input className="input" type="email" required value={form.email} onChange={set('email')} placeholder="you@example.com" />
        </div>

        <div className="form-group">
          <label className="label">Password</label>
          <div className="relative">
            <input className="input pr-10" type={showPwd ? 'text' : 'password'} required value={form.password} onChange={set('password')} placeholder="Min 8 chars, upper, lower, number" />
            <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" onClick={() => setShowPwd(p => !p)}>
              {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <p className="text-xs text-gray-400 mt-1">Minimum 8 characters with uppercase, lowercase and number</p>
        </div>

        {form.role === 'ngo' && (
          <>
            <div className="form-group">
              <label className="label">Organization Name</label>
              <input className="input" value={form.orgName} onChange={set('orgName')} placeholder="e.g. Asha Foundation" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="form-group">
                <label className="label">Registration No.</label>
                <input className="input" value={form.registrationNumber} onChange={set('registrationNumber')} placeholder="NGO-2024-001" />
              </div>
              <div className="form-group">
                <label className="label">Contact Phone</label>
                <input className="input" value={form.phone} onChange={set('phone')} placeholder="9876543210" />
              </div>
            </div>
          </>
        )}

        {form.role === 'volunteer' && (
          <div className="form-group">
            <label className="label">Phone Number</label>
            <input className="input" value={form.phone} onChange={set('phone')} placeholder="9876543210" />
          </div>
        )}

        <button type="submit" className="btn btn-primary w-full" disabled={loading}>
          {loading ? 'Creating account...' : 'Create Account'}
        </button>
      </form>
      <p className="text-center text-sm text-gray-500 mt-6">
        Already have an account? <Link to="/login" className="text-forest-600 font-medium hover:underline">Sign in</Link>
      </p>
    </AuthLayout>
  );
};

const AuthLayout = ({ title, subtitle, children }) => (
  <div className="min-h-screen bg-gradient-to-br from-forest-50 to-white flex items-center justify-center p-4">
    <div className="w-full max-w-md">
      <div className="text-center mb-8">
        <Link to="/" className="inline-flex items-center gap-2 mb-4">
          <div className="w-10 h-10 bg-forest-700 rounded-xl flex items-center justify-center">
            <Leaf className="w-6 h-6 text-white" />
          </div>
          <span className="font-bold text-forest-800 text-lg">Smart Food Rescue</span>
        </Link>
        <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
        <p className="text-gray-500 text-sm mt-1">{subtitle}</p>
      </div>
      <div className="card">{children}</div>
    </div>
  </div>
);
