import { MapContainer, TileLayer, CircleMarker, Polyline, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { useEffect } from "react";

const KIND = {
    shelter: { color: "#b8432f", radius: 9 },
    provider: { color: "#9a7414", radius: 9 },
    me: { color: "#1d2747", radius: 7 },
    volunteer: { color: "#7fa6d6", radius: 8 },
};

// Fit the view to the places on the map. Only re-fits when `fitKey` changes, so a moving "me" dot
// or a click on the map doesn't keep yanking the view around.
function Fit({ points, fitKey }) {
    const map = useMap();
    // "me" counts once (when it first appears), not every time it moves
    const key = fitKey ?? points.map((p) => (p.kind === "me" ? "me" : p.id)).join("|");

    useEffect(() => {
        if (points.length === 1) map.setView([points[0].lat, points[0].lng], 14);
        else if (points.length > 1) map.fitBounds(points.map((p) => [p.lat, p.lng]), { padding: [30, 30], maxZoom: 15 });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, map]);
    return null;
}

// points: [{ id, lat, lng, kind, label, onClick? }]. route: [[lat, lng], ...] drawn as a dashed line
function PickPoint({ onPick }) {
    useMapEvents({ click: ({ latlng }) => onPick(latlng.lat, latlng.lng) });
    return null;
}

export default function PlacesMap({ points, route, onPick, fitKey, className = "h-64" }) {
    const shown = points.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
    const center = shown[0] ? [shown[0].lat, shown[0].lng] : [23.1745, 79.95];

    return (
        <div className={`overflow-hidden rounded-xl ring-1 ring-line ${className}`}>
            <MapContainer center={center} zoom={13} className="h-full w-full" scrollWheelZoom={false}>
                {onPick && <PickPoint onPick={onPick} />}
                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                {route && <Polyline positions={route} pathOptions={{ color: "#1d2747", weight: 3, dashArray: "6 8" }} />}
                {shown.map((p) => (
                    <CircleMarker
                        key={p.id}
                        center={[p.lat, p.lng]}
                        radius={KIND[p.kind].radius}
                        pathOptions={{ color: "#fff", weight: 2, fillColor: KIND[p.kind].color, fillOpacity: 1 }}
                        eventHandlers={p.onClick ? { click: p.onClick } : undefined}
                    >
                        <Tooltip>{p.label}</Tooltip>
                    </CircleMarker>
                ))}
                <Fit points={shown} fitKey={fitKey} />
            </MapContainer>
        </div>
    );
}