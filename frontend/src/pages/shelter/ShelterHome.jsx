import AppShell from "../../components/layout/AppShell.jsx";
import ItemForm from "../../components/cards/ItemForm.jsx";
import NeedCard from "../../components/cards/NeedCard.jsx";
import { needService } from "../../services/index.js";
import { useLive } from "../../hooks/useLive.js";
import { usePlaces } from "../../hooks/usePlaces.js";
import { useToast } from "../../context/ToastContext.jsx";
import { itemLabel, errorText } from "../../utils/format.js";
import PageHeader from "../../components/ui/PageHeader.jsx";

export default function ShelterHome() {
    const toast = useToast();
    const places = usePlaces();
    const needs = useLive(() => needService.mine());

    const list = needs.data || [];
    const open = list.filter((n) => n.status === "OPEN" || n.status === "COVERED");
    const closed = list.filter((n) => n.status === "FULFILLED" || n.status === "CANCELLED").slice(0, 6);

    const post = async (body) => {
        try {
            await needService.create(body);
            toast(`Asked for ${itemLabel(body, body.qty)}. Nearby volunteers are being told.`);
            needs.reload();
            return true;
        } catch (error) {
            toast(errorText(error), "error");
            return false;
        }
    };

    return (
        <AppShell>
            <PageHeader eyebrow="Shelter" title="Your requests" description="Post what your community needs. Nearby volunteers can claim a pickup, and you can follow each handoff here." />
            <div className="grid gap-8 md:grid-cols-[1fr_20rem]">
                <section className="order-2 md:order-1">
                    <h2 className="font-display text-xl font-bold text-night">Open requests</h2>
                    <p className="mt-1 text-sm text-muted">Read the handoff code to the volunteer when they arrive. That's how the delivery gets counted.</p>
                    <div className="mt-4 space-y-3">
                        {needs.loading && <p className="text-muted">Loading…</p>}
                        {needs.error && <p role="alert" className="text-madder">{errorText(needs.error)} <button className="underline" onClick={needs.reload}>Retry</button></p>}
                        {!needs.loading && !needs.error && open.length === 0 && (
                            <p className="rounded-xl bg-white p-5 text-muted ring-1 ring-line">Nothing open. Post what you need and volunteers nearby will see it.</p>
                        )}
                        {open.map((n) => (
                            <NeedCard key={n.needId} need={n} places={places} onChange={needs.reload} />
                        ))}
                    </div>

                    {closed.length > 0 && (
                        <>
                            <h3 className="mt-8 text-lg font-bold">Done</h3>
                            <div className="mt-3 space-y-3">
                                {closed.map((n) => (
                                    <NeedCard key={n.needId} need={n} places={places} onChange={needs.reload} />
                                ))}
                            </div>
                        </>
                    )}
                </section>

                <section className="order-1 md:order-2">
                    <h2 className="font-display text-xl font-bold text-night">Post a request</h2>
                    <p className="mt-1 text-sm leading-relaxed text-muted">Set the quantity and urgency. Your handoff code appears on each request.</p>
                    <div className="mt-4">
                        <ItemForm withUrgency submitText="Post need" onSubmit={post} />
                    </div>
                </section>
            </div>
        </AppShell>
    );
}
