import { useEffect, useRef } from 'react';
import {
  clearAuth,
  fetchCurrentUser,
  restoreSession,
  setSessionSummary,
} from '../features/auth/authSlice';
import { consumeExplicitLogout } from '../api/authApi';
import { clearUserProfile, fetchCurrentUserProfile } from '../features/users/usersSlice';
import {
  clearOrganizations,
  fetchOrganizations,
} from '../features/organizations/organizationsSlice';
import { hasSupabaseConfig } from '../config/env';
import { supabase } from '../lib/supabaseClient';
import { useAppDispatch } from './hooks';

let restoreStarted = false;

export const AuthSessionBootstrap = () => {
  const dispatch = useAppDispatch();
  const hydratedUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!hasSupabaseConfig || !supabase) {
      hydratedUserIdRef.current = null;
      dispatch(clearAuth());
      dispatch(clearUserProfile());
      dispatch(clearOrganizations());
      return undefined;
    }

    let active = true;

    const loadApplicationUser = (session: Parameters<typeof setSessionSummary>[0]) => {
      if (!active) return;
      hydratedUserIdRef.current = session.userId;
      dispatch(setSessionSummary(session));
      void Promise.all([
        dispatch(fetchCurrentUser()),
        dispatch(fetchCurrentUserProfile()),
        dispatch(fetchOrganizations()),
      ]);
    };

    if (!restoreStarted) {
      restoreStarted = true;
      void dispatch(restoreSession()).then((result) => {
        if (restoreSession.fulfilled.match(result) && result.payload.session) {
          hydratedUserIdRef.current = result.payload.session.userId;
          // The session is valid, so retry the backend user hydration if it
          // failed during restore instead of dropping back to the login page.
          if (!result.payload.user) {
            void dispatch(fetchCurrentUser());
          }
          void dispatch(fetchCurrentUserProfile());
          void dispatch(fetchOrganizations());
        }
      });
    }

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // Only clear authenticated state when the user explicitly signed out;
      // ignore background SIGNED_OUT events from transient token-refresh failures.
      if (event === 'SIGNED_OUT') {
        if (!consumeExplicitLogout()) {
          return;
        }
        hydratedUserIdRef.current = null;
        dispatch(clearAuth());
        dispatch(clearUserProfile());
        dispatch(clearOrganizations());
        return;
      }

      if (!session) return;

      const sessionSummary = {
        userId: session.user.id,
        expiresAt: session.expires_at ?? null,
      };

      if (event === 'SIGNED_IN') {
        // Supabase JS v2 can re-emit SIGNED_IN on tab refocus/session recovery;
        // avoid re-fetching auth/profile/organizations for an already-hydrated user.
        if (hydratedUserIdRef.current === session.user.id) {
          dispatch(setSessionSummary(sessionSummary));
          return;
        }
        loadApplicationUser(sessionSummary);
      } else if (event === 'USER_UPDATED') {
        dispatch(setSessionSummary(sessionSummary));
        void dispatch(fetchCurrentUser());
        void dispatch(fetchCurrentUserProfile({ force: true }));
      } else if (event === 'TOKEN_REFRESHED') {
        dispatch(setSessionSummary(sessionSummary));
      }
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [dispatch]);

  return null;
};