import { useState } from "react";
import { claimService } from "../../services/index.js";
import { useCountdown } from "../../hooks/useCountdown.js";
import { useToast } from "../../context/ToastContext.jsx";
import { placeName } from "../../hooks/usePlaces.js";
import { itemLabel, errorText } from "../../utils/format.js";
import Button from "../ui/Button.jsx";
import Stepper from "../ui/Stepper.jsx";
import { inputClass } from "../ui/Field.jsx";

const STEP = { CLAIMED: "Go to pickup", PICKED_UP: "On the road", RETURNING: "Bringing back" };

// One active trip for the volunteer. item: { itemType, category } of the bundle.
export default function TripCard({ claim, item, places, needsById, onChange }) {
    const toast = useToast();
    const [busy, setBusy] = useState("");
    const [counted, setCounted] = useState(claim.qty);
    const [code, setCode] = useState("");
    const countdown = useCountdown(claim.status === "CLAIMED" ? claim.claimExpiresAt : null);

    const from = placeName(places, claim.providerId);
    const to = placeName(places, claim.shelterId);
    const what = itemLabel(item, claim.qty);

    const run = async (name, action, done) => {
        setBusy(name);
        try {
            await action();
            toast(done);
            onChange();
        } catch (error) {
            toast(errorText(error), "error");
            onChange();
        } finally {
            setBusy("");
        }
    };

    const change = claim.pendingChange;
    const target = change?.suggestedNeedId && needsById[change.suggestedNeedId];

    return (
        <article className="rounded-xl bg-white p-4 ring-1 ring-line">
            <div className="flex items-baseline justify-between gap-3">
                <p className="text-sm font-bold text-muted">{STEP[claim.status]}</p>
                {claim.status === "CLAIMED" && (
                    <p className={`text-sm font-bold tabular-nums ${countdown.left < 5 * 60000 ? "text-madder" : "text-muted"}`}>
                        Held for {countdown.text}
                    </p>
                )}
            </div>

            <h3 className="mt-1 text-lg font-bold">{what}</h3>
            <p className="text-muted">
                {claim.status === "RETURNING" ? (
                    <>Back to <b className="text-ink">{from}</b></>
                ) : (
                    <>From <b className="text-ink">{from}</b> to <b className="text-ink">{to}</b></>
                )}
            </p>

            {claim.status === "CLAIMED" && (
                <div className="mt-4">
                    <p className="mb-1 text-sm text-muted">How many did you actually get?</p>
                    <div className="flex flex-wrap items-center gap-2">
                        <Stepper value={counted} onChange={setCounted} min={1} max={claim.qty} label="Picked up" />
                        <Button
                            tone="warm"
                            busy={busy === "pickup"}
                            onClick={() => run("pickup", () => claimService.pickup(claim.claimId, counted), `Picked up ${itemLabel(item, counted)}`)}
                        >
                            I picked up {counted}
                        </Button>
                        <Button
                            tone="danger"
                            busy={busy === "cancel"}
                            onClick={() => run("cancel", () => claimService.cancel(claim.claimId), "Trip cancelled, the stock is back on the board")}
                        >
                            Cancel trip
                        </Button>
                    </div>
                </div>
            )}

            {claim.status === "PICKED_UP" && change && (
                <div className="mt-4 rounded-lg bg-wool/15 p-4 ring-1 ring-wool">
                    <p className="font-bold">{to} now needs fewer.</p>
                    <p className="mt-1 text-sm">
                        {change.dropHere > 0 ? `Drop ${change.dropHere} there as planned. ` : "They don't need this load any more. "}
                        What should happen to the other {change.surplus}?
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                        {target && (
                            <Button
                                busy={busy === "reroute"}
                                onClick={() =>
                                    run(
                                        "reroute",
                                        () => claimService.resolve(claim.claimId, { choice: "reroute", targetNeedId: target.needId }),
                                        `Rerouted ${change.surplus} to ${placeName(places, target.shelterId)}`,
                                    )
                                }
                            >
                                Take {change.surplus} to {placeName(places, target.shelterId)}
                            </Button>
                        )}
                        <Button
                            tone="quiet"
                            busy={busy === "return"}
                            onClick={() => run("return", () => claimService.resolve(claim.claimId, { choice: "return" }), `${from} knows ${change.surplus} are coming back`)}
                        >
                            Bring {change.surplus} back to {from}
                        </Button>
                    </div>
                </div>
            )}

            {claim.status === "PICKED_UP" && !change && (
                <form
                    className="mt-4 flex flex-wrap items-end gap-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        run("deliver", () => claimService.deliver(claim.claimId, code), `Delivered ${what} to ${to}`);
                    }}
                >
                    <label className="flex flex-col gap-1 text-sm">
                        <span className="text-muted">Code from the shelter</span>
                        <input
                            value={code}
                            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 4))}
                            inputMode="numeric"
                            placeholder="4 digits"
                            className={`${inputClass} w-32 text-center text-lg font-bold tracking-[0.3em]`}
                            aria-label="Handoff code"
                        />
                    </label>
                    <Button tone="warm" type="submit" busy={busy === "deliver"} disabled={code.length !== 4}>
                        Hand over
                    </Button>
                </form>
            )}

            {claim.status === "RETURNING" && <p className="mt-3 text-sm text-muted">{from} will confirm when it's back on their shelf.</p>}
        </article>
    );
}
