import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { signOut } from "aws-amplify/auth";
import { meService } from "../services/index.js";
import api from "../services/api.js";
import { isDevAuth, getDevUser, setDevUser } from "../auth/session.js";

const AuthContext = createContext(null);

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    const refresh = useCallback(async () => {
        if (isDevAuth() && !getDevUser()) {
            setUser(null);
            setLoading(false);
            return null;
        }
        try {
            const me = await meService.get();
            setUser(me);
            return me;
        } catch {
            setUser(null);
            return null;
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        // A rejected session must also close a dashboard that is already open.
        const interceptor = api.interceptors.response.use(undefined, (error) => {
            if (error.code === "NO_SESSION" || error.response?.status === 401) {
                setUser(null);
            }
            return Promise.reject(error);
        });
        refresh();
        return () => api.interceptors.response.eject(interceptor);
    }, [refresh]);

    const loginAs = async (devUser) => {
        setDevUser(devUser);
        setLoading(true);
        return refresh();
    };

    const logout = async () => {
        if (isDevAuth()) setDevUser("");
        else await signOut();
        setUser(null);
    };

    return (
        <AuthContext.Provider value={{ user, setUser, loading, refresh, loginAs, logout }}>
            {children}
        </AuthContext.Provider>
    );
}
