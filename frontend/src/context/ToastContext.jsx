import { createContext, useContext, useState, useCallback } from "react";

const ToastContext = createContext(() => {});

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext);

// toast("Claimed 5 blankets") or toast("Only 2 left", "error")
export function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);

    const toast = useCallback((text, tone = "ok") => {
        const id = Math.random();
        setToasts((list) => [...list, { id, text, tone }]);
        setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 4500);
    }, []);

    return (
        <ToastContext.Provider value={toast}>
            {children}
            <div className="fixed inset-x-0 bottom-4 z-[1000] flex flex-col items-center gap-2 px-4" aria-live="polite">
                {toasts.map((t) => (
                    <div
                        key={t.id}
                        className={`max-w-md rounded-lg px-4 py-3 text-sm font-bold shadow-lg ${
                            t.tone === "error" ? "bg-madder text-white" : "bg-night text-white"
                        }`}
                    >
                        {t.text}
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}
