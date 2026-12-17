const EARTH_RADIUS_KM = 6371;
const toRad = (deg) => (deg * Math.PI) / 180;

const haversineKm = (a, b) => {
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
};

// Straight line x 1.4 is a fair guess for city roads
const roadKm = (a, b) => haversineKm(a, b) * 1.4;

// 12 km/h in IST peak hours (8-10, 17-20), 20 km/h otherwise
const etaMin = (a, b, now = new Date()) => {
    const istHour = new Date(now.getTime() + 5.5 * 3600_000).getUTCHours();
    const peak = (istHour >= 8 && istHour < 10) || (istHour >= 17 && istHour < 20);
    return Math.round((roadKm(a, b) / (peak ? 12 : 20)) * 60);
};

const hasPoint = (point) => !!point && Number.isFinite(point.lat) && Number.isFinite(point.lng);

export { haversineKm, roadKm, etaMin, hasPoint };
