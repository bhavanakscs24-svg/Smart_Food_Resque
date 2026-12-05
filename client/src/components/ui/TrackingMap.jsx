import { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Custom icons
const makeIcon = (color) => L.divIcon({
  className: '',
  html: `<div style="width:28px;height:28px;border-radius:50%;background:${color};border:3px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;font-size:13px;"></div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

const volunteerIcon = L.divIcon({
  className: '',
  html: `<div style="width:36px;height:36px;border-radius:50%;background:#2563eb;border:3px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;font-size:18px;">🚴</div>`,
  iconSize: [36, 36],
  iconAnchor: [18, 18],
});

const pickupIcon = makeIcon('#16a34a');
const ngoIcon = makeIcon('#dc2626');

const FitBounds = ({ points }) => {
  const map = useMap();
  const pointsKey = points.map(p => p.join(',')).join('|');
  useEffect(() => {
    if (points.length > 1) {
      map.fitBounds(points, { padding: [40, 40] });
    } else if (points.length === 1) {
      map.setView(points[0], 14);
    }
  }, [map, points, pointsKey]);
  return null;
};

// points: { volunteer, pickup, ngo } — each [lat, lng] or null
const TrackingMap = ({ volunteer, pickup, ngo, volunteerName, status }) => {
  const allPoints = [volunteer, pickup, ngo].filter(Boolean);
  const center = allPoints[0] || [12.9716, 77.5946];

  const routePoints = [];
  if (volunteer && pickup) routePoints.push([volunteer, pickup]);
  if (volunteer && ngo && status === 'picked_up') routePoints.push([volunteer, ngo]);

  return (
    <div className="rounded-xl overflow-hidden border border-gray-200" style={{ height: 300 }}>
      <MapContainer center={center} zoom={13} style={{ height: '100%', width: '100%' }} scrollWheelZoom={false}>
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="© OpenStreetMap" />
        <FitBounds points={allPoints} />

        {pickup && (
          <Marker position={pickup} icon={pickupIcon}>
            <Popup>📦 Pickup Location</Popup>
          </Marker>
        )}
        {ngo && (
          <Marker position={ngo} icon={ngoIcon}>
            <Popup>🏢 NGO / Delivery Point</Popup>
          </Marker>
        )}
        {volunteer && (
          <Marker position={volunteer} icon={volunteerIcon}>
            <Popup>🚴 {volunteerName || 'Volunteer'}</Popup>
          </Marker>
        )}
        {routePoints.map((pts, i) => (
          <Polyline key={i} positions={pts} color="#2563eb" weight={3} dashArray="6 4" />
        ))}
      </MapContainer>
    </div>
  );
};

export default TrackingMap;
