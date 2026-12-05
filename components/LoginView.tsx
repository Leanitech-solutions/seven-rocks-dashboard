import React, { useState, FormEvent, useRef, ChangeEvent } from 'react';
import { 
  LogIn, 
  User, 
  Shield, 
  Sparkles, 
  CheckCircle2, 
  ArrowRight,
  UserCheck,
  Upload,
  FileText,
  Phone,
  Mail,
  Calendar,
  Layers,
  X,
  Loader2,
  AlertCircle
} from 'lucide-react';
import { SevenRocksLogo } from './SevenRocksLogo';
import { LegalFooter } from './LegalFooter';
import { LEGAL_ENTITY } from '../lib/legalEntity';
import Link from 'next/link';
import { Tenant } from '../types';
import { useToast } from '../lib/useToast';
import { validatePasswordStrength } from '../lib/passwordPolicy';

interface LoginViewProps {
  tenants?: Tenant[];
  onLogin: (role: 'admin' | 'tenant', tenantId?: string, email?: string) => void;
  onSignUp?: (newTenant: Tenant) => void;
  onUpdateTenant?: (updated: Tenant) => void;
}

const formatDateYMD = (d: Date): string => {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const getDefaultCheckInDate = (): string => formatDateYMD(new Date());

const getDefaultCheckOutDate = (): string => {
  const d = new Date();
  d.setMonth(d.getMonth() + 3);
  return formatDateYMD(d);
};

export default function LoginView({ tenants = [], onLogin, onSignUp, onUpdateTenant }: LoginViewProps) {
  const { showToast, ToastElement } = useToast();
  const [activeTab, setActiveTab] = useState<'resident' | 'staff'>('resident');
  
  // Resident credentials login states
  const [residentEmail, setResidentEmail] = useState('');
  const [residentPassword, setResidentPassword] = useState('');
  const [residentError, setResidentError] = useState('');

  // Password recovery flow states (production-ready)
  const [isForgotMode, setIsForgotMode] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotStatus, setForgotStatus] = useState<{ type: 'error' | 'success'; message: string } | null>(null);
  const [isForgotSubmitting, setIsForgotSubmitting] = useState(false);
  const [forgotEmailSent, setForgotEmailSent] = useState(false);

  // Staff credentials login states (editable)
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffError, setStaffError] = useState('');

  // Sign up workflow states with password
  const [isSigningUp, setIsSigningUp] = useState(false);
  const [signUpName, setSignUpName] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');
  const [signUpPhone, setSignUpPhone] = useState('');
  const [signUpPropertyType, setSignUpPropertyType] = useState('Small Studio 29m2');
  const [signUpPropertyLocation, setSignUpPropertyLocation] = useState('Seven Rocks');
  const [signUpCheckIn, setSignUpCheckIn] = useState(getDefaultCheckInDate);
  const [signUpCheckOut, setSignUpCheckOut] = useState(getDefaultCheckOutDate);
  const [signUpAgeConfirmed, setSignUpAgeConfirmed] = useState(false);
  const [signUpPrivacyAccepted, setSignUpPrivacyAccepted] = useState(false);
  const [isSignUpSubmitting, setIsSignUpSubmitting] = useState(false);
  const [signUpSuccess, setSignUpSuccess] = useState(false);
  const [registeredTenantId, setRegisteredTenantId] = useState('');
  const [openTermsModal, setOpenTermsModal] = useState<'gdpr' | 'terms' | 'security' | 'cookies' | null>(null);

  const handleResidentSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setResidentError('');

    if (!residentEmail.trim()) {
      setResidentError('Please enter your email address.');
      return;
    }

    if (!residentPassword) {
      setResidentError('Please enter your password.');
      return;
    }

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: residentEmail.trim(), password: residentPassword, role: 'tenant' })
      });
      if (res.ok) {
        const data = await res.json();
        onLogin('tenant', data.id, residentEmail.trim());
      } else {
        setResidentError('Incorrect security password or email.');
      }
    } catch (err) {
      setResidentError('Network error. Please try again later.');
    }
  };

  const handleStaffSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setStaffError('');

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: staffEmail.trim(), password: staffPassword, role: 'admin' })
      });
      if (res.ok) {
        onLogin('admin');
      } else {
        setStaffError('Access Denied: Invalid staff email or password.');
      }
    } catch (err) {
      setStaffError('Network error. Please try again later.');
    }
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setForgotStatus(null);

    const cleanEmail = forgotEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setForgotStatus({ type: 'error', message: 'Please enter your registered email address.' });
      return;
    }

    setIsForgotSubmitting(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        setForgotStatus({
          type: 'error',
          message: data.error || 'Failed to send password reset email. Please try again.',
        });
      } else {
        setForgotEmailSent(true);
        setForgotStatus({
          type: 'success',
          message: data.message || 'If an account exists with this email, a reset link has been dispatched.',
        });
        showToast('Password reset link sent! Please check your inbox.');
      }
    } catch (err: any) {
      setForgotStatus({
        type: 'error',
        message: 'Network error. Please check your internet connection.',
      });
    } finally {
      setIsForgotSubmitting(false);
    }
  };

  const handleSignUpSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!signUpName.trim() || !signUpEmail.trim() || !signUpPhone.trim() || !signUpPassword) {
      showToast('Please fill in all contact details and set a secure password.', 'error');
      return;
    }

    const passwordError = validatePasswordStrength(signUpPassword);
    if (passwordError) {
      showToast(passwordError, 'error');
      return;
    }

    if (!signUpAgeConfirmed) {
      showToast('Please confirm you meet the minimum age requirement (14+ under Austrian law).', 'error');
      return;
    }

    if (!signUpPrivacyAccepted) {
      showToast('Please acknowledge the Data Protection Notice and Terms of Use before applying.', 'error');
      return;
    }

    const checkinDate = new Date(signUpCheckIn);
    const checkoutDate = new Date(signUpCheckOut);

    if (Number.isNaN(checkinDate.getTime()) || Number.isNaN(checkoutDate.getTime()) || checkoutDate.getTime() <= checkinDate.getTime()) {
      showToast('Check-out date must be after check-in date.', 'error');
      return;
    }

    setIsSignUpSubmitting(true);
    try {
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: signUpName.trim(),
          email: signUpEmail.trim().toLowerCase(),
          password: signUpPassword,
          phone: signUpPhone.trim(),
          propertyType: signUpPropertyType.trim(),
          leaseStart: signUpCheckIn,
          leaseEnd: signUpCheckOut,
          ageConfirmed: signUpAgeConfirmed,
          privacyAccepted: signUpPrivacyAccepted,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast(`Registration failed: ${err.error || 'Unknown error'}`, 'error');
        return;
      }

      const created = await res.json();
      setRegisteredTenantId(created.id);
      setSignUpSuccess(true);
    } catch {
      showToast('Network error. Please try again.', 'error');
    } finally {
      setIsSignUpSubmitting(false);
    }
  };

  const resetSignUpForm = () => {
    setSignUpName('');
    setSignUpEmail('');
    setSignUpPassword('');
    setSignUpPhone('');
    setSignUpPropertyType('Small Studio 29m2');
    setSignUpPropertyLocation('Seven Rocks');
    setSignUpCheckIn(getDefaultCheckInDate());
    setSignUpCheckOut(getDefaultCheckOutDate());
    setSignUpAgeConfirmed(false);
    setSignUpPrivacyAccepted(false);
    setSignUpSuccess(false);
    setIsSigningUp(false);
  };

  return (
    <div className="min-h-screen w-screen bg-brand-bg flex flex-col justify-between p-6 md:p-12 relative overflow-y-auto font-sans select-none">
      {ToastElement}
      
      {/* Background Decorative Graphic */}
      <div className="absolute top-[-20%] left-[-10%] w-[600px] h-[600px] rounded-full bg-brand-surface opacity-55 blur-3xl pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[500px] h-[500px] rounded-full bg-brand-primary/5 opacity-40 blur-3xl pointer-events-none" />

      {/* Header */}
      <div className="max-w-7xl mx-auto w-full z-10 flex items-center justify-between pb-8 border-b border-brand-border/60">
        <div className="flex items-center space-x-3 animate-fade-in">
          <div className="h-10 w-10 rounded-xl bg-brand-surface text-brand-primary flex items-center justify-center border border-brand-border shadow-brand p-1.5 shrink-0">
            <SevenRocksLogo className="h-full w-full text-brand-primary" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-brand-dark font-serif">Seven Rocks</h1>
            <p className="text-[10px] text-brand-stone font-semibold uppercase tracking-widest mt-0.5">Seven Rocks GmbH Suite Operations</p>
          </div>
        </div>
        <div className="hidden sm:flex items-center space-x-2 text-xs text-brand-secondary font-medium">
          <span className="h-2 w-2 rounded-full bg-brand-primary animate-pulse" />
          <span>System Online • 2026 Operations</span>
        </div>
      </div>

      {/* Main Container Section */}
      <div className="max-w-lg w-full mx-auto my-auto z-10 py-8">
        <div className="bg-white rounded-3xl border border-brand-border p-8 shadow-brand space-y-6 animate-scale-up">
          
          {signUpSuccess ? (
            /* Sign up success view */
            <div className="space-y-6 text-center py-4">
              <div className="h-12 w-12 bg-brand-surface border border-brand-border rounded-2xl flex items-center justify-center mx-auto text-brand-primary">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-bold text-brand-dark font-serif">Application Registered!</h3>
                <p className="text-xs text-brand-secondary leading-relaxed max-w-sm mx-auto font-medium">
                  Thank you, <strong className="text-brand-dark">{signUpName}</strong>. Your account has been logged with temporary ID <strong className="text-brand-dark font-mono">{registeredTenantId}</strong>.
                </p>
              </div>

              <div className="p-4 bg-brand-surface rounded-2xl border border-brand-border/60 text-left space-y-3">
                <h4 className="text-[10px] uppercase font-bold tracking-wider text-brand-stone">Next Steps in your Portal Onboarding</h4>
                
                <div className="space-y-2 text-xs">
                  <div className="flex items-start space-x-2.5">
                    <span className="h-5 w-5 bg-brand-primary text-white font-bold rounded-lg flex items-center justify-center shrink-0 text-[10px]">1</span>
                    <p className="text-brand-secondary font-medium mt-0.5">
                      <strong className="text-brand-dark">Admin Assignment:</strong> The operational staff has been alerted to allocate your room/suite number.
                    </p>
                  </div>
                  <div className="flex items-start space-x-2.5">
                    <span className="h-5 w-5 bg-[#DED9CF] text-brand-primary font-bold rounded-lg flex items-center justify-center shrink-0 text-[10px]">2</span>
                    <p className="text-brand-secondary font-medium mt-0.5">
                      <strong className="text-brand-dark">Contract & Verification:</strong> Your lease agreement and identity verification will be coordinated directly with management.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    // Prepopulate login email and sign in
                    setResidentEmail(signUpEmail);
                    onLogin('tenant', registeredTenantId);
                  }}
                  className="w-full py-3 bg-natural-orange hover:bg-[#E06C1B] text-white text-xs font-bold rounded-xl transition-all shadow-brand cursor-pointer"
                >
                  Enter Resident Onboarding Dashboard
                </button>
                <button
                  type="button"
                  onClick={resetSignUpForm}
                  className="w-full py-2.5 bg-white hover:bg-brand-bg text-brand-secondary border border-brand-border text-xs font-bold rounded-xl transition-all cursor-pointer"
                >
                  Back to Log In
                </button>
              </div>
            </div>
          ) : isSigningUp ? (
            /* Sign up form view */
            <form onSubmit={handleSignUpSubmit} className="space-y-5">
              <div className="flex justify-between items-center border-b border-brand-border pb-3">
                <div>
                  <h3 className="font-bold text-brand-dark text-lg font-serif">Apply for Resident Portal</h3>
                  <p className="text-[10px] text-brand-stone">Complete registration details to create your resident account</p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSigningUp(false)}
                  className="p-1.5 rounded-lg text-brand-stone hover:text-brand-secondary bg-brand-surface border border-brand-border"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3.5">
                {/* Name */}
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold text-brand-stone uppercase tracking-wider">Full Name</label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      placeholder="e.g. Liam Neumann"
                      value={signUpName}
                      onChange={(e) => setSignUpName(e.target.value)}
                      className="w-full bg-brand-surface border border-brand-border rounded-xl py-2.5 px-3.5 text-xs font-semibold text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                    />
                  </div>
                </div>

                {/* Email & Phone Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-brand-stone uppercase tracking-wider">Email Address</label>
                    <input
                      type="email"
                      required
                      placeholder="liam@example.com"
                      value={signUpEmail}
                      onChange={(e) => setSignUpEmail(e.target.value)}
                      className="w-full bg-brand-surface border border-brand-border rounded-xl py-2.5 px-3.5 text-xs font-semibold text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-brand-stone uppercase tracking-wider">Phone Number</label>
                    <input
                      type="tel"
                      required
                      placeholder="+49 176 998877"
                      value={signUpPhone}
                      onChange={(e) => setSignUpPhone(e.target.value)}
                      className="w-full bg-brand-surface border border-brand-border rounded-xl py-2.5 px-3.5 text-xs font-semibold text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary font-mono"
                    />
                  </div>
                </div>

                {/* Password Input */}
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold text-brand-stone uppercase tracking-wider">Create Portal Password *</label>
                  <input
                    type="password"
                    required
                    minLength={10}
                    placeholder="Min. 10 chars (uppercase, lowercase & number)"
                    value={signUpPassword}
                    onChange={(e) => setSignUpPassword(e.target.value)}
                    className="w-full bg-brand-surface border border-brand-border rounded-xl py-2.5 px-3.5 text-xs font-semibold text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  />
                  <p className="text-[10px] text-brand-stone">
                    Must be at least 10 characters with uppercase, lowercase, and a number.
                  </p>
                </div>

                {/* Property Type & Property Location Grid (Flexible / Non-required) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-brand-stone uppercase tracking-wider">Property Type (Optional)</label>
                    <select
                      value={signUpPropertyType}
                      onChange={(e) => setSignUpPropertyType(e.target.value)}
                      className="w-full bg-brand-surface border border-brand-border rounded-xl py-2.5 px-3.5 text-xs font-semibold text-brand-dark focus:outline-none"
                    >
                      <option value="Small Studio 29m2">Small Studio 29m2</option>
                      <option value="Standard Studio 33m2">Standard Studio 33m2</option>
                      <option value="Large Studio 38m2">Large Studio 38m2</option>
                      <option value="1BR Suite 44m2">1BR Suite 44m2</option>
                      <option value="2BR Family Suite 64m2">2BR Family Suite 64m2</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-brand-stone uppercase tracking-wider">Property Location</label>
                    <input
                      type="text"
                      value="Seven Rocks"
                      readOnly
                      disabled
                      className="w-full bg-slate-100 border border-brand-border rounded-xl py-2.5 px-3.5 text-xs font-semibold text-brand-stone cursor-not-allowed"
                    />
                  </div>
                </div>

                {/* Check-In and Check-Out Dates Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-brand-stone uppercase tracking-wider">Check-in Date *</label>
                    <input
                      type="date"
                      required
                      value={signUpCheckIn}
                      onChange={(e) => {
                        const newIn = e.target.value;
                        setSignUpCheckIn(newIn);
                        if (newIn) {
                          const d = new Date(newIn);
                          if (!isNaN(d.getTime())) {
                            d.setMonth(d.getMonth() + 3);
                            setSignUpCheckOut(formatDateYMD(d));
                          }
                        }
                      }}
                      className="w-full bg-brand-surface border border-brand-border rounded-xl py-2.5 px-3.5 text-xs font-semibold text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-brand-stone uppercase tracking-wider">Check-out Date *</label>
                    <input
                      type="date"
                      required
                      value={signUpCheckOut}
                      onChange={(e) => setSignUpCheckOut(e.target.value)}
                      className="w-full bg-brand-surface border border-brand-border rounded-xl py-2.5 px-3.5 text-xs font-semibold text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary font-mono"
                    />
                  </div>
                </div>
                {/* Age & Privacy Acknowledgements (§ 4(4) DSG & Art. 13 GDPR) */}
                <div className="space-y-2.5 pt-1 bg-brand-surface/70 border border-brand-border/80 rounded-xl p-3 text-[11px] text-brand-secondary">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={signUpAgeConfirmed}
                      onChange={(e) => setSignUpAgeConfirmed(e.target.checked)}
                      className="mt-0.5 h-3.5 w-3.5 rounded border-brand-border accent-brand-primary cursor-pointer"
                    />
                    <span className="leading-snug">
                      I confirm that I am at least 14 years old and legally eligible to submit a residency inquiry under Austrian law.
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={signUpPrivacyAccepted}
                      onChange={(e) => setSignUpPrivacyAccepted(e.target.checked)}
                      className="mt-0.5 h-3.5 w-3.5 rounded border-brand-border accent-brand-primary cursor-pointer"
                    />
                    <span className="leading-snug">
                      I acknowledge the{' '}
                      <button
                        type="button"
                        onClick={() => setOpenTermsModal('gdpr')}
                        className="font-bold text-brand-primary underline cursor-pointer"
                      >
                        Data Protection Notice
                      </button>{' '}
                      and{' '}
                      <button
                        type="button"
                        onClick={() => setOpenTermsModal('terms')}
                        className="font-bold text-brand-primary underline cursor-pointer"
                      >
                        Platform Terms of Use
                      </button>
                      .
                    </span>
                  </label>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsSigningUp(false)}
                  className="flex-1 py-3 bg-white hover:bg-brand-bg text-brand-secondary border border-brand-border text-xs font-bold rounded-xl transition-all cursor-pointer text-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSignUpSubmitting}
                  className="flex-1 py-3 bg-natural-orange hover:bg-[#E06C1B] disabled:opacity-60 text-white text-xs font-bold rounded-xl transition-all shadow-brand cursor-pointer text-center"
                >
                  {isSignUpSubmitting ? 'Registering...' : 'Submit Application'}
                </button>
              </div>
            </form>
          ) : isForgotMode ? (
            /* Production-Ready Forgot Password Form */
            <div className="space-y-4 animate-fade-in">
              <div className="text-center space-y-2">
                <h2 className="text-2xl font-extrabold text-brand-dark font-serif">Password Recovery</h2>
                <p className="text-xs text-brand-secondary">
                  Enter your registered account email address to receive a secure password reset link.
                </p>
              </div>

              {!forgotEmailSent ? (
                <form onSubmit={handleForgotSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-brand-secondary">Registered Email Address</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-brand-stone">
                        <Mail className="h-4 w-4" />
                      </div>
                      <input
                        type="email"
                        required
                        placeholder="e.g. sarah.j@example.com"
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        className="w-full bg-brand-surface border border-brand-border rounded-xl py-3 pl-10 pr-4 text-xs font-semibold text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                      />
                    </div>
                  </div>

                  {forgotStatus && forgotStatus.type === 'error' && (
                    <div className="p-3 rounded-xl border text-xs font-semibold bg-rose-50 border-rose-200 text-rose-700 flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
                      <span>{forgotStatus.message}</span>
                    </div>
                  )}

                  <div className="flex gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsForgotMode(false);
                        setForgotEmail('');
                        setForgotStatus(null);
                        setForgotEmailSent(false);
                      }}
                      className="flex-1 py-3 bg-white hover:bg-brand-bg text-brand-secondary border border-brand-border text-xs font-bold rounded-xl transition-all cursor-pointer text-center"
                    >
                      Back to Log In
                    </button>
                    <button
                      type="submit"
                      disabled={isForgotSubmitting}
                      className="flex-1 py-3 bg-brand-primary hover:bg-[#253D32] disabled:opacity-50 text-white text-xs font-bold rounded-xl transition-all shadow-brand cursor-pointer text-center flex items-center justify-center gap-2"
                    >
                      {isForgotSubmitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Sending Link...</span>
                        </>
                      ) : (
                        <span>Send Reset Link</span>
                      )}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-5 animate-fade-in text-center">
                  <div className="w-14 h-14 bg-emerald-50 border border-emerald-200 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto shadow-xs">
                    <CheckCircle2 className="h-8 w-8" />
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-base font-bold text-brand-dark font-serif">Check Your Inbox</h3>
                    <p className="text-xs text-brand-secondary leading-relaxed max-w-sm mx-auto">
                      We've dispatched a password reset link to your email address. Please click the link in that email to set your new password.
                    </p>
                  </div>

                  <div className="p-3 bg-brand-surface border border-brand-border rounded-xl text-xs font-mono font-bold text-brand-dark truncate max-w-xs mx-auto">
                    {forgotEmail}
                  </div>

                  <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl text-[11px] text-amber-800 text-left space-y-1">
                    <p className="font-bold flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                      <span>Didn't receive the email?</span>
                    </p>
                    <p className="text-amber-700">
                      Check your spam or junk folder, or click below to request another reset link.
                    </p>
                  </div>

                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      disabled={isForgotSubmitting}
                      onClick={handleForgotSubmit}
                      className="w-full py-2.5 bg-brand-surface hover:bg-brand-bg text-brand-dark border border-brand-border text-xs font-bold rounded-xl transition-all cursor-pointer text-center"
                    >
                      {isForgotSubmitting ? 'Resending...' : 'Resend Email'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsForgotMode(false);
                        setForgotEmail('');
                        setForgotStatus(null);
                        setForgotEmailSent(false);
                      }}
                      className="w-full py-2.5 bg-white hover:bg-brand-bg text-brand-secondary text-xs font-semibold rounded-xl transition-all cursor-pointer text-center"
                    >
                      Return to Log In
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Login forms (resident / staff) */
            <div className="space-y-5 animate-fade-in">
              {/* Card Greeting */}
              <div className="text-center space-y-2">
                <h2 className="text-2xl font-extrabold text-brand-dark font-serif">Portal Access</h2>
                <p className="text-xs text-brand-secondary">
                  Sign in to manage your premium lease agreement, order custom add-on services, or access staff dashboard.
                </p>
              </div>

              {/* Role Switcher Tab bar */}
              <div className="flex p-1 bg-brand-surface rounded-2xl border border-brand-border/60">
                <button
                  onClick={() => {
                    setActiveTab('resident');
                    setResidentError('');
                  }}
                  className={`flex-1 py-3.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-2 cursor-pointer ${
                    activeTab === 'resident'
                      ? 'bg-brand-primary text-white shadow-brand'
                      : 'text-brand-secondary hover:text-brand-dark'
                  }`}
                >
                  <User className="h-4 w-4" />
                  <span>Resident Portal</span>
                </button>
                <button
                  onClick={() => setActiveTab('staff')}
                  className={`flex-1 py-3.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-2 cursor-pointer ${
                    activeTab === 'staff'
                      ? 'bg-brand-primary text-white shadow-brand'
                      : 'text-brand-secondary hover:text-brand-dark'
                  }`}
                >
                  <Shield className="h-4 w-4" />
                  <span>Seven Rocks Staff</span>
                </button>
              </div>

              {/* Resident Login Form */}
              {activeTab === 'resident' && (
                <form onSubmit={handleResidentSubmit} className="space-y-4">
                  <div className="space-y-3.5">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-brand-secondary">Registered Email Address</label>
                      <div className="relative">
                        <input
                          type="email"
                          placeholder="sarah.j@example.com"
                          value={residentEmail}
                          onChange={(e) => setResidentEmail(e.target.value)}
                          className="w-full bg-brand-surface border border-brand-border rounded-xl py-3 px-4 text-xs font-semibold text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center">
                        <label className="block text-xs font-bold text-brand-secondary">Security Password</label>
                        <button
                          type="button"
                          onClick={() => {
                            setIsForgotMode(true);
                            setForgotEmail(residentEmail);
                            setForgotStatus(null);
                            setForgotEmailSent(false);
                          }}
                          className="text-[11px] font-bold text-brand-primary hover:underline cursor-pointer"
                        >
                          Forgot Password?
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          type="password"
                          placeholder="••••••••"
                          value={residentPassword}
                          onChange={(e) => setResidentPassword(e.target.value)}
                          className="w-full bg-brand-surface border border-brand-border rounded-xl py-3 px-4 text-xs font-semibold text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                        />
                      </div>
                    </div>

                    {residentError && (
                      <p className="text-[11px] text-rose-700 font-semibold">{residentError}</p>
                    )}
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3.5 bg-natural-orange hover:bg-[#E06C1B] text-white text-xs font-bold rounded-xl transition-all flex items-center justify-center space-x-2 shadow-brand cursor-pointer"
                  >
                    <span>Enter Resident Space</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <div className="pt-2 text-center">
                    <button
                      type="button"
                      onClick={() => setIsSigningUp(true)}
                      className="text-xs font-bold text-brand-primary hover:underline cursor-pointer"
                    >
                      New Resident? Sign Up & Apply Online
                    </button>
                  </div>

                </form>
              )}

              {/* Staff Login Form */}
              {activeTab === 'staff' && (
                <form onSubmit={handleStaffSubmit} className="space-y-4">
                  {staffError && (
                    <div className="p-3 bg-rose-50 border border-rose-100 text-rose-700 text-xs font-semibold rounded-xl leading-relaxed">
                      {staffError}
                    </div>
                  )}
                  <div className="space-y-3.5">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-brand-secondary">Staff Email Address</label>
                      <input
                        type="email"
                        required
                        placeholder="admin@sevenrocks.com"
                        value={staffEmail}
                        onChange={(e) => setStaffEmail(e.target.value)}
                        className="w-full bg-brand-surface border border-brand-border rounded-xl py-3 px-4 text-xs font-semibold text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center">
                        <label className="block text-xs font-bold text-brand-secondary">Security PIN / Password</label>
                        <button
                          type="button"
                          onClick={() => {
                            setIsForgotMode(true);
                            setForgotEmail(staffEmail);
                            setForgotStatus(null);
                            setForgotEmailSent(false);
                          }}
                          className="text-[11px] font-bold text-natural-olive hover:underline cursor-pointer"
                        >
                          Forgot Password?
                        </button>
                      </div>
                      <input
                        type="password"
                        required
                        placeholder="Security PIN"
                        value={staffPassword}
                        onChange={(e) => setStaffPassword(e.target.value)}
                        className="w-full bg-brand-surface border border-brand-border rounded-xl py-3 px-4 text-xs font-semibold text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full py-3.5 bg-natural-olive hover:bg-[#484833] text-natural-cream text-xs font-bold rounded-xl transition-all flex items-center justify-center space-x-2 shadow-brand cursor-pointer"
                  >
                    <span>Launch Control Center</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <div className="p-3 bg-brand-surface rounded-xl border border-brand-border/60 text-[10px] text-brand-stone leading-relaxed">
                    <strong className="text-brand-secondary block font-serif italic mb-0.5">Staff Clearance Access</strong>
                    Seven Rocks headquarters system permissions. All sessions are audited and bound to EMEA compliance rule locking.
                  </div>
                </form>
              )}
            </div>
          )}

        </div>
      </div>

      {/* Footer & Quick Compliance Summaries */}
      <div className="max-w-7xl mx-auto w-full z-10 pt-6 space-y-3">
        <div className="flex flex-wrap justify-center sm:justify-end gap-x-5 gap-y-2 text-[10px] text-brand-stone font-semibold uppercase tracking-wider px-4 sm:px-6">
          <button 
            type="button" 
            onClick={() => setOpenTermsModal('gdpr')} 
            className="hover:text-brand-primary cursor-pointer hover:underline uppercase"
          >
            GDPR Summary
          </button>
          <button 
            type="button" 
            onClick={() => setOpenTermsModal('terms')} 
            className="hover:text-brand-primary cursor-pointer hover:underline uppercase"
          >
            Terms of Use
          </button>
          <button 
            type="button" 
            onClick={() => setOpenTermsModal('security')} 
            className="hover:text-brand-primary cursor-pointer hover:underline uppercase"
          >
            Security &amp; Escrow Controls
          </button>
        </div>
        <LegalFooter
          variant="light"
          onOpenCookieNotice={() => setOpenTermsModal('cookies')}
          className="bg-transparent border-brand-border/60"
        />
      </div>

      {/* Compliance / Terms Modal Overlay */}
      {openTermsModal && (
        <div className="fixed inset-0 bg-[#2C2C2C]/55 backdrop-blur-xs flex items-center justify-center p-4 z-[999] animate-fade-in">
          <div className="bg-brand-bg rounded-3xl border border-brand-stone/60 max-w-xl w-full overflow-hidden shadow-2xl relative flex flex-col max-h-[85vh]">
            <div className="bg-brand-surface p-6 border-b border-brand-border flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Shield className="h-5 w-5 text-brand-primary" />
                <h3 className="font-serif font-bold text-natural-dark-olive text-base">
                  {openTermsModal === 'gdpr' && 'GDPR Compliance & Data Security Statement'}
                  {openTermsModal === 'cookies' && 'Cookie & Storage Notice (§ 165 Abs. 3 TKG 2021)'}
                  {openTermsModal === 'terms' && 'Platform Terms of Use'}
                  {openTermsModal === 'security' && 'Security Lockages & Escrow Protections'}
                </h3>
              </div>
              <button 
                type="button" 
                onClick={() => setOpenTermsModal(null)} 
                className="p-1 text-brand-stone hover:text-brand-dark hover:bg-brand-border/40 rounded-full transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs text-brand-secondary font-medium leading-relaxed">
              {openTermsModal === 'gdpr' && (
                <>
                  <p>
                    Seven Rocks GmbH is fully compliant with the European Union General Data Protection Regulation (GDPR) (Regulation (EU) 2016/679). We implement highest security parameters for resident data privacy.
                  </p>
                  <div className="space-y-3 bg-white p-4 rounded-xl border border-brand-border">
                    <div className="flex items-start space-x-2">
                      <CheckCircle2 className="h-4 w-4 text-brand-primary mt-0.5 shrink-0" />
                      <div>
                        <strong className="text-brand-dark block">Identity Documents Vault</strong>
                        <span>Your uploaded government ID papers or passports are stored in an encrypted compliance vault. Access is restricted exclusively to authorized building managers.</span>
                      </div>
                    </div>
                    <div className="flex items-start space-x-2">
                      <CheckCircle2 className="h-4 w-4 text-brand-primary mt-0.5 shrink-0" />
                      <div>
                        <strong className="text-brand-dark block">Right to Anonymization (Right to be Forgotten)</strong>
                        <span>Within 30 days after checkout and security deposit refund settlement, residents can request complete anonymization of non-financial log activities.</span>
                      </div>
                    </div>
                    <div className="flex items-start space-x-2">
                      <CheckCircle2 className="h-4 w-4 text-brand-primary mt-0.5 shrink-0" />
                      <div>
                        <strong className="text-brand-dark block">No Third-Party Advertising Sharing</strong>
                        <span>We never share, lease, or monetize your contact numbers or booking history for third-party marketing or profiling purposes.</span>
                      </div>
                    </div>
                  </div>
                  <p className="text-[10px] text-brand-stone">
                    For privacy inquiries or GDPR requests, contact our {LEGAL_ENTITY.privacyContactLabel} at{' '}
                    <a href={`mailto:${LEGAL_ENTITY.privacyEmail}`} className="underline text-brand-dark">
                      {LEGAL_ENTITY.privacyEmail}
                    </a>{' '}
                    or read our full{' '}
                    <Link href="/privacy" className="underline text-brand-dark">Privacy Notice</Link>{' '}
                    / <Link href="/datenschutz" className="underline text-brand-dark">Datenschutz</Link>.
                  </p>
                </>
              )}

              {openTermsModal === 'cookies' && (
                <>
                  <p>
                    In accordance with § 165 Abs. 3 TKG 2021 and GDPR Art. 6(1), Seven Rocks uses <strong>strictly necessary storage only</strong> and does not load third-party tracking, analytics, advertising cookies, or external font/CSS CDNs.
                  </p>
                  <div className="space-y-3 bg-white p-4 rounded-xl border border-brand-border">
                    <div className="flex items-start space-x-2">
                      <CheckCircle2 className="h-4 w-4 text-brand-primary mt-0.5 shrink-0" />
                      <div>
                        <strong className="text-brand-dark block">seven_rocks_session (Strictly Necessary — HttpOnly Cookie)</strong>
                        <span>Stores your cryptographically signed authentication token (`SameSite=Lax`, `Secure` in production, 7-day validity or deleted on logout) exclusively to keep your signed-in session active.</span>
                      </div>
                    </div>
                    <div className="flex items-start space-x-2">
                      <CheckCircle2 className="h-4 w-4 text-brand-primary mt-0.5 shrink-0" />
                      <div>
                        <strong className="text-brand-dark block">Zero Tracking or Non-Essential Client Storage</strong>
                        <span>No analytics cookies, advertising pixels, browser profiling, or unnecessary `localStorage` PII tokens are stored on your device.</span>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {openTermsModal === 'terms' && (
                <>
                  <p>
                    By logging into or registering an account on the Seven Rocks portal, you agree to these platform and housing terms of use:
                  </p>
                  <div className="space-y-3 bg-white p-4 rounded-xl border border-brand-border">
                    <div className="flex items-start space-x-2">
                      <CheckCircle2 className="h-4 w-4 text-brand-primary mt-0.5 shrink-0" />
                      <div>
                        <strong className="text-brand-dark block">Digital Key Authorization</strong>
                        <span>Smart door access keys and numeric lock codes generated inside this portal are personal, non-transferable, and prohibited from being shared.</span>
                      </div>
                    </div>
                    <div className="flex items-start space-x-2">
                      <CheckCircle2 className="h-4 w-4 text-brand-primary mt-0.5 shrink-0" />
                      <div>
                        <strong className="text-brand-dark block">Seven Rocks GmbH Respect & Noise Policies</strong>
                        <span>Residents agree to observe strict quiet hours between 22:00 (10 PM) and 07:00 (7 AM) and maintain common luxury kitchens with maximum sanitation standards.</span>
                      </div>
                    </div>
                    <div className="flex items-start space-x-2">
                      <CheckCircle2 className="h-4 w-4 text-brand-primary mt-0.5 shrink-0" />
                      <div>
                        <strong className="text-brand-dark block">Contract Lockages</strong>
                        <span>Standard rental contracts are protected against unilateral alteration. Lease renewals and extensions follow active operational algorithms of 1.5x/2x deposit multiplier checks.</span>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {openTermsModal === 'security' && (
                <>
                  <p>
                    All billing, invoicing, and escrow holdings inside Seven Rocks are bound to automated operational security locks and legal deposit constraints:
                  </p>
                  <div className="space-y-3 bg-white p-4 rounded-xl border border-brand-border">
                    <div className="flex items-start space-x-2">
                      <CheckCircle2 className="h-4 w-4 text-brand-primary mt-0.5 shrink-0" />
                      <div>
                        <strong className="text-brand-dark block">Escrow Bank Segregation</strong>
                        <span>Your security deposit is legally stored in a separate, interest-bearing escrow bank account and is completely isolated from Seven Rocks corporate cash balances.</span>
                      </div>
                    </div>
                    <div className="flex items-start space-x-2">
                      <CheckCircle2 className="h-4 w-4 text-brand-primary mt-0.5 shrink-0" />
                      <div>
                        <strong className="text-brand-dark block">Move-In Security Check</strong>
                        <span>Room assignments and key activations are digitally locked until the security deposit verification and one-time admin fee payments are cleared.</span>
                      </div>
                    </div>
                    <div className="flex items-start space-x-2">
                      <CheckCircle2 className="h-4 w-4 text-brand-primary mt-0.5 shrink-0" />
                      <div>
                        <strong className="text-brand-dark block">Role-Based Administrative Controls &amp; Audit Logging</strong>
                        <span>Administrative pricing updates, contract edits, and resident PII access require authenticated staff/admin RBAC roles and are logged per &sect; 50 DSG.</span>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="p-4 bg-brand-surface border-t border-brand-border flex justify-end">
              <button 
                type="button" 
                onClick={() => setOpenTermsModal(null)} 
                className="px-4 py-2 bg-brand-primary hover:bg-[#4E4E37] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer animate-scale-up"
              >
                Understood & Close
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
