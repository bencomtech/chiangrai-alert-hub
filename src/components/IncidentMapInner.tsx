'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { renderToStaticMarkup } from 'react-dom/server';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import { MAP_CENTER } from '@/lib/geo';
import { formatSmartDateTime } from '@/lib/format';
import type { Incident } from '@/types/incident';
import { RISK_STYLE, STATUS_LABEL, TYPE_ICON } from './StatusBadge';

export interface MapProps {
  incidents: Incident[];
  center?: [number, number];
  zoom?: number;
  fit?: boolean;
  selectedId?: string | null;
  onSelect?: (incident: Incident) => void;
  className?: string;
}

function pinIcon(i: Incident) {
  const Icon = TYPE_ICON[i.type];
  const resolved = i.status === 'resolved';
  const color = resolved ? '#16a34a' : RISK_STYLE[i.riskLevel].color;
  const pulse = !resolved && i.riskLevel === 'high' ? 'pulse' : '';
  const html = `<div class="ms-pin ${pulse}" style="background:${color};color:${color}"><span style="color:#fff;display:flex">${renderToStaticMarkup(
    <Icon />,
  )}</span></div>`;
  return L.divIcon({ html, className: 'ms-marker', iconSize: [34, 34], iconAnchor: [17, 17] });
}

export default function IncidentMapInner({
  incidents,
  center = MAP_CENTER,
  zoom = 9,
  fit,
  selectedId,
  onSelect,
  className,
}: MapProps) {
  const bounds = fit && incidents.length ? incidents.map((i) => i.coordinates) : undefined;
  return (
    <MapContainer
      center={center}
      zoom={zoom}
      bounds={bounds}
      boundsOptions={{ padding: [50, 50], maxZoom: 12 }}
      zoomSnap={0.25}
      className={className ?? 'h-full w-full'}
      scrollWheelZoom
    >
      <TileLayer
        attribution='&copy; OpenStreetMap'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {incidents.map((i) => (
        <Marker
          key={`${i.id}-${i.status}`}
          position={i.coordinates}
          icon={pinIcon(i)}
          zIndexOffset={i.id === selectedId ? 1000 : 0}
          eventHandlers={{ click: () => onSelect?.(i) }}
        >
          <Popup>
            <div className="text-sm">
              <p className="font-semibold text-slate-900">{i.title}</p>
              <p className="mt-0.5 text-xs text-slate-500">
                อ.{i.district} ต.{i.subdistrict} · {STATUS_LABEL[i.status]} · {formatSmartDateTime(i.reportedAt)}
              </p>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
