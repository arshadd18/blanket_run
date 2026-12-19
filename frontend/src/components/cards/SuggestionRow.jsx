import { useState } from "react";
import Button from "../ui/Button.jsx";
import { placeName } from "../../hooks/usePlaces.js";
import { itemLabel, capitalize } from "../../utils/format.js";

const Priority = ({ level }) => {
    const style = level === "URGENT" ? "bg-madder/10 text-madder ring-madder/20" : level === "HIGH" ? "bg-wool/25 text-wool-dark ring-wool/40" : "bg-frost text-muted ring-line";
    return <span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ring-1 ${style}`}>{level === "URGENT" ? "Urgent" : level === "HIGH" ? "High priority" : "Standard"}</span>;
};

function Metric({ label, value, icon }) {
    return <div className="rounded-xl bg-frost px-3 py-2.5"><p className="flex items-center gap-1.5 text-xs font-semibold text-muted"><span aria-hidden="true">{icon}</span>{label}</p><p className="mt-1 font-bold tabular-nums text-night">{value}</p></div>;
}

// One pickup the volunteer could do: bundle at a collection point -> need at a shelter
export default function SuggestionRow({ suggestion, places, selected, onSelect, onClaim, busy }) {
    const { bundle, need, maxQty, tripKm, toDonorKm, etaMin } = suggestion;
    const [qty, setQty] = useState(maxQty);
    const amount = Math.min(qty, maxQty);
    const shelter = placeName(places, need.shelterId);
    const pickup = placeName(places, bundle.providerId);
    const weather = suggestion.priorityReason?.startsWith("Falls to ") ? suggestion.priorityReason : null;

    return (
        <li className={`rounded-2xl border bg-white p-4 shadow-sm transition-colors sm:p-5 ${selected ? "border-wool-dark ring-2 ring-wool/30" : "border-line"}`}>
            <button onClick={onSelect} className="block w-full rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wool-dark" aria-pressed={selected}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <Priority level={need.urgency} />
                    <span className="rounded-lg bg-night px-3 py-1.5 text-sm font-extrabold text-white">{need.qtyOpen} needed</span>
                </div>
                <p className="mt-4 text-xs font-bold uppercase tracking-[.12em] text-muted">Deliver to</p>
                <h3 className="mt-1 font-display text-xl font-extrabold leading-snug text-night">{shelter}</h3>
                <p className="mt-1 text-base font-semibold text-ink">{capitalize(itemLabel(need))}</p>
                <p className="mt-3 flex items-center gap-2 text-sm text-muted"><span className="grid h-6 w-6 place-items-center rounded-full bg-wool/25 text-wool-dark" aria-hidden="true">●</span>Pickup at <b className="text-ink">{pickup}</b></p>
            </button>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {toDonorKm !== null && <Metric label="To pickup" value={`${toDonorKm} km`} icon="↗" />}
                <Metric label="Pickup to shelter" value={`${tripKm} km`} icon="⌖" />
                <Metric label="Estimated trip" value={`${etaMin} min`} icon="◷" />
            </div>
            {weather && <p className="mt-3 flex items-center gap-2 rounded-xl bg-sky/15 px-3 py-2 text-sm font-semibold text-night"><span aria-hidden="true">☾</span>Cold tonight near the shelter: {weather.replace("Falls to ", "").replace("°C tonight", "°C")}</p>}
            {!weather && suggestion.priorityReason && <p className="mt-3 text-xs text-muted">Priority: {suggestion.priorityReason}</p>}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <div className="flex items-center gap-2 rounded-xl bg-frost p-1" role="group" aria-label="Choose pickup quantity">
                    <button type="button" className="grid h-11 w-11 place-items-center rounded-lg bg-white text-xl font-bold text-night shadow-sm ring-1 ring-line disabled:opacity-40" onClick={() => setQty(Math.max(1, amount - 1))} disabled={amount <= 1 || busy} aria-label="Decrease quantity">−</button>
                    <span className="min-w-12 text-center" aria-live="polite"><b className="text-xl tabular-nums text-night">{amount}</b><span className="sr-only"> items selected</span></span>
                    <button type="button" className="grid h-11 w-11 place-items-center rounded-lg bg-white text-xl font-bold text-night shadow-sm ring-1 ring-line disabled:opacity-40" onClick={() => setQty(Math.min(maxQty, amount + 1))} disabled={amount >= maxQty || busy} aria-label="Increase quantity">+</button>
                    <span className="pr-2 text-xs text-muted">of {maxQty}</span>
                </div>
                <Button tone="warm" busy={busy} disabled={maxQty < 1} className="min-w-32 flex-1 sm:flex-none" onClick={() => onClaim(suggestion, amount)}>
                    {busy ? "Claiming…" : `Claim ${amount}`}
                </Button>
            </div>
        </li>
    );
}
