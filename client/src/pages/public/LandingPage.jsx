import { Link } from 'react-router-dom';
import { Leaf, Heart, Truck, BarChart3, Shield, MapPin, Clock, ArrowRight, CheckCircle, AlertTriangle } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../i18n/translations';
import { Modal } from '../../components/ui';

const HOW_IT_WORKS = [
  { step: '01', icon: '🍱', title: 'Donor Lists Surplus Food', desc: 'Restaurants, bakeries and individuals list available surplus food with details, photos and pickup window.' },
  { step: '02', icon: '🔍', title: 'NGO Discovers & Claims', desc: 'Verified NGOs browse available donations, use smart matching to find the best fit, and submit a claim.' },
  { step: '03', icon: '🚴', title: 'Volunteer Picks Up', desc: 'A nearby volunteer accepts the delivery task, verifies pickup via QR code, and delivers to the NGO.' },
  { step: '04', icon: '✅', title: 'Delivery Confirmed', desc: 'The NGO confirms receipt. Impact statistics are updated and all parties receive notifications.' },
];

const FEATURES = [
  { icon: BarChart3, title: 'Smart Matching Engine', desc: 'Rule-based scoring matches donations to NGO requirements by distance, category, quantity and urgency.' },
  { icon: MapPin, title: 'Interactive Map', desc: 'View available donations on a live map. Filter by distance, category and availability.' },
  { icon: Shield, title: 'Food Safety Checks', desc: 'Every listing includes a safety checklist. Incomplete or flagged listings are clearly marked.' },
  { icon: Clock, title: 'Expiry Alerts', desc: 'Automatic notifications when donations are approaching their collection deadline.' },
  { icon: Truck, title: 'QR Verification', desc: 'Secure QR-based pickup and delivery confirmation prevents fraud and ensures accountability.' },
  { icon: Heart, title: 'Impact Tracking', desc: 'Real-time dashboards show food redistributed, servings delivered and volunteer contributions.' },
];

const SAFETY_POINTS = [
  'All listings include a food safety checklist covering storage, temperature and visible condition.',
  'Listings with incomplete safety information are automatically flagged for review.',
  'NGOs are responsible for assessing food suitability before distribution.',
  'Donors should not list food that shows signs of spoilage, contamination or unsafe handling.',
  'Allergen information should be provided wherever known.',
  'Cooked food should be collected and consumed within the stated safety window.',
];

const LandingPage = () => {
  const { user, lang, setLang } = useAuth();
  const { t } = useTranslation(lang);
  const [legalModal, setLegalModal] = useState(null);

  return (
    <div className="min-h-screen bg-white">
      {/* Navbar */}
      <nav className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <div className="w-8 h-8 bg-forest-700 rounded-xl flex items-center justify-center">
              <Leaf className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-forest-800">Smart Food Rescue</span>
          </Link>
          <div className="flex items-center gap-3">
            <button onClick={() => setLang(lang === 'en' ? 'kn' : 'en')} className="text-xs border border-gray-200 px-2 py-1 rounded-lg text-gray-600 hover:bg-gray-50">
              {lang === 'en' ? 'ಕನ್ನಡ' : 'English'}
            </button>
            {user ? (
              <Link to={`/${user.role}`} className="btn btn-primary btn-sm">{t('nav.dashboard')}</Link>
            ) : (
              <>
                <Link to="/login" className="btn btn-secondary btn-sm">{t('nav.login')}</Link>
                <Link to="/register" className="btn btn-primary btn-sm">{t('nav.register')}</Link>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="bg-gradient-to-br from-forest-900 via-forest-800 to-forest-700 text-white py-24 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 bg-forest-600/50 text-forest-100 text-sm px-4 py-1.5 rounded-full mb-6">
            <Leaf className="w-4 h-4" /> Reducing food waste, one meal at a time
          </div>
          <h1 className="text-4xl md:text-6xl font-bold mb-6 leading-tight">{t('landing.heroTitle')}</h1>
          <p className="text-forest-100 text-lg md:text-xl mb-10 max-w-2xl mx-auto">{t('landing.heroSub')}</p>
          <div className="flex flex-wrap gap-4 justify-center">
            <Link to="/register?role=donor" className="btn btn-accent btn-lg">{t('landing.ctaDonate')} <ArrowRight className="w-5 h-5" /></Link>
            <Link to="/register?role=ngo" className="btn bg-white text-forest-800 hover:bg-forest-50 btn-lg">{t('landing.ctaFind')}</Link>
            <Link to="/register?role=volunteer" className="btn bg-forest-600 text-white hover:bg-forest-500 btn-lg">{t('landing.ctaVolunteer')}</Link>
          </div>
        </div>
      </section>

      {/* Impact Stats - labeled as sample data */}
      <section className="bg-forest-50 py-12 px-4">
        <div className="max-w-4xl mx-auto">
          <p className="text-center text-xs text-gray-400 mb-6 italic">* Sample statistics shown for demonstration. Live data calculated from actual database records after use.</p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
            {[['500+', 'Donations Listed'], ['12,000+', 'Meals Rescued'], ['80+', 'NGO Partners'], ['150+', 'Active Volunteers']].map(([val, label]) => (
              <div key={label}>
                <div className="text-3xl font-bold text-forest-700">{val}</div>
                <div className="text-sm text-gray-500 mt-1">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-20 px-4">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-3xl font-bold text-center text-gray-900 mb-12">{t('landing.howTitle')}</h2>
          <div className="grid md:grid-cols-4 gap-8">
            {HOW_IT_WORKS.map(({ step, icon, title, desc }) => (
              <div key={step} className="text-center">
                <div className="text-4xl mb-3">{icon}</div>
                <div className="text-xs font-bold text-forest-500 mb-2">STEP {step}</div>
                <h3 className="font-semibold text-gray-900 mb-2">{title}</h3>
                <p className="text-sm text-gray-500">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="bg-gray-50 py-20 px-4">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-3xl font-bold text-center text-gray-900 mb-12">{t('landing.featuresTitle')}</h2>
          <div className="grid md:grid-cols-3 gap-6">
            {FEATURES.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="card">
                <div className="w-10 h-10 bg-forest-100 rounded-xl flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5 text-forest-700" />
                </div>
                <h3 className="font-semibold text-gray-900 mb-2">{title}</h3>
                <p className="text-sm text-gray-500">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Food Safety */}
      <section id="safety" className="py-20 px-4">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-amber-600" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900">{t('landing.safetyTitle')}</h2>
          </div>
          <div className="space-y-3">
            {SAFETY_POINTS.map((point, i) => (
              <div key={i} className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-forest-500 flex-shrink-0 mt-0.5" />
                <p className="text-gray-600 text-sm">{point}</p>
              </div>
            ))}
          </div>
          <div className="mt-6 p-4 bg-amber-50 border border-amber-200 rounded-xl">
            <p className="text-sm text-amber-800"><strong>Important:</strong> Smart Food Rescue is a coordination platform. We do not inspect food or guarantee its safety. All parties must exercise their own judgment. When in doubt, do not donate or distribute.</p>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-forest-800 text-white py-16 px-4 text-center">
        <h2 className="text-3xl font-bold mb-4">Ready to make a difference?</h2>
        <p className="text-forest-200 mb-8">Join our community of donors, NGOs and volunteers working together to reduce food waste.</p>
        <Link to="/register" className="btn btn-accent btn-lg">Get Started Free <ArrowRight className="w-5 h-5" /></Link>
      </section>

      {/* Footer */}
      <footer className="bg-gray-900 text-gray-400 py-10 px-4">
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Leaf className="w-5 h-5 text-forest-400" />
            <span className="text-white font-semibold">Smart Food Rescue</span>
            <span className="text-xs ml-2">Academic Project — CSE Mini Project</span>
          </div>
          <div className="flex gap-6 text-sm">
            <a href="#how-it-works" className="hover:text-white transition-colors">About</a>
            <button type="button" onClick={() => setLegalModal('privacy')} className="hover:text-white transition-colors">Privacy</button>
            <button type="button" onClick={() => setLegalModal('terms')} className="hover:text-white transition-colors">Terms</button>
            <a href="#safety" className="hover:text-white transition-colors">Food Safety</a>
          </div>
        </div>
      </footer>

      <Modal
        isOpen={!!legalModal}
        onClose={() => setLegalModal(null)}
        title={legalModal === 'privacy' ? 'Privacy Policy' : 'Terms of Use'}
        size="md"
      >
        {legalModal === 'privacy' ? (
          <div className="space-y-3 text-sm text-gray-600">
            <p>Smart Food Rescue collects only the contact, organization, and location details needed to coordinate surplus food donations and volunteer deliveries.</p>
            <p>Passwords are salted and hashed using bcrypt. Authentication sessions use signed JWT tokens, and sensitive bank account numbers are never stored.</p>
            <p>GPS coordinates during active volunteer deliveries are shared only with the associated donor, claiming NGO, and platform administrators.</p>
          </div>
        ) : (
          <div className="space-y-3 text-sm text-gray-600">
            <p>Smart Food Rescue is a coordination platform connecting food donors, verified NGOs, and verified volunteers. It does not inspect, certify, or guarantee the safety of listed food.</p>
            <p>Donors are responsible for accurately completing the food safety checklist and storage instructions. NGOs are responsible for assessing food suitability prior to distribution.</p>
            <p>Fraudulent listings, unsafe food handling, or misuse of verification codes may result in account suspension.</p>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default LandingPage;
