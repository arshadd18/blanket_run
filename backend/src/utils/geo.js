import { GeoRoutesClient, CalculateRoutesCommand } from "@aws-sdk/client-geo-routes";
import { REGION } from "../constants.js";

const EARTH_RADIUS_KM = 6371;
const toRad = (deg) => (deg * Math.PI) / 180;

const haversineKm = (a, b) => {
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(Math.min(1, h)));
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

// Warm Lambda instances share fixed routes. Direction matters on one-way streets.
const routeKey = (a, b) => [a.lng, a.lat, b.lng, b.lat].join(",");
const cache = new Map();
const cachedRoute = (key) => cache.get(key);
const pending = new Map();
const CACHE_LIMIT = 256;
const TIMEOUT_MS = 1000;
const routes = process.env.AWS_SAM_LOCAL !== "true" &&
    (process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.ENABLE_ROAD_ROUTES === "true")
    ? new GeoRoutesClient({ region: REGION, maxAttempts: 1 })
    : null;

async function lookup(a, b) {
    const controller = new AbortController();
    let timer;
    try {
        const command = new CalculateRoutesCommand({
            Origin: [a.lng, a.lat],
            Destination: [b.lng, b.lat],
            TravelMode: "Car",
            Traffic: { Usage: "IgnoreTrafficData" },
            LegAdditionalFeatures: ["Summary"],
        });
        // Abort the HTTP call and bound the wait even during SDK credential resolution.
        const result = await Promise.race([
            routes.send(command, { abortSignal: controller.signal }),
            new Promise(resolve => {
                timer = setTimeout(() => {
                    controller.abort();
                    resolve(null);
                }, TIMEOUT_MS);
            }),
        ]);
        const { Distance, Duration } = result?.Routes?.[0]?.Summary ?? {};
        if (![Distance, Duration].every(n => Number.isFinite(n) && n > 0)) return null;
        return Object.freeze({ km: Distance / 1000, minutes: Math.round(Duration / 60) });
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
}

// Only opt into caching for fixed endpoints, never moving volunteer positions.
async function roadRoute(a, b, { cacheable = false } = {}) {
    const estimate = () => ({ km: roadKm(a, b), minutes: etaMin(a, b) });
    if (!routes || (a.lat === b.lat && a.lng === b.lng)) return estimate();
    if (!cacheable) return (await lookup(a, b)) ?? estimate();

    const key = routeKey(a, b);
    if (cache.has(key)) return cache.get(key);
    if (!pending.has(key)) {
        pending.set(key, lookup(a, b).then(route => {
            if (route) {
                if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
                cache.set(key, route);
            }
            return route;
        }).finally(() => pending.delete(key)));
    }
    return (await pending.get(key)) ?? estimate();
}

export { haversineKm, roadKm, etaMin, hasPoint, roadRoute, routeKey, cachedRoute };
