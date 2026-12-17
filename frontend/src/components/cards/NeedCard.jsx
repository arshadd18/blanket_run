import { useState } from "react";
import { needService, claimService } from "../../services/index.js";
import { useLive } from "../../hooks/useLive.js";
import { useToast } from "../../context/ToastContext.jsx";
import { placeName } from "../../hooks/usePlaces.js";
import { itemLabel, errorText } from "../../utils/format.js";
import Urgency from "../ui/Urgency.jsx";
import StockStripe from "../ui/StockStripe.jsx";
import Stepper from "../ui/Stepper.jsx";
import Button from "../ui/Button.jsx";

const STATUS_TEXT = { OPEN: "Looking for volunteers", COVERED: "Fully claimed", FULFILLED: "All delivered", CANCELLED: "Cancelled" };
const TRIP_TEXT = { CLAIMED: "Going to pick up", PICKED_UP: "On the way", DELIVERED: "Delivered" };

function LiveTrip({ claim }) {
    const { data } = useLive(() => claimService.track(claim.claimId), { pollMs: 10000 });
    if (!data?.live) return null;
    return (
        <span className="text-muted">
            , {data.kmToShelter} km away, about {data.etaMin} min
        </span>
    );
}

// One need on the shelter's page, with its handoff code and the trips coming to it
export default function NeedCard({ need, places, onChange }) {
    const toast = useToast();
    const [editing, setEditing] = useState(false);
    const [qty, setQty] = useState(need.qtyNeeded);
    const [busy, setBusy] = useState("");
    const trips = useLive(() => needService.claims(need.needId), { deps: [need.needId, need.version] });

    const closed = need.status === "CANCELLED" || need.status === "FULFILLED";
    const incoming = (trips.data || []).filter((c) => TRIP_TEXT[c.status]);

    const run = async (name, action, done) => {
        setBusy(name);
        try {
            await action();
            toast(done);
            setEditing(false);
        } catch (error) {
            toast(errorText(error), "error");
        } finally {
            setBusy("");
            onChange();
            trips.reload();
        }
    };

    return (
        <article className={`rounded-xl bg-white p-4 ring-1 ring-line ${closed ? "opacity-70" : ""}`}>
            <div className="flex flex-wrap items-center gap-2">
                <Urgency level={need.urgency} />
                <span className="text-sm text-muted">{STATUS_TEXT[need.status]}</span>
            </div>

            <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
                <h3 className="text-xl font-bold">{itemLabel(need, need.qtyNeeded)}</h3>
                {!closed && (
                    <p className="text-right">
                        <span className="block text-sm text-muted">Handoff code</span>
                        <span className="font-display text-3xl font-extrabold tracking-[0.15em]">{need.handoffCode}</span>
                    </p>
                )}
            </div>

            <div className="mt-3">
                <StockStripe parts={{ delivered: need.qtyDelivered, coming: need.qtyCommitted, open: need.qtyOpen }} />
            </div>

            {incoming.length > 0 && (
                <ul className="mt-4 space-y-1 border-t border-line pt-3 text-sm">
                    {incoming.map((c) => (
                        <li key={c.claimId}>
                            <b>{c.qty}</b> from {placeName(places, c.providerId)}: {TRIP_TEXT[c.status]}
                            {c.status === "PICKED_UP" && <LiveTrip claim={c} />}
                        </li>
                    ))}
                </ul>
            )}

            {!closed && !editing && (
                <div className="mt-4 flex flex-wrap gap-2">
                    <Button tone="quiet" onClick={() => setEditing(true)}>
                        Change amount
                    </Button>
                    {need.urgency !== "URGENT" && (
                        <Button tone="quiet" busy={busy === "urgent"} onClick={() => run("urgent", () => needService.update(need.needId, { urgency: "URGENT" }), "Marked urgent")}>
                            Mark urgent
                        </Button>
                    )}
                    <Button
                        tone="danger"
                        busy={busy === "cancel"}
                        onClick={() => {
                            if (confirm("Cancel this need? Volunteers on the way will be asked to reroute or bring items back.")) {
                                run("cancel", () => needService.cancel(need.needId), "Need cancelled");
                            }
                        }}
                    >
                        Cancel need
                    </Button>
                </div>
            )}

            {editing && (
                <div className="mt-4 flex flex-wrap items-end gap-3 rounded-lg bg-frost p-3">
                    <div>
                        <p className="mb-1 text-sm text-muted">We need in total</p>
                        <Stepper value={qty} onChange={setQty} min={Math.max(need.qtyDelivered, 0)} max={10000} label="New amount" />
                    </div>
                    <Button busy={busy === "save"} onClick={() => run("save", () => needService.update(need.needId, { qty }), `Now asking for ${qty}`)}>
                        Save
                    </Button>
                    <Button tone="quiet" onClick={() => setEditing(false)}>
                        Keep {need.qtyNeeded}
                    </Button>
                    {qty < need.qtyCommitted + need.qtyDelivered && (
                        <p className="w-full text-sm text-muted">
                            {need.qtyCommitted + need.qtyDelivered - qty} are already claimed. Trips not picked up yet get smaller first; anyone already on the road is asked to reroute or bring the extra back.
                        </p>
                    )}
                </div>
            )}
        </article>
    );
}
