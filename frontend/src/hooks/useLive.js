import { useCallback, useEffect, useRef, useState } from "react";
import { useSocket } from "../context/SocketContext.jsx";

// Loads data and keeps it fresh: refetch on any WebSocket message, or every `pollMs` when the socket is off.
export function useLive(fetcher, { pollMs = 5000, onlinePollMs = 0, deps = [] } = {}) {
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const { online, subscribe } = useSocket();
    const fetcherRef = useRef(fetcher);
    fetcherRef.current = fetcher;

    const reload = useCallback(async () => {
        try {
            setData(await fetcherRef.current());
            setError(null);
        } catch (e) {
            setError(e);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);

    useEffect(() => {
        reload();
    }, [reload]);

    useEffect(() => subscribe(() => reload()), [subscribe, reload]);

    useEffect(() => {
        const interval = online ? onlinePollMs : pollMs;
        if (!interval) return;
        const timer = setInterval(reload, interval);
        return () => clearInterval(timer);
    }, [online, pollMs, onlinePollMs, reload]);

    return { data, error, reload, loading: data === null && !error };
}
