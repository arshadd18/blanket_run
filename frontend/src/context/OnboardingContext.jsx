import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthContext.jsx";
import Button from "../components/ui/Button.jsx";

const OnboardingContext = createContext({ replay: () => {} });
const STORAGE_PREFIX = "blanket-run:onboarding:v1:";

const SLIDES = {
    provider: [
        ["Welcome to Blanket Run", "Your blankets and useful items can reach neighbors who need them through nearby shelters and volunteers.", "heart"],
        ["Add your donations", "Choose the item and size, then record how many are ready. Available stock becomes visible for matching pickups.", "box"],
        ["Set your collection point", "Choose the entrance volunteers should use. A clear location helps them find and collect your donations.", "pin"],
        ["Track your contribution", "Follow what is on the shelf, claimed, in transit, delivered, or written off from your stock cards.", "chart"],
    ],
    shelter: [
        ["Welcome to Blanket Run", "Let nearby collection points and volunteers know what your community needs.", "heart"],
        ["Manage your needs", "Post the item, quantity, and urgency. Update or cancel a request as your situation changes.", "list"],
        ["Receive donations", "Volunteers claim matching stock and bring it from a collection point to your shelter.", "route"],
        ["Confirm handoffs", "Give the volunteer the four-digit code on your request when the items arrive. The delivery is counted after confirmation.", "check"],
    ],
    volunteer: [
        ["Welcome, Volunteer!", "You connect available donations with shelters that need them, one local pickup at a time.", "heart"],
        ["Find nearby pickups", "Use the map and pickup cards to compare collection points, shelter requests, distance, and estimated trip time.", "map"],
        ["Claim a pickup", "Choose a quantity up to the available amount and claim the task to reserve it for your trip.", "hand"],
        ["Collect the items", "Go to the collection point and confirm the number you actually picked up in your active trip.", "box"],
        ["Deliver to the shelter", "Take the items to the shelter. Enter the four-digit handoff code they provide to confirm delivery.", "check"],
    ],
};

const ICON_PATHS = {
    heart: <><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" /></>,
    box: <><path d="m3 7 9-4 9 4-9 4-9-4Z" /><path d="M3 7v10l9 4 9-4V7M12 11v10" /></>,
    pin: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    chart: <><path d="M4 19V5m0 14h17" /><path d="m7 15 4-4 3 2 6-7" /></>,
    list: <><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4 6h.01M4 12h.01M4 18h.01" /></>,
    route: <><circle cx="6" cy="18" r="2" /><circle cx="18" cy="6" r="2" /><path d="M8 18h3a3 3 0 0 0 3-3V9a3 3 0 0 1 3-3" /></>,
    check: <><path d="m5 12 4 4L19 6" /><circle cx="12" cy="12" r="10" /></>,
    map: <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z" /><path d="M9 3v15m6-12v15" /></>,
    hand: <><path d="M8 11V5a2 2 0 0 1 4 0v5-7a2 2 0 0 1 4 0v8-6a2 2 0 0 1 4 0v8a7 7 0 0 1-7 7h-1a7 7 0 0 1-5-2l-4-4a2 2 0 0 1 3-3l2 2" /></>,
};

function SlideIcon({ name }) {
    return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="h-12 w-12" aria-hidden="true">{ICON_PATHS[name]}</svg>;
}

function OnboardingModal({ role, onClose }) {
    const slides = SLIDES[role] || SLIDES.volunteer;
    const [index, setIndex] = useState(0);
    const titleId = "onboarding-title";
    const slide = slides[index];

    useEffect(() => {
        const closeOnEscape = (event) => { if (event.key === "Escape") onClose(); };
        window.addEventListener("keydown", closeOnEscape);
        return () => window.removeEventListener("keydown", closeOnEscape);
    }, [onClose]);

    return (
        <div className="fixed inset-0 z-[1200] flex items-center justify-center overflow-y-auto bg-night/70 p-3 backdrop-blur-sm sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
            <section role="dialog" aria-modal="true" aria-labelledby={titleId} className="my-auto w-full max-w-xl overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-white/20">
                <div className="relative bg-night px-6 pb-8 pt-7 text-white sm:px-9 sm:pb-10 sm:pt-9">
                    <button type="button" onClick={onClose} className="absolute right-4 top-4 rounded-lg px-3 py-2 text-sm font-bold text-white/70 hover:bg-white/10 hover:text-white" aria-label="Skip introduction">Skip</button>
                    <p className="text-xs font-bold uppercase tracking-[.18em] text-wool">A quick introduction</p>
                    <div key={index} className="mt-8 animate-[fade-in_.2s_ease-out]">
                        <div className="grid h-20 w-20 place-items-center rounded-2xl bg-wool/15 text-wool"><SlideIcon name={slide[2]} /></div>
                        <h2 id={titleId} className="mt-6 font-display text-3xl font-extrabold sm:text-4xl">{slide[0]}</h2>
                        <p className="mt-3 max-w-lg text-base leading-relaxed text-white/75">{slide[1]}</p>
                    </div>
                </div>
                <div className="px-5 py-5 sm:px-9 sm:py-6">
                    <div className="mb-5 flex items-center justify-between gap-4">
                        <p className="text-sm font-bold text-muted">{index + 1} <span className="font-normal">of {slides.length}</span></p>
                        <div className="flex gap-1.5" aria-label={`Slide ${index + 1} of ${slides.length}`}>
                            {slides.map((_, dot) => <span key={dot} className={`h-2 rounded-full ${dot === index ? "w-7 bg-wool-dark" : "w-2 bg-line"}`} />)}
                        </div>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                        <Button type="button" tone="quiet" onClick={() => setIndex((value) => Math.max(0, value - 1))} disabled={index === 0}>Previous</Button>
                        {index === slides.length - 1
                            ? <Button type="button" tone="warm" onClick={onClose}>Finish</Button>
                            : <Button type="button" onClick={() => setIndex((value) => Math.min(slides.length - 1, value + 1))}>Next <span aria-hidden="true">→</span></Button>}
                    </div>
                </div>
            </section>
        </div>
    );
}

export function OnboardingProvider({ children }) {
    const { user } = useAuth();
    const [open, setOpen] = useState(false);
    const key = user?.userId ? `${STORAGE_PREFIX}${user.userId}` : "";

    useEffect(() => {
        if (!key) { setOpen(false); return; }
        setOpen(localStorage.getItem(key) !== "done");
    }, [key]);

    const close = () => {
        if (key) localStorage.setItem(key, "done");
        setOpen(false);
    };
    const value = useMemo(() => ({ replay: () => setOpen(true) }), []);

    return (
        <OnboardingContext.Provider value={value}>
            {children}
            {open && user && <OnboardingModal key={user.userId} role={user.role} onClose={close} />}
        </OnboardingContext.Provider>
    );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useOnboarding = () => useContext(OnboardingContext);
