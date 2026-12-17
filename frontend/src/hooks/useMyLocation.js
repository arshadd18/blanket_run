import { useEffect, useRef, useState } from "react";
import { meService } from "../services/index.js";

const SEND_EVERY_MS = 20000;

// Volunteer only. Watches the phone's GPS and sends it to the API at most every 20 s.
// Falls back to the last saved position if the browser says no.
export function useMyLocation(fallback, enabled = true) {
    const [position, setPosition] = useState(null);
    const [status, setStatus] = useState("asking");
    const lastSent = useRef(0);

    useEffect(() => {
        if (!enabled || !navigator.geolocation) {
            setStatus("off");
            return;
        }
        const id = navigator.geolocation.watchPosition(
            ({ coords }) => {
                const next = { lat: +coords.latitude.toFixed(5), lng: +coords.longitude.toFixed(5) };
                setPosition(next);
                setStatus("on");
                if (Date.now() - lastSent.current > SEND_EVERY_MS) {
                    lastSent.current = Date.now();
                    meService.sendLocation(next.lat, next.lng).catch(() => {});
                }
            },
            () => setStatus("off"),
            { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 },
        );
        return () => navigator.geolocation.clearWatch(id);
    }, [enabled]);

    return { position: position || fallback || null, status };
}
