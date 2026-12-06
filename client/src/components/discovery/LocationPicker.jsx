import React, { useEffect, useState } from 'react';
import { MapPin, Plus, X } from 'lucide-react';
import { api } from '../../lib/api';

export default function LocationPicker({ value = [], onChange }) {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (query.trim().length < 2) { setSuggestions([]); setError(''); return; }
    let active = true;
    const timer = setTimeout(() => {
      api.get(`/places/autocomplete?q=${encodeURIComponent(query.trim())}`)
        .then((result) => { if (active) { setSuggestions(result.features ?? []); setError(''); } })
        .catch((cause) => { if (active) setError(cause.message); });
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [query]);

  const add = (place) => {
    if (value.some((item) => item.placeId === place.placeId)) return;
    onChange([...value, place].slice(0, 10));
    setQuery(''); setSuggestions([]); setError('');
  };

  return <div className="space-y-3">
    <div className="flex flex-wrap gap-2">
      {value.map((place) => <span key={place.placeId} className="inline-flex items-center gap-2 rounded-full border border-[#7056D8]/20 bg-[#F0ECFF]/70 px-3 py-1.5 text-xs text-[#3d345f]">
        <MapPin className="h-3.5 w-3.5" />{place.label}<b>{place.currency}</b>
        <button type="button" aria-label={`Remove ${place.label}`} onClick={() => onChange(value.filter((item) => item.placeId !== place.placeId))}><X className="h-3.5 w-3.5" /></button>
      </span>)}
    </div>
    <div className="relative">
      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search any city, region, or neighborhood worldwide" className="w-full rounded-xl border border-slate-200 bg-[#FAF9F6] px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#7056D8]" aria-label="Search preferred locations" />
      {suggestions.length > 0 && <ul className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        {suggestions.map((place) => <li key={place.placeId}><button type="button" onClick={() => add(place)} className="flex w-full items-start gap-3 px-4 py-3 text-left text-sm hover:bg-[#F0ECFF]/60"><Plus className="mt-0.5 h-4 w-4 shrink-0 text-[#7056D8]" /><span>{place.label}<small className="block text-slate-500">{place.currency} · {place.country}</small></span></button></li>)}
      </ul>}
      {error && <p className="mt-2 text-xs text-rose-600">{error}</p>}
    </div>
    <p className="text-xs text-[#656377]">Add up to 10 preferred areas. Budgets use the currency of your first area; no exchange rate is applied.</p>
  </div>;
}
