import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const pin = (content, selected = false) => L.divIcon({ className: '', html: `<div style="width:${selected ? 50 : 42}px;height:${selected ? 50 : 42}px;border-radius:50%;display:grid;place-items:center;background:${selected ? '#e4572e' : '#fff'};border:2px solid ${selected ? '#fff' : '#e4572e'};box-shadow:0 4px 14px #0005;font:700 11px Inter, sans-serif;color:${selected ? '#fff' : '#10201f'}">${content}</div>`, iconSize: [selected ? 50 : 42, selected ? 50 : 42], iconAnchor: [selected ? 25 : 21, selected ? 25 : 21] });
const emojiFor = (restaurant) => ({ BBQ: '🍖', Biryani: '🍛', Karahi: '🍲', 'Fast food': '🍟', Burgers: '🍔', Pizza: '🍕', Chinese: '🥡', Cafe: '☕', Desserts: '🍰', Beverages: '🥤', Breakfast: '🍳', Seafood: '🦐' })[restaurant.cuisines?.[0]] || '🍽️';
const distanceKm = (a, r) => { const rad = (n) => n * Math.PI / 180; const p1 = rad(a[0]), p2 = rad(r.lat), dp = rad(r.lat - a[0]), dl = rad(r.lng - a[1]); const x = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2; return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x)); };

export function LocationPicker({ lat, lng, onChange }) {
  const host = useRef(null), map = useRef(null), marker = useRef(null), change = useRef(onChange);
  change.current = onChange;
  useEffect(() => {
    if (!host.current || map.current) return;
    const initial = Number.isFinite(lat) && Number.isFinite(lng) ? [lat, lng] : [24.8607, 67.0011];
    map.current = L.map(host.current).setView(initial, 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap contributors', maxZoom: 19 }).addTo(map.current);
    marker.current = L.marker(initial, { draggable: true }).addTo(map.current);
    marker.current.on('dragend', () => { const p = marker.current.getLatLng(); change.current(p.lat, p.lng); });
    map.current.on('click', (e) => { marker.current.setLatLng(e.latlng); change.current(e.latlng.lat, e.latlng.lng); });
    return () => { map.current?.remove(); map.current = null; };
  }, []);
  useEffect(() => { if (map.current && Number.isFinite(lat) && Number.isFinite(lng)) { marker.current?.setLatLng([lat, lng]); map.current.panTo([lat, lng]); } }, [lat, lng]);
  return <div ref={host} className="h-56 w-full overflow-hidden rounded-xl border border-slate-200" aria-label="Pick restaurant location on map" />;
}

export default function MarketplaceMap({ restaurants, theme, onOpen, onNearMe, onLocation, onSearchArea, userLocation }) {
  const host = useRef(null), map = useRef(null), markers = useRef([]), [selected, setSelected] = useState(null), [moved, setMoved] = useState(false), [origin, setOrigin] = useState(null);
  useEffect(() => {
    if (!host.current || map.current) return;
    map.current = L.map(host.current, { zoomControl: false }).setView([24.8607, 67.0011], 12);
    L.control.zoom({ position: 'bottomright' }).addTo(map.current);
    const url = theme === 'dark' ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png' : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    const attribution = theme === 'dark' ? '&copy; OpenStreetMap &copy; CARTO' : '&copy; OpenStreetMap contributors';
    L.tileLayer(url, { attribution, maxZoom: 19 }).addTo(map.current);
    map.current.on('moveend', () => setMoved(true));
    return () => { map.current?.remove(); map.current = null; };
  }, [theme]);
  useEffect(() => {
    if (!map.current) return;
    markers.current.forEach((m) => m.remove());
    const located = restaurants.filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng) && Math.abs(r.lat) <= 90 && Math.abs(r.lng) <= 180);
    markers.current = located.map((r) => {
      const m = L.marker([r.lat, r.lng], { icon: pin(`${emojiFor(r)}<br>${r.ratingCount ? (r.ratingSum / r.ratingCount).toFixed(1) : '—'}`, selected?.id === r.id) }).addTo(map.current);
      m.on('click', () => setSelected(r)); return m;
    });
    if (located.length && !map.current._restaurantsFit) { map.current.fitBounds(L.latLngBounds(located.map((r) => [r.lat, r.lng])), { padding: [35, 35], maxZoom: 13 }); map.current._restaurantsFit = true; }
  }, [restaurants, selected, theme]);
  const nearMe = () => { onNearMe?.(); navigator.geolocation?.getCurrentPosition(({ coords }) => { const p = [coords.latitude, coords.longitude]; setOrigin(p); onLocation?.(p); map.current?.setView(p, 13); L.circleMarker(p, { radius: 8, color: '#fff', weight: 3, fillColor: '#3687ff', fillOpacity: 1 }).addTo(map.current); }, () => {}, { enableHighAccuracy: true, timeout: 10000 }); };
  return <div className="relative h-[calc(100vh-150px)] min-h-[430px] overflow-hidden rounded-[24px] border border-[var(--market-line)]">
    <div ref={host} className="absolute inset-0" />
    <div className="absolute left-3 right-3 top-3 z-[500] flex gap-2"><button type="button" onClick={nearMe} className="min-h-11 rounded-full bg-[var(--market-glass)] px-4 text-xs font-bold text-[var(--market-ink)] shadow backdrop-blur">Near me</button>{moved && <button type="button" onClick={() => { const b = map.current.getBounds(); onSearchArea?.([[b.getSouth(), b.getWest()], [b.getNorth(), b.getEast()]]); setMoved(false); }} className="min-h-11 rounded-full bg-[#e4572e] px-4 text-xs font-bold text-white shadow">Search this area</button>}</div>
    {selected && <button onClick={() => onOpen(selected)} className="absolute bottom-4 left-3 right-3 z-[500] flex items-center gap-3 rounded-[20px] border border-[var(--market-line)] bg-[var(--market-glass)] p-3 text-left text-[var(--market-ink)] shadow-xl backdrop-blur-xl"><span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#e4572e] text-2xl">{selected.coverImage ? <img src={selected.coverImage} className="h-full w-full object-cover" alt="" /> : emojiFor(selected)}</span><span className="min-w-0 flex-1"><strong className="block truncate">{selected.name}</strong><span className="block truncate text-xs text-[var(--market-muted)]">{(selected.cuisines || []).join(' · ')} · ★ {selected.ratingCount ? (selected.ratingSum / selected.ratingCount).toFixed(1) : 'New'}{selected.prepTime ? ` · ${selected.prepTime} min` : ''}{userLocation ? ` · ${distanceKm(userLocation, selected).toFixed(1)} km` : ''}</span></span><span className="text-xs font-bold text-[#e4572e]">Open →</span></button>}
    {origin && <span className="sr-only">Your current location is shown on the map.</span>}
  </div>;
}
