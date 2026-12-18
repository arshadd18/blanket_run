import LiveTrip from "./LiveTrip.jsx";
import { useState } from "react";
import { bundleService, claimService } from "../../services/index.js";
import { useLive } from "../../hooks/useLive.js";
import { useToast } from "../../context/ToastContext.jsx";
import { placeName } from "../../hooks/usePlaces.js";
import { itemLabel, errorText, timeAgo } from "../../utils/format.js";
import StockStripe from "../ui/StockStripe.jsx";
import Stepper from "../ui/Stepper.jsx";
import Button from "../ui/Button.jsx";
import { inputClass } from "../ui/Field.jsx";

const REASON_TEXT = {
    donation: "Donated",
    claim: "Claimed",
    cancel: "Claim cancelled",
    expire: "Claim ran out of time",
    pickup: "Picked up",
    "count at pickup": "Short at pickup",
    deliver: "Delivered",
    "need lowered": "Shelter needed fewer",
    reroute: "Rerouted",
    return: "Returned",
    adjust: "Written off",
};
const TRIP_TEXT = { CLAIMED: "Coming to pick up", PICKED_UP: "On the way to", RETURNING: "Bringing back" };

// One donated bundle on the collection point's page
export default function BundleCard({ bundle, places, onChange }) {
    const toast = useToast();
    const [panel, setPanel] = useState("");
    const [writeOff, setWriteOff] = useState({ qty: 1, reason: "" });
    const [busy, setBusy] = useState("");
    const trips = useLive(() => bundleService.claims(bundle.bundleId), { deps: [bundle.bundleId, bundle.updatedAt] });
    const history = useLive(() => (panel === "history" ? bundleService.history(bundle.bundleId) : Promise.resolve(null)), {
        pollMs: 0,
        deps: [panel, bundle.updatedAt],
    });

    const active = (trips.data || []).filter((c) => TRIP_TEXT[c.status]);

    const run = async (name, action, done) => {
        setBusy(name);
        try {
            await action();
            toast(done);
            setPanel("");
        } catch (error) {
            toast(errorText(error), "error");
        } finally {
            setBusy("");
            onChange();
            trips.reload();
        }
    };

    const { available, reserved, inTransit, delivered, adjusted } = bundle;

    return (
        <article className="rounded-xl bg-white p-4 ring-1 ring-line">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-xl font-bold">{itemLabel(bundle, bundle.total)}</h3>
                <span className="text-sm text-muted">Donated {timeAgo(bundle.createdAt)}</span>
            </div>

            <div className="mt-3">
                <StockStripe parts={{ available, reserved, inTransit, delivered, adjusted }} />
            </div>

            {active.length > 0 && (
                <ul className="mt-4 space-y-2 border-t border-line pt-3 text-sm">
                    {active.map((c) => (
                        <li key={c.claimId} className="flex flex-wrap items-center justify-between gap-2">
                            <span>
                                <b>{c.qty}</b> {TRIP_TEXT[c.status]} {c.status === "PICKED_UP" && placeName(places, c.shelterId)}
                            </span>
                            {c.status === "PICKED_UP" && <LiveTrip claim={c} shelter={places[c.shelterId]} />}
                            {c.status === "RETURNING" && (
                                <Button
                                    tone="warm"
                                    busy={busy === c.claimId}
                                    onClick={() => run(c.claimId, () => claimService.confirmReturn(c.claimId), `${c.qty} back on the shelf`)}
                                >
                                    They're back on the shelf
                                </Button>
                            )}
                        </li>
                    ))}
                </ul>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
                <Button tone="quiet" onClick={() => setPanel(panel === "history" ? "" : "history")} aria-expanded={panel === "history"}>
                    {panel === "history" ? "Hide history" : "History"}
                </Button>
                {available > 0 && (
                    <Button tone="quiet" onClick={() => setPanel(panel === "writeOff" ? "" : "writeOff")} aria-expanded={panel === "writeOff"}>
                        Fewer on the shelf?
                    </Button>
                )}
            </div>

            {panel === "writeOff" && (
                <form
                    className="mt-3 flex flex-wrap items-end gap-3 rounded-lg bg-frost p-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        run("writeOff", () => bundleService.adjust(bundle.bundleId, writeOff), `Wrote off ${writeOff.qty}`);
                    }}
                >
                    <div>
                        <p className="mb-1 text-sm text-muted">How many are missing or unusable</p>
                        <Stepper value={writeOff.qty} onChange={(qty) => setWriteOff({ ...writeOff, qty })} min={1} max={available} label="Write off" />
                    </div>
                    <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm">
                        <span className="text-muted">Why</span>
                        <input
                            className={inputClass}
                            value={writeOff.reason}
                            onChange={(e) => setWriteOff({ ...writeOff, reason: e.target.value })}
                            placeholder="Wet in the rain, torn…"
                            minLength={3}
                            required
                        />
                    </label>
                    <Button tone="danger" type="submit" busy={busy === "writeOff"}>
                        Write off {writeOff.qty}
                    </Button>
                </form>
            )}

            {panel === "history" && (
                <ol className="mt-3 max-h-72 divide-y divide-line overflow-y-auto rounded-lg bg-frost text-sm">
                    {(history.data?.movements || [])
                        .slice()
                        .reverse()
                        .map((m) => (
                            <li key={m.sk} className="flex justify-between gap-3 px-3 py-2">
                                <span>
                                    {REASON_TEXT[m.reason] || m.reason} <b>{m.qty}</b>
                                    {m.note && <span className="text-muted">: {m.note}</span>}
                                </span>
                                <span className="shrink-0 text-muted">{timeAgo(m.createdAt)}</span>
                            </li>
                        ))}
                </ol>
            )}
        </article>
    );
}
