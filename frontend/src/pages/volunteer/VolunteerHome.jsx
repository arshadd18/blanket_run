import { useState } from "react";
import AppShell from "../../components/layout/AppShell.jsx";
import PlacesMap from "../../components/map/PlacesMap.jsx";
import TripCard from "../../components/cards/TripCard.jsx";
import SuggestionRow from "../../components/cards/SuggestionRow.jsx";
import { boardService, claimService } from "../../services/index.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useLive } from "../../hooks/useLive.js";
import { usePlaces, placeName } from "../../hooks/usePlaces.js";
import { useMyLocation } from "../../hooks/useMyLocation.js";
import { itemLabel, errorText } from "../../utils/format.js";
import conf from "../../conf/conf.js";

const ACTIVE = ["CLAIMED", "PICKED_UP", "RETURNING"];
const DONE_TEXT = { DELIVERED: "Delivered", CANCELLED: "Cancelled", EXPIRED: "Hold ran out", RETURNED: "Returned" };

export default function VolunteerHome() {
    const { user } = useAuth();
    const toast = useToast();
    const places = usePlaces();
    const saved = user?.lastLat ? { lat: user.lastLat, lng: user.lastLng } : null;
    const { position, status } = useMyLocation(saved, !conf.useMocks);
    const [selected, setSelected] = useState(0);
    const [claiming, setClaiming] = useState(null);

    // Reload the board when you've moved ~100 m, not on every GPS tick
    const near = position ? { lat: +position.lat.toFixed(3), lng: +position.lng.toFixed(3) } : null;
    const board = useLive(() => boardService.get(position || undefined), { deps: [near?.lat, near?.lng] });
    const claims = useLive(() => claimService.mine());

    const suggestions = board.data?.suggestions || [];
    const bundlesById = Object.fromEntries((board.data?.bundles || []).map((b) => [b.bundleId, b]));
    const needsById = Object.fromEntries((board.data?.needs || []).map((n) => [n.needId, n]));
    const myClaims = claims.data || [];
    const active = myClaims.filter((c) => ACTIVE.includes(c.status));
    const done = myClaims.filter((c) => !ACTIVE.includes(c.status)).slice(0, 5);

    const refreshAll = () => {
        board.reload();
        claims.reload();
    };

    const claim = async (suggestion, qty) => {
        setClaiming(suggestion);
        try {
            await claimService.create({ bundleId: suggestion.bundle.bundleId, needId: suggestion.need.needId, qty });
            toast(`Claimed ${itemLabel(suggestion.need, qty)}. Head to ${placeName(places, suggestion.bundle.providerId)}.`);
        } catch (error) {
            toast(errorText(error), "error");
        } finally {
            setClaiming(null);
            refreshAll();
        }
    };

    const itemFor = (c) => (c.itemType ? c : bundlesById[c.bundleId] || needsById[c.needId] || { itemType: "item", category: "" });

    const pick = suggestions[selected] || suggestions[0];
    const points = [
        ...(position ? [{ id: "me", ...position, kind: "me", label: "You" }] : []),
        ...suggestions.flatMap((s, i) => [
            { id: `b${i}`, lat: s.bundle.lat, lng: s.bundle.lng, kind: "provider", label: placeName(places, s.bundle.providerId), onClick: () => setSelected(i) },
            { id: `n${i}`, lat: s.need.lat, lng: s.need.lng, kind: "shelter", label: placeName(places, s.need.shelterId), onClick: () => setSelected(i) },
        ]),
    ];
    const route = pick && [
        ...(position ? [[position.lat, position.lng]] : []),
        [pick.bundle.lat, pick.bundle.lng],
        [pick.need.lat, pick.need.lng],
    ];

    return (
        <AppShell>
            {active.length > 0 && (
                <section className="mb-8">
                    <h2 className="text-2xl font-bold">Your trips</h2>
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                        {active.map((c) => (
                            <TripCard key={c.claimId} claim={c} item={itemFor(c)} places={places} needsById={needsById} onChange={refreshAll} />
                        ))}
                    </div>
                </section>
            )}

            <section>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="text-2xl font-bold">Pickups near you</h2>
                    <p className="text-sm text-muted">
                        {status === "on" ? "Using your live location" : position ? "Using your last saved location" : "Turn on location to sort by distance"}
                    </p>
                </div>

                <div className="mt-3 grid gap-4 md:grid-cols-[1fr_1.1fr]">
                    <div className="md:sticky md:top-4 md:self-start">
                        <PlacesMap points={points} route={route} className="h-56 md:h-[28rem]" />
                        <p className="mt-2 flex gap-4 text-xs text-muted">
                            <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-wool-dark" />Collection point</span>
                            <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-madder" />Shelter</span>
                            {position && <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-night" />You</span>}
                        </p>
                    </div>

                    <div>
                        {board.loading && <p className="text-muted">Loading the board…</p>}
                        {board.error && <p className="font-bold text-madder">{errorText(board.error)}</p>}
                        {!board.loading && !board.error && suggestions.length === 0 && (
                            <p className="rounded-xl bg-white p-5 text-muted ring-1 ring-line">
                                No pickups right now. Every open need is covered. You'll get a notification when a shelter asks for more.
                            </p>
                        )}
                        {suggestions.length > 0 && (
                            <ul className="divide-y divide-line overflow-hidden rounded-xl bg-white ring-1 ring-line">
                                {suggestions.map((s, i) => (
                                    <SuggestionRow
                                        key={`${s.bundle.bundleId}-${s.need.needId}-${s.maxQty}`}
                                        suggestion={s}
                                        places={places}
                                        selected={s === pick}
                                        onSelect={() => setSelected(i)}
                                        onClaim={claim}
                                        busy={claiming === s}
                                    />
                                ))}
                            </ul>
                        )}
                    </div>
                </div>
            </section>

            {done.length > 0 && (
                <section className="mt-10">
                    <h2 className="text-lg font-bold">Earlier trips</h2>
                    <ul className="mt-2 divide-y divide-line text-sm">
                        {done.map((c) => (
                            <li key={c.claimId} className="flex justify-between gap-3 py-2">
                                <span>
                                    {c.qty} to {placeName(places, c.shelterId)}
                                </span>
                                <span className="text-muted">{DONE_TEXT[c.status]}</span>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </AppShell>
    );
}