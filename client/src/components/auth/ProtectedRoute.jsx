import React from 'react';
import { Navigate, useLocation, Outlet } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const ProtectedRoute = ({ requireOnboarding = true }) => {
  const { isAuthenticated, currentUser, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <div className="min-h-[50vh] grid place-items-center text-sm text-[#656377]">Restoring your session…</div>;

  if (!isAuthenticated) {
    // Redirect unauthenticated guests to login
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Redirect users with incomplete profiles to onboarding
  if (
    requireOnboarding &&
    !currentUser?.onboardingCompleted &&
    location.pathname !== '/onboarding'
  ) {
    return <Navigate to="/onboarding" replace />;
  }

  return <Outlet />;
};

export default ProtectedRoute;

