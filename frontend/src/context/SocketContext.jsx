// Same idea as BookHub's SocketContext, but with the browser's native WebSocket
// (API Gateway WebSocket API; Socket.IO cannot run on Lambda).
// Server messages: {type:"board.changed"} {type:"notification"} {type:"claim.updated"} {type:"location"}
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { fetchAuthSession } from "aws-amplify/auth";
import conf from "../conf/conf.js";

const SocketContext = createContext({ online: false, subscribe: () => () => {} });

// eslint-disable-next-line react-refresh/only-export-components
export const useSocket = () => useContext(SocketContext);

export function SocketProvider({ enabled, children }) {
  const [online, setOnline] = useState(false);
  const listeners = useRef(new Set());

  useEffect(() => {
    if (!enabled || !conf.wsURL) return; // no socket locally: pages fall back to 5 s polling
    let ws;
    let retry;
    let closed = false;

    let delay = 3000;
    const reconnect = () => {
      if (closed) return;
      setOnline(false);
      retry = setTimeout(() => connect().catch(reconnect), delay);
      delay = Math.min(delay * 2, 30000);
    };

    const connect = async () => {
      const { tokens } = await fetchAuthSession();
      if (closed || !tokens?.idToken) return;
      ws = new WebSocket(`${conf.wsURL}?token=${tokens?.idToken?.toString()}`);
      ws.onopen = () => { delay = 3000; setOnline(true); };
      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data);
        listeners.current.forEach((fn) => fn(msg));
      };
      ws.onclose = reconnect;
    };
    connect().catch(reconnect);

    return () => {
      closed = true;
      clearTimeout(retry);
      ws?.close();
    };
  }, [enabled]);

  // subscribe(fn) returns an unsubscribe function
  const subscribe = useCallback((fn) => {
    listeners.current.add(fn);
    return () => listeners.current.delete(fn);
  }, []);

  return <SocketContext.Provider value={{ online, subscribe }}>{children}</SocketContext.Provider>;
}
