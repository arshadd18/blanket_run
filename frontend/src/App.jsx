import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { SocketProvider } from "./context/SocketContext.jsx";
import { AuthProvider, useAuth } from "./context/AuthContext.jsx";
import { ToastProvider } from "./context/ToastContext.jsx";
import Login from "./pages/auth/Login.jsx";
import VolunteerHome from "./pages/volunteer/VolunteerHome.jsx";
import ShelterHome from "./pages/shelter/ShelterHome.jsx";
import ProviderHome from "./pages/provider/ProviderHome.jsx";
import RaceTest from "./pages/RaceTest.jsx";

// Only lets in the role the page is for; everyone else goes to their own page or to login
function RoleRoute({ role, children }) {
    const { user, loading } = useAuth();
    if (loading) return <p className="p-8 text-muted">Loading…</p>;
    if (!user) return <Navigate to="/login" replace />;
    if (user.role !== role) return <Navigate to={`/${user.role}`} replace />;
    return children;
}

function SignedIn({ children }) {
    const { user, loading } = useAuth();
    if (loading) return <p className="p-8 text-muted">Loading…</p>;
    return user ? children : <Navigate to="/login" replace />;
}

function Home() {
    const { user, loading } = useAuth();
    if (loading) return <p className="p-8 text-muted">Loading…</p>;
    return <Navigate to={user ? `/${user.role}` : "/login"} replace />;
}

export default function App() {
    return (
        <ToastProvider>
            <AuthProvider>
                <SocketProvider enabled>
                    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                        <Routes>
                            <Route path="/" element={<Home />} />
                            <Route path="/login" element={<Login />} />
                            <Route path="/volunteer" element={<RoleRoute role="volunteer"><VolunteerHome /></RoleRoute>} />
                            <Route path="/shelter" element={<RoleRoute role="shelter"><ShelterHome /></RoleRoute>} />
                            <Route path="/provider" element={<RoleRoute role="provider"><ProviderHome /></RoleRoute>} />
                            <Route path="/race" element={<SignedIn><RaceTest /></SignedIn>} />
                            <Route path="*" element={<Navigate to="/" replace />} />
                        </Routes>
                    </BrowserRouter>
                </SocketProvider>
            </AuthProvider>
        </ToastProvider>
    );
}
