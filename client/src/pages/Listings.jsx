import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, Plus, Bookmark, Flag, Search } from 'lucide-react';
import PropertyCard from '../components/cards/PropertyCard';
import Button from '../components/common/Button';
import LocationPicker from '../components/discovery/LocationPicker';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { useMatch } from '../context/MatchContext';
import { useChat } from '../context/ChatContext';

const formatRent = (amount, currency) => new Intl.NumberFormat(undefined, { style: 'currency', currency: currency || 'USD', maximumFractionDigits: 0 }).format(amount);

export function Listings() {
  const { currentUser } = useAuth();
  const { matches } = useMatch();
  const { createGroupConversation } = useChat();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState({ q: '', minRent: '', maxRent: '', currency: currentUser?.profile?.currency || 'INR', roomType: '', page: 1 });
  const [groupListing, setGroupListing] = useState(null);
  const [groupMembers, setGroupMembers] = useState([]);
  const [groupError, setGroupError] = useState('');
  const nearby = currentUser?.profile?.location?.coordinates;
  const params = new URLSearchParams({ page: String(filters.page), limit: '12', ...(filters.q ? { q: filters.q } : {}), ...(filters.minRent ? { minRent: filters.minRent } : {}), ...(filters.maxRent ? { maxRent: filters.maxRent } : {}), ...(filters.currency ? { currency: filters.currency } : {}), ...(filters.roomType ? { roomType: filters.roomType } : {}), ...(!filters.q && nearby?.length === 2 ? { longitude: String(nearby[0]), latitude: String(nearby[1]), radiusKm: '50' } : {}) });
  const listingsQuery = useQuery({ queryKey: ['listings', filters, nearby], queryFn: () => api.get(`/listings?${params}`) });
  const savedQuery = useQuery({ queryKey: ['savedListings'], queryFn: () => api.get('/listings/saved') });
  const savedIds = useMemo(() => new Set((savedQuery.data?.items || []).map((listing) => listing.id)), [savedQuery.data]);
  const saveMutation = useMutation({ mutationFn: ({ id, saved }) => saved ? api.delete(`/listings/${id}/save`) : api.post(`/listings/${id}/save`), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['savedListings'] }) });
  const listings = listingsQuery.data?.items || [];
  const startPlanning = async () => { setGroupError(''); try { const conversation = await createGroupConversation(groupListing.id, groupMembers); navigate('/chat', { state: { conversationId: conversation.id } }); } catch (e) { setGroupError(e.message); } };
  const report = async (id) => { const reason = window.prompt('Why are you reporting this listing? (scam, incorrect, unavailable, inappropriate, other)'); if (!reason) return; try { await api.post(`/listings/${id}/report`, { reason: ['scam','incorrect','unavailable','inappropriate'].includes(reason.toLowerCase()) ? reason.toLowerCase() : 'other', details: reason }); window.alert('Report submitted. Thank you.'); } catch (e) { window.alert(e.message); } };

  return <div className="mx-auto max-w-7xl space-y-7 px-4 py-8 sm:px-6 lg:px-8">
    <div className="flex flex-col justify-between gap-4 border-b border-[#556852]/15 pb-6 sm:flex-row sm:items-end"><div><p className="mb-2 inline-flex items-center gap-2 rounded-full bg-[#EBF1EA] px-3 py-1 text-xs font-semibold text-[#374435]"><MapPin className="h-3.5 w-3.5"/>Roomigo Spaces</p><h1 className="font-serif text-4xl text-[#232B20]">Find a place to call home</h1><p className="mt-2 text-sm text-[#616E5E]">Explore available rooms and homes near your preferred areas.</p></div><Link to="/spaces/new"><Button icon={Plus}>Post a listing</Button></Link></div>
    <form className="grid gap-3 rounded-2xl border border-[#556852]/15 bg-white p-4 md:grid-cols-6" onSubmit={(e) => { e.preventDefault(); setFilters((f) => ({ ...f, page: 1 })); }}>
      <label className="relative md:col-span-2"><Search className="absolute left-3 top-3 h-4 w-4 text-[#616E5E]"/><input value={filters.q} onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))} placeholder="City or neighborhood" className="w-full rounded-xl border p-2.5 pl-9 text-sm"/></label>
      <input aria-label="Minimum rent" type="number" min="0" value={filters.minRent} onChange={(e) => setFilters((f) => ({ ...f, minRent: e.target.value }))} placeholder="Min rent" className="rounded-xl border p-2.5 text-sm"/>
      <input aria-label="Maximum rent" type="number" min="0" value={filters.maxRent} onChange={(e) => setFilters((f) => ({ ...f, maxRent: e.target.value }))} placeholder="Max rent" className="rounded-xl border p-2.5 text-sm"/>
      <input aria-label="Currency code" maxLength="3" value={filters.currency} onChange={(e) => setFilters((f) => ({ ...f, currency: e.target.value.toUpperCase() }))} className="rounded-xl border p-2.5 text-sm"/>
      <select aria-label="Room type" value={filters.roomType} onChange={(e) => setFilters((f) => ({ ...f, roomType: e.target.value }))} className="rounded-xl border p-2.5 text-sm"><option value="">Any room type</option><option>Private room</option><option>Shared room</option><option>Entire place</option></select>
    </form>
    {listingsQuery.isError && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{listingsQuery.error.message}</p>}
    {listingsQuery.isLoading ? <p className="py-12 text-center text-[#616E5E]">Finding available spaces…</p> : listings.length ? <><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{listings.map((listing) => <div key={listing.id} className="relative"><PropertyCard title={listing.title} rent={`${formatRent(listing.rent, listing.currency)} / mo`} location={listing.locationLabel} beds={listing.bedrooms} baths={listing.bathrooms} type={listing.roomType} image={listing.photos[0]} amenities={listing.amenities} onView={() => { setGroupListing(listing); setGroupMembers([]); }}/><div className="absolute right-7 top-7 flex gap-2"><button aria-label={savedIds.has(listing.id) ? 'Unsave listing' : 'Save listing'} onClick={() => saveMutation.mutate({ id: listing.id, saved: savedIds.has(listing.id) })} className="rounded-full bg-white/90 p-2 text-[#435340] shadow"><Bookmark className={`h-4 w-4 ${savedIds.has(listing.id) ? 'fill-current' : ''}`}/></button><button aria-label="Report listing" onClick={() => report(listing.id)} className="rounded-full bg-white/90 p-2 text-[#435340] shadow"><Flag className="h-4 w-4"/></button></div></div>)}</div><div className="flex items-center justify-center gap-4"><button disabled={filters.page <= 1} onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))} className="rounded-full border px-4 py-2 text-sm disabled:opacity-40">Previous</button><span className="text-xs text-[#616E5E]">Page {filters.page} of {listingsQuery.data?.pages || 1}</span><button disabled={filters.page >= (listingsQuery.data?.pages || 1)} onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))} className="rounded-full border px-4 py-2 text-sm disabled:opacity-40">Next</button></div></> : <div className="rounded-3xl border border-dashed border-[#556852]/30 bg-white p-12 text-center"><h2 className="font-serif text-2xl text-[#232B20]">No spaces found yet</h2><p className="mt-2 text-sm text-[#616E5E]">Try another area or be the first to share a space.</p><Link className="mt-4 inline-block text-sm font-semibold text-[#556852] underline" to="/spaces/new">Post a listing</Link></div>}
    {groupListing && <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"><section className="w-full max-w-md space-y-4 rounded-3xl bg-[#FAF6EE] p-6 shadow-xl"><h2 className="font-serif text-2xl">Plan {groupListing.title} together</h2><p className="text-sm text-[#616E5E]">Choose 1–3 matched roommates to start a shared chat for this home.</p>{matches.length ? <div className="max-h-56 space-y-2 overflow-auto">{matches.map((match) => <label key={match.id} className="flex items-center gap-3 rounded-xl bg-white p-3 text-sm"><input type="checkbox" checked={groupMembers.includes(match.id)} onChange={(e) => setGroupMembers((old) => e.target.checked ? [...old, match.id].slice(0, 3) : old.filter((id) => id !== match.id))}/>{match.name}</label>)}</div> : <p className="rounded-xl bg-white p-3 text-sm">You need at least one mutual match before creating a group chat.</p>}{groupError && <p role="alert" className="text-sm text-rose-700">{groupError}</p>}<div className="flex justify-end gap-2"><button onClick={() => setGroupListing(null)} className="rounded-full border px-4 py-2 text-sm">Cancel</button><Button disabled={!groupMembers.length} onClick={startPlanning}>Start group chat</Button></div></section></div>}
  </div>;
}

export function NewListing() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [place, setPlace] = useState([]);
  const [photos, setPhotos] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ title: '', description: '', rent: '', deposit: '0', roomType: 'Private room', bedrooms: '1', bathrooms: '1', availableFrom: '', amenities: '' });
  const submit = async (event) => {
    event.preventDefault(); setError('');
    if (!place.length) { setError('Choose a location before publishing.'); return; }
    const location = place[0];
    try {
      const result = await api.post('/listings', { ...form, rent: Number(form.rent), deposit: Number(form.deposit), bedrooms: Number(form.bedrooms), bathrooms: Number(form.bathrooms), amenities: form.amenities.split(',').map((item) => item.trim()).filter(Boolean), photos, currency: location.currency, locationLabel: location.label, city: location.city || '', country: location.country || '', placeId: location.placeId, coordinates: location.coordinates, availableFrom: form.availableFrom });
      queryClient.invalidateQueries({ queryKey: ['listings'] }); navigate('/spaces');
    } catch (cause) { setError(cause.message); }
  };
  const uploadPhotos = async (event) => {
    setError(''); const files = Array.from(event.target.files || []).slice(0, 12 - photos.length); if (!files.length) return;
    setUploading(true);
    try {
      const signature = await api.post('/uploads/cloudinary/signature');
      const uploaded = await Promise.all(files.map(async (file) => { if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) throw new Error('Choose images under 10 MB each.'); const body = new FormData(); body.append('file', file); body.append('api_key', signature.apiKey); body.append('timestamp', String(signature.timestamp)); body.append('folder', signature.folder); body.append('signature', signature.signature); const response = await fetch(`https://api.cloudinary.com/v1_1/${signature.cloudName}/image/upload`, { method: 'POST', body }); const result = await response.json(); if (!response.ok) throw new Error(result.error?.message || 'Image upload failed.'); return result.secure_url; }));
      setPhotos((current) => [...current, ...uploaded].slice(0, 12));
    } catch (cause) { setError(cause.message); } finally { setUploading(false); event.target.value = ''; }
  };
  const change = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  return <div className="mx-auto max-w-3xl px-4 py-10"><Link to="/spaces" className="text-sm text-[#556852] underline">← All spaces</Link><form onSubmit={submit} className="mt-5 space-y-5 rounded-3xl border bg-white p-6 shadow-sm sm:p-9"><div><h1 className="font-serif text-3xl text-[#232B20]">Share your space</h1><p className="mt-1 text-sm text-[#616E5E]">Add details so potential roommates can picture living here.</p></div>{error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}<input required minLength="5" maxLength="140" value={form.title} onChange={change('title')} placeholder="Listing title" className="w-full rounded-xl border p-3 text-sm"/><textarea value={form.description} onChange={change('description')} maxLength="3000" placeholder="Describe the space" className="w-full rounded-xl border p-3 text-sm"/><LocationPicker value={place} onChange={setPlace}/><div className="grid gap-3 sm:grid-cols-2"><input required type="number" min="1" value={form.rent} onChange={change('rent')} placeholder="Monthly rent" className="rounded-xl border p-3 text-sm"/><input type="number" min="0" value={form.deposit} onChange={change('deposit')} placeholder="Deposit" className="rounded-xl border p-3 text-sm"/><select value={form.roomType} onChange={change('roomType')} className="rounded-xl border p-3 text-sm"><option>Private room</option><option>Shared room</option><option>Entire place</option></select><input required type="date" value={form.availableFrom} onChange={change('availableFrom')} className="rounded-xl border p-3 text-sm"/><input type="number" min="0" value={form.bedrooms} onChange={change('bedrooms')} placeholder="Bedrooms" className="rounded-xl border p-3 text-sm"/><input type="number" min="0" value={form.bathrooms} onChange={change('bathrooms')} placeholder="Bathrooms" className="rounded-xl border p-3 text-sm"/></div><input value={form.amenities} onChange={change('amenities')} placeholder="Amenities, comma separated" className="w-full rounded-xl border p-3 text-sm"/><label className="block rounded-2xl border border-dashed p-5 text-sm text-[#616E5E]">Listing photos (up to 12, max 10 MB each)<input type="file" accept="image/*" multiple onChange={uploadPhotos} disabled={uploading || photos.length >= 12} className="mt-3 block w-full"/></label><div className="flex flex-wrap gap-2">{photos.map((url) => <img key={url} src={url} alt="Listing" className="h-20 w-24 rounded-lg object-cover"/>)}</div><Button type="submit" disabled={uploading} className="w-full">{uploading ? 'Uploading photos…' : 'Publish listing'}</Button></form></div>;
}

export default Listings;
