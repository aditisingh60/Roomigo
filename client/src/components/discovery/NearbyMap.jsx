import React from 'react';
import { CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet';

export default function NearbyMap({ center, profiles }) {
  return <div className="h-[420px] overflow-hidden rounded-3xl border border-[#556852]/20 shadow-sm">
    <MapContainer center={[center[1], center[0]]} zoom={11} scrollWheelZoom={false} className="h-full w-full">
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {profiles.filter((person) => person.profile?.location?.coordinates?.length === 2).map((person) => {
        const [longitude, latitude] = person.profile.location.coordinates;
        return <CircleMarker key={person.id} center={[latitude, longitude]} radius={9} pathOptions={{ color: '#435340', fillColor: '#F7E599', fillOpacity: 0.9 }}>
          <Popup><strong>{person.name}</strong><br />{person.profile.preferredLocality || person.profile.preferredCity}</Popup>
        </CircleMarker>;
      })}
    </MapContainer>
  </div>;
}
