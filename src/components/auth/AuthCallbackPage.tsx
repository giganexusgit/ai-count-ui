import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, AlertCircle, Loader2, Mail } from 'lucide-react';
import { authApi } from '../../api/authApi';
import { useAppDispatch } from '../../app/hooks';
import {
  fetchCurrentUser,
  resendVerificationEmail,
  setSessionSummary,
} from '../../features/auth/authSlice';
import { fetchOrganizations } from '../../features/organizations/organizationsSlice';
import { fetchCurrentUserProfile } from '../../features/users/usersSlice';

interface AuthCallbackPageProps {
  navigate: (route: string) => void;
}

type VerificationStatus = 'verifying' | 'verified' | 'needs_login' | 'error';

export const AuthCallbackPage: React.FC<AuthCallbackPageProps> = ({ navigate }) => {
  const dispatch = useAppDispatch();
  const [status, setStatus] = useState<VerificationStatus>('verifying');
  const [message, setMessage] = useState('Verifying your email address...');
  const [resendEmail, setResendEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [resendFeedback, setResendFeedback] = useState('');
  const [resendError, setResendError] = useState('');

  useEffect(() => {
    let active = true;

    const handleCallback = async () => {
      try {
        const result = await authApi.verifyEmailCallback();
        if (!active) return;

        window.history.replaceState({}, '', '/auth/callback');

        if (result.session) {
          dispatch(setSessionSummary(result.session));
          void Promise.all([
            dispatch(fetchCurrentUser()),
            dispatch(fetchCurrentUserProfile()),
            dispatch(fetchOrganizations()),
          ]);
          setStatus('verified');
          setMessage('Your email has been verified. Redirecting to your workspace...');
          window.setTimeout(() => {
            if (active) {
              navigate('/dashboard');
            }
          }, 900);
        } else {
          setStatus('needs_login');
          setMessage('Your email confirmation is complete. Please sign in to continue.');
        }
      } catch (err) {
        if (!active) return;
        const errorMessage =
          err && typeof err === 'object' && 'message' in err
            ? String((err as { message: unknown }).message)
            : 'Unable to verify your email link. It may have expired or already been used.';
        setStatus('error');
        setMessage(errorMessage);
      }
    };

    void handleCallback();
    return () => {
      active = false;
    };
  }, [dispatch, navigate]);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resendEmail.trim() || resending) return;

    setResending(true);
    setResendFeedback('');
    setResendError('');

    try {
      await dispatch(resendVerificationEmail(resendEmail.trim())).unwrap();
      setResendFeedback(`Verification email sent to ${resendEmail.trim()}. Please check your inbox and spam folder.`);
    } catch (err) {
      setResendError(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Unable to resend verification email.',
      );
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col justify-between py-12 px-6">
      <div className="max-w-md mx-auto w-full text-center mb-6">
        <button
          onClick={() => navigate('/')}
          className="inline-flex items-center justify-center focus:outline-none"
        >
          <img
            src="/logo.png"
            alt="AICounts"
            className="h-14 w-auto object-contain mx-auto"
          />
        </button>
      </div>

      <div className="max-w-md mx-auto w-full bg-white border border-slate-300 p-8 rounded-xs shadow-xs">
        {status === 'verifying' && (
          <div className="text-center py-6 space-y-3">
            <Loader2 className="w-8 h-8 text-slate-900 animate-spin mx-auto" />
            <h2 className="text-lg font-bold text-slate-950 tracking-tight">
              Verifying Your Email
            </h2>
            <p className="text-xs text-slate-500">{message}</p>
          </div>
        )}

        {status === 'verified' && (
          <div className="text-center py-4 space-y-4">
            <div className="w-10 h-10 bg-emerald-50 border border-emerald-200 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-5 h-5 text-emerald-700" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-950 tracking-tight">
                Email Verified
              </h2>
              <p className="text-xs text-slate-600 mt-1">{message}</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="w-full py-2.5 bg-slate-950 hover:bg-slate-800 text-white text-xs font-medium rounded-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Continue to Workspace</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {status === 'needs_login' && (
          <div className="text-center py-4 space-y-4">
            <div className="w-10 h-10 bg-emerald-50 border border-emerald-200 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-5 h-5 text-emerald-700" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-950 tracking-tight">
                Email Confirmation
              </h2>
              <p className="text-xs text-slate-600 mt-1">{message}</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="w-full py-2.5 bg-slate-950 hover:bg-slate-800 text-white text-xs font-medium rounded-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Sign In to Workspace</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {status === 'error' && (
          <div className="space-y-5">
            <div className="flex items-start gap-3 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Email Verification Failed</p>
                <p className="mt-1">{message}</p>
              </div>
            </div>

            <form onSubmit={handleResend} className="space-y-3">
              <label className="block text-xs font-medium text-slate-700">
                Resend Confirmation Email
              </label>
              <div className="relative">
                <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={resendEmail}
                  onChange={(e) => setResendEmail(e.target.value)}
                  placeholder="Enter your registered email"
                  className="w-full text-xs pl-8 pr-3 py-2.5 border border-slate-300 rounded-xs focus:outline-none focus:border-slate-900 font-sans"
                />
              </div>

              {resendFeedback && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xs">
                  {resendFeedback}
                </div>
              )}

              {resendError && (
                <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xs">
                  {resendError}
                </div>
              )}

              <button
                type="submit"
                disabled={resending}
                className="w-full py-2.5 bg-slate-950 hover:bg-slate-800 text-white text-xs font-medium rounded-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <span>{resending ? 'Sending...' : 'Resend Verification Link'}</span>
              </button>
            </form>

            <div className="pt-4 border-t border-slate-100 text-center">
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="text-xs font-medium text-slate-900 hover:underline cursor-pointer"
              >
                Back to Sign In
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="max-w-md mx-auto w-full text-center mt-6 text-[11px] text-slate-400">
        AICounts Multi-Tenant Accounting Platform
      </div>
    </div>
  );
};
