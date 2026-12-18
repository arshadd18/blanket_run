import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { useSocket } from "../../context/SocketContext.jsx";
import conf from "../../conf/conf.js";
import NotificationBell from "./NotificationBell.jsx";

const ROLE_TEXT = { volunteer: "Volunteer", shelter: "Shelter", provider: "Collection point" };

export default function AppShell({ children }) {
    const { user, logout } = useAuth();
    const { online } = useSocket();
    const { pathname } = useLocation();
    const onRace = pathname === "/race";

    return (
        <div className="min-h-dvh">
            <header className="bg-night text-white">
                <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-3">
                    <Link to={`/${user?.role}`} className="text-xl font-extrabold">
                        Blanket Run
                    </Link>
                    <span className="hidden text-sm text-white/70 sm:inline">
                        {user?.name}, {ROLE_TEXT[user?.role]}
                    </span>
                    <span
                        className={`ml-auto h-2 w-2 rounded-full ${online ? "bg-moss" : "bg-white/30"}`}
                        title={online ? "Live updates on" : "Refreshing every few seconds"}
                    />
                    {user.role !== "volunteer" && <Link to="/location" className="text-sm font-bold">Location</Link>}
                    {conf.demoMode && <Link
                        to={onRace ? `/${user?.role}` : "/race"}
                        className="rounded-lg px-3 py-2 text-sm font-bold text-white/80 hover:bg-night-soft hover:text-white"
                    >
                        {onRace ? "Back" : "Race test"}
                    </Link>}
                    <NotificationBell />
                    <button onClick={logout} className="rounded-lg px-3 py-2 text-sm font-bold text-white/80 hover:bg-night-soft hover:text-white">
                        Sign out
                    </button>
                </div>
                {/* the blanket's border stripe */}
                <div className="flex h-1.5" aria-hidden="true">
                    <div className="flex-[5] bg-wool" />
                    <div className="flex-1 bg-madder" />
                    <div className="flex-[2] bg-sky" />
                    <div className="flex-1 bg-madder" />
                    <div className="flex-[5] bg-wool" />
                </div>
            </header>
            <main className="mx-auto max-w-5xl px-4 pb-24 pt-5">{children}</main>
        </div>
    );
}
