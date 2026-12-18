import { BrowserRouter, Routes, Route, Navigate, Outlet } from "react-router-dom";
import { SocketProvider } from "./context/SocketContext.jsx";
import { AuthProvider, useAuth } from "./context/AuthContext.jsx";
import { ToastProvider } from "./context/ToastContext.jsx";
import Login from "./pages/auth/Login.jsx";
import VolunteerHome from "./pages/volunteer/VolunteerHome.jsx";
import ShelterHome from "./pages/shelter/ShelterHome.jsx";
import ProviderHome from "./pages/provider/ProviderHome.jsx";
import RaceTest from "./pages/RaceTest.jsx";

const dashboards = {
    volunteer: VolunteerHome,
    shelter: ShelterHome,
    provider: ProviderHome,
};

function PublicRoute() {
    const { user } = useAuth();
    return user ? <Navigate to={`/${user.role}`} replace /> : <Outlet />;
}

function PrivateRoute() {
    const { user } = useAuth();
    if (!user) return <Navigate to="/login" replace />;
    return <SocketProvider enabled><Outlet /></SocketProvider>;
}

function AppRoutes() {
    const { user, loading, logout } = useAuth();
    if (loading) return <p className="p-8 text-muted">Loading…</p>;
    if (user && !Object.hasOwn(dashboards, user.role)) {
        return <div role="alert">This account has no supported role. <button onClick={logout}>Sign out</button></div>;
    }

    return (
        <Routes>
            <Route element={<PublicRoute />}>
                <Route path="/login" element={<Login />} />
            </Route>
            <Route element={<PrivateRoute />}>
                {Object.entries(dashboards).map(([role, Dashboard]) => (
                    <Route key={role} path={`/${role}`} element={
                        user?.role === role ? <Dashboard /> : <Navigate to={`/${user?.role}`} replace />
                    } />
                ))}
                <Route path="/race" element={<RaceTest />} />
            </Route>
            <Route path="*" element={<Navigate to={user ? `/${user.role}` : "/login"} replace />} />
        </Routes>
    );
}

export default function App() {
    return (
        <ToastProvider>
            <AuthProvider>
                <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                    <AppRoutes />
                </BrowserRouter>
            </AuthProvider>
        </ToastProvider>
    );
}
