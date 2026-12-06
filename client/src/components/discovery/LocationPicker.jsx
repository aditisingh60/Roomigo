import React, { useEffect, useRef, useState } from 'react';
import { MapPin, Plus, X } from 'lucide-react';
import { api } from '../../lib/api';

export default function LocationPicker({ value = [], onChange, inputRef, error: validationError = '' }) {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [error, setError] = useState('');
  const internalInputRef = useRef(null);

  useEffect(() => {
    if (query.trim().length < 2) { setSuggestions([]); setError(''); return; }
    let active = true;
    const timer = setTimeout(() => {
      api.get(`/places/autocomplete?q=${encodeURIComponent(query.trim())}`)
        .then((result) => { if (active) { setSuggestions(result.features ?? []); setError(''); } })
        .catch((cause) => { if (active) setError(cause.message); });
    }, 600);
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
      <input ref={inputRef || internalInputRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search any city, region, or neighborhood worldwide" className={`w-full rounded-xl border bg-[#FAF9F6] px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#7056D8] ${validationError ? 'border-rose-400' : 'border-slate-200'}`} aria-label="Search preferred locations" aria-invalid={!!validationError} aria-describedby={validationError ? 'preferred-location-error' : 'preferred-location-help'} />
      {suggestions.length > 0 && <ul className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        {suggestions.map((place) => <li key={place.placeId}><button type="button" onClick={() => add(place)} className="flex w-full items-start gap-3 px-4 py-3 text-left text-sm hover:bg-[#F0ECFF]/60"><Plus className="mt-0.5 h-4 w-4 shrink-0 text-[#7056D8]" /><span>{place.label}<small className="block text-slate-500">{place.currency} · {place.country}</small></span></button></li>)}
      </ul>}
      {validationError && <p id="preferred-location-error" role="alert" className="mt-2 text-sm text-rose-700">{validationError}</p>}
      {error && <p role="status" className="mt-2 text-xs text-rose-600">{error}</p>}
    </div>
    <p id="preferred-location-help" className="text-xs text-[#656377]">Type at least 2 letters, then select a suggestion to add the area. Add up to 10; budgets use the currency of your first area, with no exchange rate applied. Search results © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">OpenStreetMap contributors</a>.</p>
  </div>;
}
