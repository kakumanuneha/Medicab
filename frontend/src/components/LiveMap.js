import React, { useEffect, useRef, useState } from 'react';

// Loads Leaflet from CDN once and caches it
let leafletLoaded = false;
let leafletLoadPromise = null;

function loadLeaflet() {
  if (leafletLoaded && window.L) return Promise.resolve(window.L);
  if (leafletLoadPromise) return leafletLoadPromise;
  leafletLoadPromise = new Promise((resolve, reject) => {
    // CSS
    if (!document.getElementById('leaflet-css')) {
      const link = document.createElement('link');
      link.id   = 'leaflet-css';
      link.rel  = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }
    // JS
    if (window.L) { leafletLoaded = true; resolve(window.L); return; }
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.onload = () => { leafletLoaded = true; resolve(window.L); };
    script.onerror = reject;
    document.head.appendChild(script);
  });
  return leafletLoadPromise;
}

export default function LiveMap({ userLat, userLng, driverLat, driverLng, height = 300 }) {
  const mapRef         = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef     = useRef({});
  const polylineRef    = useRef(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  // ── Init map once Leaflet is loaded ──────────────────────
  useEffect(() => {
    let mounted = true;
    loadLeaflet()
      .then((L) => {
        if (!mounted || !mapRef.current || mapInstanceRef.current) return;
        const lat = userLat || driverLat || 17.3850;
        const lng = userLng || driverLng || 78.4867;
        const map = L.map(mapRef.current, { zoomControl: true, attributionControl: false }).setView([lat, lng], 14);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '© OpenStreetMap contributors',
          maxZoom: 19,
        }).addTo(map);

        // Attribution compact
        map.attributionControl;
        L.control.attribution({ prefix: false }).addTo(map);

        mapInstanceRef.current = map;
        setReady(true);
      })
      .catch(() => { if (mounted) setError('Map failed to load. Check internet connection.'); });
    return () => { mounted = false; };
  }, []); // eslint-disable-line

  // ── Update markers & route whenever coords change ────────
  useEffect(() => {
    if (!ready) return;
    const L   = window.L;
    const map = mapInstanceRef.current;
    if (!L || !map) return;

    const createIcon = (color, label) => L.divIcon({
      className: '',
      html: `<div style="
        width:36px; height:36px; border-radius:50%;
        background:${color}; color:white; font-size:16px;
        display:flex; align-items:center; justify-content:center;
        border:3px solid white; box-shadow:0 2px 8px rgba(0,0,0,0.3);
      ">${label}</div>`,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });

    // User / patient marker (blue)
    if (userLat && userLng) {
      if (markersRef.current.user) {
        markersRef.current.user.setLatLng([userLat, userLng]);
      } else {
        markersRef.current.user = L.marker([userLat, userLng], {
          icon: createIcon('#0066FF', '📍'),
        }).addTo(map).bindPopup('<b>Patient Location</b>');
      }
    }

    // Driver / ambulance marker (red)
    if (driverLat && driverLng) {
      if (markersRef.current.driver) {
        markersRef.current.driver.setLatLng([driverLat, driverLng]);
      } else {
        markersRef.current.driver = L.marker([driverLat, driverLng], {
          icon: createIcon('#FF2D55', '🚑'),
        }).addTo(map).bindPopup('<b>Ambulance</b>');
      }
    }

    // Draw route line between patient and driver
    if (userLat && userLng && driverLat && driverLng) {
      const coords = [[userLat, userLng], [driverLat, driverLng]];
      if (polylineRef.current) {
        polylineRef.current.setLatLngs(coords);
      } else {
        polylineRef.current = L.polyline(coords, {
          color: '#FF2D55', weight: 3, dashArray: '8 6', opacity: 0.7,
        }).addTo(map);
      }
      // Fit map to show both markers
      const bounds = L.latLngBounds(coords).pad(0.25);
      map.fitBounds(bounds, { animate: true });
    } else {
      // Pan to whichever coord we have
      const lat = driverLat || userLat;
      const lng = driverLng || userLng;
      if (lat && lng) map.setView([lat, lng], 15, { animate: true });
    }
  }, [ready, userLat, userLng, driverLat, driverLng]);

  // ── Cleanup on unmount ────────────────────────────────────
  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  if (error) return (
    <div style={{ height, borderRadius: 10, border: '1px solid #E4E8F0', background: '#FFF5F7', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 8 }}>
      <div style={{ fontSize: 28 }}>🗺️</div>
      <div style={{ fontSize: 13, color: '#FF2D55', fontWeight: 600 }}>{error}</div>
    </div>
  );

  return (
    <div style={{ position: 'relative' }}>
      <div ref={mapRef} style={{ height, borderRadius: 10, border: '1px solid #E4E8F0', overflow: 'hidden', background: '#E8F4F8' }} />
      {!ready && (
        <div style={{ position: 'absolute', inset: 0, background: '#F0F2F8', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 8 }}>
          <div style={{ width: 24, height: 24, border: '3px solid #E4E8F0', borderTopColor: '#0066FF', borderRadius: '50%', animation: 'spin .8s linear infinite' }} />
          <div style={{ fontSize: 12, color: '#8896B0' }}>Loading map...</div>
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      )}
      {ready && (
        <div style={{ position: 'absolute', bottom: 8, left: 8, background: 'rgba(255,255,255,0.9)', borderRadius: 8, padding: '5px 10px', fontSize: 11, display: 'flex', gap: 12, zIndex: 1000, border: '1px solid #E4E8F0' }}>
          <span>📍 Patient</span>
          <span>🚑 Ambulance</span>
        </div>
      )}
    </div>
  );
}
