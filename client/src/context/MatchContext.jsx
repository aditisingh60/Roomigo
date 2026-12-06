import React, { createContext, useContext, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './AuthContext';
import { api } from '../lib/api';

const MatchContext = createContext(null);

function presentProfile(item, matchId) {
  const profile = item.profile || {};
  const image = profile.profilePic || '';
  return {
    id: item.id, matchId, name: item.name, age: profile.age, gender: profile.gender,
    occupationType: profile.occupationType, institution: profile.institution, occupation: profile.occupation, bio: profile.bio,
    images: image ? [image] : [], image,
    lifestyle: { smoking: profile.smoking, drinking: profile.drinking, sleepSchedule: profile.sleepSchedule, cleanliness: profile.cleanliness, pets: profile.pets },
    roomPreferences: { bhk: profile.bhk, bedroomType: profile.bedroomType, bathroomType: profile.bathroomType, furnishing: profile.furnishing },
    locationBudget: { preferredCity: profile.preferredCity, preferredLocality: profile.preferredLocality, minBudget: profile.minBudget, maxBudget: profile.maxBudget, currency: profile.currency || 'INR' },
    location: profile.preferredLocality || profile.preferredCity || '',
    budget: `${profile.currency || 'INR'} ${Number(profile.minBudget || 0).toLocaleString()}–${Number(profile.maxBudget || 0).toLocaleString()}`,
    compatibilityScore: item.compatibilityScore || 0,
  };
}

export function MatchProvider({ children }) {
  const { currentUser, isAuthenticated, isLoading } = useAuth();
  const queryClient = useQueryClient();
  const [passedProfileIds, setPassedProfileIds] = useState([]);
  const [currentMatch, setCurrentMatch] = useState(null);
  const enabled = isAuthenticated && !isLoading;
  const matchesQuery = useQuery({ queryKey: ['matches'], queryFn: () => api.get('/discovery/matches'), enabled });
  const likesQuery = useQuery({ queryKey: ['likes'], queryFn: () => api.get('/discovery/likes'), enabled });
  const matches = useMemo(() => (matchesQuery.data?.items || []).flatMap((match) => match.users.filter((user) => user.id !== currentUser?.id).map((user) => presentProfile(user, match.id))), [matchesQuery.data, currentUser?.id]);
  const likedProfiles = useMemo(() => (likesQuery.data?.items || []).map((user) => presentProfile(user)), [likesQuery.data]);

  const likeMutation = useMutation({
    mutationFn: (profileId) => api.post(`/discovery/likes/${profileId}`),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['likes'] });
      queryClient.invalidateQueries({ queryKey: ['roommates'] });
      if (result.matched) {
        queryClient.invalidateQueries({ queryKey: ['matches'] });
        const other = result.match.users.find((user) => user.id !== currentUser?.id);
        if (other) setCurrentMatch(presentProfile(other, result.match.id));
      }
    },
  });

  const likeProfile = (profile) => profile?.id ? likeMutation.mutateAsync(profile.id) : Promise.resolve();
  const removeMatch = async (profileId) => {
    const match = (matchesQuery.data?.items || []).find((entry) => entry.users.some((user) => user.id === profileId));
    if (!match) return;
    await api.delete(`/discovery/matches/${match.id}`);
    queryClient.invalidateQueries({ queryKey: ['matches'] });
  };
  const removeLikedProfile = async (profileId) => {
    await api.delete(`/discovery/likes/${profileId}`);
    queryClient.invalidateQueries({ queryKey: ['likes'] });
    queryClient.invalidateQueries({ queryKey: ['roommates'] });
  };
  const passProfile = (profileId) => setPassedProfileIds((previous) => previous.includes(profileId) ? previous : [...previous, profileId]);
  const resetPassedProfiles = () => setPassedProfileIds([]);
  const clearCurrentMatch = () => setCurrentMatch(null);

  return <MatchContext.Provider value={{ matches, likedProfiles, passedProfileIds, currentMatch, likeProfile, likeError: likeMutation.error?.message, removeMatch, removeLikedProfile, passProfile, resetPassedProfiles, clearCurrentMatch, isLoading: matchesQuery.isLoading || likesQuery.isLoading }}>
    {children}
  </MatchContext.Provider>;
}

export function useMatch() {
  const context = useContext(MatchContext);
  if (!context) throw new Error('useMatch must be used within a MatchProvider');
  return context;
}

export default MatchContext;
