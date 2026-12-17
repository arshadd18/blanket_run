import { useEffect, useState } from "react";

// "14:05" until `untilMs`, "0:00" after
export function useCountdown(untilMs) {
    const [now, setNow] = useState(Date.now());

    useEffect(() => {
        if (!untilMs) return;
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [untilMs]);

    const left = Math.max(0, (untilMs || 0) - now);
    const minutes = Math.floor(left / 60000);
    const seconds = Math.floor((left % 60000) / 1000);
    return { left, text: `${minutes}:${String(seconds).padStart(2, "0")}` };
}
