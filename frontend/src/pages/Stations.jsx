import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet';
import client, { errorMessage } from '../api/client.js';

const GIU = [30.0, 31.7]; // fallback map centre

export default function Stations() {
  const [stations, setStations] = useState([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    client
      .get('/stations')
      .then((r) => setStations(r.data))
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, []);

  const shown = stations.filter((s) => s.name.toLowerCase().includes(search.toLowerCase()));
  const centre = shown[0] ? [shown[0].lat, shown[0].lng] : GIU;

  return (
    <main className="page">
      <h1>Stations</h1>
      <input placeholder="Search station" value={search} onChange={(e) => setSearch(e.target.value)} />
      {error && <div className="error">{error}</div>}
      {loading && <p className="muted">Loading...</p>}

      <div className="map" style={{ marginTop: 12 }}>
        <MapContainer center={centre} zoom={14} style={{ height: '100%' }} key={shown.length}>
          <TileLayer
            attribution="&copy; OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {shown.map((s) => (
            <CircleMarker key={s.station_id} center={[s.lat, s.lng]} radius={10}
              pathOptions={{ color: '#B8812A', fillColor: '#B8812A', fillOpacity: 0.8 }}>
              <Popup>{s.name}<br />{s.available_bikes} {s.available_bikes === 1 ? 'bike' : 'bikes'} free</Popup>
            </CircleMarker>
          ))}
        </MapContainer>
      </div>

      {shown.map((s) => (
        <div className="card row" key={s.station_id}>
          <div>
            <b>{s.name}</b>
            <div className="muted">{s.available_bikes} {s.available_bikes === 1 ? 'bike' : 'bikes'} free, {s.free_docks} free {s.free_docks === 1 ? 'dock' : 'docks'}</div>
          </div>
          <Link className="btn ghost" to={`/bikes?station_id=${s.station_id}`}>Bikes</Link>
        </div>
      ))}
      {!loading && !shown.length && !error && <p className="muted">No stations found.</p>}
    </main>
  );
}
