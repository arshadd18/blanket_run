const HOUR = 3600000;
const cache = new Map();

// Include the remaining hours of the current night before 06:00 local time.
const overnightLow = ({ hourly, utc_offset_seconds: offset }, now) => {
    if (!Number.isFinite(offset)) return null;
    const local = new Date(now + offset * 1000);
    const start = new Date(local);
    start.setUTCHours(local.getUTCHours() < 6 ? local.getUTCHours() : 18, 0, 0, 0);
    const end = new Date(start);
    end.setUTCHours(start.getUTCHours() === 18 ? 30 : 6);
    const from = start.toISOString().slice(0, 16);
    const until = end.toISOString().slice(0, 16);
    const values = hourly.time.flatMap((time, i) =>
        time >= from && time < until && Number.isFinite(hourly.temperature_2m[i]) ? [hourly.temperature_2m[i]] : []);
    return values.length ? Math.min(...values) : null;
};

const tonightLow = async ({ lat, lng }, now = Date.now()) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    // Approximate coordinates are sufficient. Never send a shelter ID or volunteer position.
    const params = new URLSearchParams({
        latitude: lat.toFixed(2), longitude: lng.toFixed(2),
        hourly: "temperature_2m", timezone: "auto", forecast_days: "2",
    });
    const key = params.toString();
    let entry = cache.get(key);
    if (!entry || now >= entry.expires) {
        if (cache.size >= 500) cache.delete(cache.keys().next().value);
        const forecast = fetch("https://api.open-meteo.com/v1/forecast?" + key, { signal: AbortSignal.timeout(1500) })
            .then(response => response.ok ? response.json() : null)
            .catch(() => null);
        entry = { forecast, expires: now + HOUR };
        cache.set(key, entry);
    }
    try {
        const low = overnightLow(await entry.forecast, now);
        if (low !== null) return low;
    } catch {
        // Invalid or missing forecast. Keep the shelter's reported urgency.
    }
    if (cache.get(key) === entry) cache.delete(key);
    return null;
};

export { tonightLow };
