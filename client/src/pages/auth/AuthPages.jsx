import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { authApi } from '../../api';
import { Leaf, Eye, EyeOff, Mail, CheckCircle, AlertCircle } from 'lucide-react';
import { Alert, Spinner } from '../../components/ui';
import { getErrorMessage } from '../../utils/helpers';
import toast from 'react-hot-toast';

export const LoginPage = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState('');
  const [resending, setResending] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setUnverifiedEmail('');
    setLoading(true);
    try {
      const user = await login(form);
      toast.success(`Welcome back, ${user.name}!`);
      navigate(`/${user.role}`);
    } catch (err) {
      const data = err.response?.data;
      if (data?.code === 'EMAIL_NOT_VERIFIED') {
        setUnverifiedEmail(form.email);
      }
      setError(data?.message || getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    try {
      await authApi.resendVerification(unverifiedEmail);
      toast.success('Verification email sent! Check your inbox.');
    } catch { toast.error('Failed to resend. Try again.'); }
    finally { setResending(false); }
  };

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to your account">
      <form onSubmit={handleSubmit} className="space-y-4" autoComplete="off">
        {/* Dummy fields to trap browser autofill away from real inputs */}
        <input type="text" style={{ display: 'none' }} aria-hidden="true" />
        <input type="password" style={{ display: 'none' }} aria-hidden="true" />
        {error && <Alert type="error" message={error} onClose={() => { setError(''); setUnverifiedEmail(''); }} />}
        {unverifiedEmail && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
            <Mail className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm text-amber-800">Email not verified. Check your inbox or resend the link.</p>
              <button type="button" onClick={handleResend} disabled={resending} className="text-xs text-amber-700 font-medium underline mt-1">
                {resending ? 'Sending...' : 'Resend verification email'}
              </button>
            </div>
          </div>
        )}
        <div className="form-group">
          <label className="label">Email address</label>
          <input className="input" type="email" required value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} placeholder="you@example.com" autoComplete="new-password" />
        </div>
        <div className="form-group">
          <label className="label">Password</label>
          <div className="relative">
            <input className="input pr-10" type={showPwd ? 'text' : 'password'} required value={form.password} onChange={e => setForm(p => ({ ...p, password: e.target.value }))} placeholder="••••••••" autoComplete="new-password" />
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
  const [searchParams] = useSearchParams();
  const [form, setForm] = useState({ name: '', email: '', password: '', role: searchParams.get('role') || 'donor', orgName: '', registrationNumber: '', contactPerson: '', phone: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [registered, setRegistered] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState('');
  const [resending, setResending] = useState(false);

  const set = (k) => (e) => setForm(p => ({ ...p, [k]: e.target.value }));

  const handleResend = async () => {
    setResending(true);
    try {
      await authApi.resendVerification(registeredEmail);
      toast.success('Verification email resent! Check your inbox.');
    } catch { toast.error('Failed to resend. Try again.'); }
    finally { setResending(false); }
  };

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
      await register(payload);
      setRegisteredEmail(form.email);
      setRegistered(true);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  if (registered) {
    return (
      <AuthLayout title="Check your email" subtitle="One more step">
        <div className="text-center space-y-4">
          <div className="w-16 h-16 bg-forest-100 rounded-full flex items-center justify-center mx-auto">
            <Mail className="w-8 h-8 text-forest-600" />
          </div>
          <p className="text-gray-700">We sent a verification link to</p>
          <p className="font-semibold text-gray-900">{registeredEmail}</p>
          <p className="text-sm text-gray-500">Click the link in the email to activate your account. The link expires in 24 hours.</p>
          <button type="button" onClick={handleResend} disabled={resending} className="btn btn-secondary w-full">
            {resending ? 'Sending...' : 'Resend Verification Email'}
          </button>
          <Link to="/login" className="btn btn-primary w-full block text-center">Back to Login</Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Create account" subtitle="Join Smart Food Rescue today">
      <form onSubmit={handleSubmit} className="space-y-4" autoComplete="off">
        {/* Off-screen trap inputs (Chrome skips display:none) */}
        <input type="text" name="fake_username" autoComplete="username" tabIndex={-1} aria-hidden="true" className="sr-only" />
        <input type="password" name="fake_password" autoComplete="current-password" tabIndex={-1} aria-hidden="true" className="sr-only" />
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
          <input className="input" name="reg_full_name" autoComplete="off" required value={form.name} onChange={set('name')} placeholder={form.role === 'ngo' ? 'Organization representative name' : 'Your full name'} />
        </div>

        <div className="form-group">
          <label className="label">Email</label>
          <input
            className="input"
            type="email"
            name="reg_email"
            autoComplete="off"
            readOnly
            onFocus={e => e.target.removeAttribute('readonly')}
            required
            value={form.email}
            onChange={set('email')}
            placeholder="you@example.com"
          />
        </div>

        <div className="form-group">
          <label className="label">Password</label>
          <div className="relative">
            <input
              className="input pr-10"
              type={showPwd ? 'text' : 'password'}
              name="reg_new_password"
              autoComplete="new-password"
              readOnly
              onFocus={e => e.target.removeAttribute('readonly')}
              required
              value={form.password}
              onChange={set('password')}
              placeholder="Min 8 chars, upper, lower, number"
            />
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

export const VerifyEmailPage = () => {
  const [searchParams] = useSearchParams();
  const token = (searchParams.get('token') || '').trim();
  const [status, setStatus] = useState(token ? 'verifying' : 'error');
  const [message, setMessage] = useState(token ? '' : 'Missing verification token.');
  const [resendEmail, setResendEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [codeForm, setCodeForm] = useState({ email: '', code: '' });
  const [verifyingCode, setVerifyingCode] = useState(false);
  const verifiedOnceRef = useRef(false);

  const runTokenVerify = async (attempt = 1) => {
    if (!token) return;
    setStatus('verifying');
    setMessage(attempt > 1 ? 'Server is waking up, retrying verification...' : '');
    try {
      const { data } = await authApi.verifyEmail(token);
      setStatus('success');
      setMessage(data.message || 'Email verified successfully. You can now log in.');
    } catch (err) {
      const statusCode = err?.response?.status;
      // Retry automatically once on network error / Render cold-start 5xx or timeout
      if (attempt < 2 && (!statusCode || statusCode >= 500)) {
        setTimeout(() => runTokenVerify(attempt + 1), 2500);
        return;
      }
      setStatus('error');
      setMessage(getErrorMessage(err));
    }
  };

  useEffect(() => {
    if (!token || verifiedOnceRef.current) return;
    verifiedOnceRef.current = true;
    runTokenVerify(1);
  }, [token]);

  const handleCodeVerify = async (e) => {
    e.preventDefault();
    if (!codeForm.email.trim() || !codeForm.code.trim()) return;
    setVerifyingCode(true);
    try {
      const { data } = await authApi.verifyEmail({
        email: codeForm.email.trim(),
        code: codeForm.code.trim().toUpperCase(),
      });
      setStatus('success');
      setMessage(data.message || 'Email verified successfully. You can now log in.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setVerifyingCode(false);
    }
  };

  const handleResend = async (e) => {
    e.preventDefault();
    if (!resendEmail) return;
    setResending(true);
    try {
      await authApi.resendVerification(resendEmail);
      toast.success('If that email exists and is unverified, a new link has been sent.');
      setResendEmail('');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthLayout title="Email Verification" subtitle="Activating your Smart Food Rescue account">
      {status === 'verifying' && (
        <div className="text-center py-6 space-y-3">
          <Spinner size="lg" className="mx-auto" />
          <p className="text-sm text-gray-500">{message || 'Verifying your email address...'}</p>
        </div>
      )}

      {status === 'success' && (
        <div className="text-center space-y-4">
          <div className="w-16 h-16 bg-forest-100 rounded-full flex items-center justify-center mx-auto">
            <CheckCircle className="w-8 h-8 text-forest-600" />
          </div>
          <h2 className="text-lg font-semibold text-gray-900">Email Verified!</h2>
          <p className="text-sm text-gray-600">{message}</p>
          <Link to="/login" className="btn btn-primary w-full block text-center">Sign In to Your Account</Link>
        </div>
      )}

      {status === 'error' && (
        <div className="space-y-4">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto">
              <AlertCircle className="w-8 h-8 text-red-600" />
            </div>
            <h2 className="text-lg font-semibold text-gray-900">Verification Failed</h2>
            <p className="text-sm text-gray-600">{message}</p>
            {token && (
              <button type="button" onClick={() => runTokenVerify(1)} className="btn btn-secondary btn-sm mt-2">
                Retry Verification
              </button>
            )}
          </div>

          <form onSubmit={handleCodeVerify} className="space-y-3 pt-3 border-t border-gray-100">
            <p className="text-xs font-medium text-gray-600">Verify with your 6-character code from the email</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                className="input text-sm"
                type="email"
                required
                value={codeForm.email}
                onChange={e => setCodeForm(p => ({ ...p, email: e.target.value }))}
                placeholder="Your registered email"
              />
              <input
                className="input font-mono text-sm uppercase tracking-widest"
                required
                maxLength={6}
                value={codeForm.code}
                onChange={e => setCodeForm(p => ({ ...p, code: e.target.value }))}
                placeholder="6-char code"
              />
            </div>
            <button type="submit" className="btn btn-primary btn-sm w-full" disabled={verifyingCode}>
              {verifyingCode ? 'Verifying...' : 'Verify with Code'}
            </button>
          </form>

          <form onSubmit={handleResend} className="space-y-3 pt-3 border-t border-gray-100">
            <div className="form-group">
              <label className="label">Or request a new verification link</label>
              <input
                className="input"
                type="email"
                required
                value={resendEmail}
                onChange={e => setResendEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <button type="submit" className="btn btn-secondary w-full" disabled={resending}>
              {resending ? 'Sending...' : 'Resend Verification Email'}
            </button>
          </form>
          <p className="text-xs text-center text-gray-400">
            Already clicked this link in another tab or browser? Try signing in directly.
          </p>
          <Link to="/login" className="btn btn-secondary w-full block text-center">Back to Login</Link>
        </div>
      )}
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
