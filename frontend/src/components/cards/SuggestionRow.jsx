import { useState } from "react";
import Urgency from "../ui/Urgency.jsx";
import Stepper from "../ui/Stepper.jsx";
import Button from "../ui/Button.jsx";
import { placeName } from "../../hooks/usePlaces.js";
import { itemLabel, capitalize } from "../../utils/format.js";

// One pickup the volunteer could do: bundle at a collection point -> need at a shelter
export default function SuggestionRow({ suggestion, places, selected, onSelect, onClaim, busy }) {
    const { bundle, need, maxQty, tripKm, toDonorKm, etaMin } = suggestion;
    const [qty, setQty] = useState(maxQty);
    const amount = Math.min(qty, maxQty);

    return (
        <li className={`px-4 py-4 ${selected ? "bg-wool/10" : ""}`}>
            <button onClick={onSelect} className="block w-full text-left" aria-pressed={selected}>
                <div className="flex items-center gap-2">
                    <Urgency level={need.urgency} />
                    <span className="text-sm text-muted">{placeName(places, need.shelterId)} needs {need.qtyOpen}</span>
                </div>
                <p className="mt-1 font-bold">
                    {capitalize(itemLabel(need))} from {placeName(places, bundle.providerId)}
                </p>
                <p className="text-sm text-muted">
                    {toDonorKm !== null && `${toDonorKm} km to pickup, `}
                    {tripKm} km to the shelter, about {etaMin} min
                </p>
                {suggestion.priorityReason && <p className="text-sm text-muted">{suggestion.priorityReason}</p>}
            </button>
            <div className="mt-3 flex items-center gap-3">
                <Stepper value={amount} onChange={setQty} min={1} max={maxQty} label="How many to take" />
                <Button busy={busy} onClick={() => onClaim(suggestion, amount)}>
                    Claim {amount}
                </Button>
            </div>
        </li>
    );
}
