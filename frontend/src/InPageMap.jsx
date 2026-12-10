import React from 'react';

export default function InPageMap({ latitude, longitude, title, className = '' }) {
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const delta = 0.012;
  const bounds = `${lon - delta},${lat - delta},${lon + delta},${lat + delta}`;
  const mapUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bounds)}&layer=mapnik&marker=${encodeURIComponent(`${lat},${lon}`)}`;
  return <div className={`in-page-map ${className}`}>
    <iframe title={title || 'Shop location map'} src={mapUrl} loading="lazy" referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin"/>
    <span>Map data © OpenStreetMap contributors</span>
  </div>;
}
