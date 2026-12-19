import AppShell from "../../components/layout/AppShell.jsx";
import ItemForm from "../../components/cards/ItemForm.jsx";
import BundleCard from "../../components/cards/BundleCard.jsx";
import { bundleService, boardService } from "../../services/index.js";
import { useLive } from "../../hooks/useLive.js";
import { usePlaces } from "../../hooks/usePlaces.js";
import { useToast } from "../../context/ToastContext.jsx";
import { itemLabel, errorText } from "../../utils/format.js";
import PageHeader from "../../components/ui/PageHeader.jsx";
import { Link } from "react-router-dom";

// Proves the hard part: every bundle's buckets still add up after all the races and changes
function StockCheck() {
    const { data } = useLive(() => boardService.integrity(), { pollMs: 15000 });
    if (!data) return null;
    const ok = data.ok && !(data.mismatches?.length);

    return (
        <p className={`mt-6 rounded-lg px-4 py-3 text-sm ${ok ? "bg-moss/10 text-moss" : "bg-madder/10 text-madder"}`}>
            {data.totals && <span className="mb-2 block font-bold">{data.totals.delivered} items delivered · {data.totals.inTransit} in transit · {data.totals.available} available</span>}
            <b>{ok ? "Stock check passed." : "Stock check found a problem."}</b>{" "}
            {ok
                ? `Across ${data.bundles} bundles, every item is counted exactly once: on the shelf, claimed, on the road, delivered or written off.`
                : `${data.broken?.length || 0} bundles don't add up. Tell the team.`}
        </p>
    );
}

export default function ProviderHome() {
    const toast = useToast();
    const places = usePlaces();
    const bundles = useLive(() => bundleService.mine());
    const list = bundles.data || [];

    const add = async (body) => {
        try {
            await bundleService.create(body);
            toast(`Added ${itemLabel(body, body.qty)}. Volunteers near you are being told.`);
            bundles.reload();
            return true;
        } catch (error) {
            toast(errorText(error), "error");
            return false;
        }
    };

    return (
        <AppShell>
            <PageHeader eyebrow="Collection point" title="Your donation stock" description="Log blankets and jackets as they arrive, then track what has been claimed, picked up, or delivered." action={<Link to="/location" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-white px-4 text-sm font-bold text-night ring-1 ring-line hover:bg-frost">Edit location</Link>} />
            <div className="grid gap-8 md:grid-cols-[1fr_20rem]">
                <section className="order-2 md:order-1">
                    <h2 className="font-display text-xl font-bold text-night">Stock on your shelf</h2>
                    <div className="mt-4 space-y-3">
                        {bundles.loading && <p className="text-muted">Loading…</p>}
                        {bundles.error && <p role="alert" className="text-madder">{errorText(bundles.error)} <button className="underline" onClick={bundles.reload}>Retry</button></p>}
                        {!bundles.loading && !bundles.error && list.length === 0 && (
                            <p className="rounded-xl bg-white p-5 text-muted ring-1 ring-line">No donations logged yet. Add what came in today.</p>
                        )}
                        {list.map((b) => (
                            <BundleCard key={b.bundleId} bundle={b} places={places} onChange={bundles.reload} />
                        ))}
                    </div>
                    <StockCheck />
                </section>

                <section className="order-1 md:order-2">
                    <h2 className="font-display text-xl font-bold text-night">Add a donation</h2>
                    <p className="mt-1 text-sm leading-relaxed text-muted">Record what is ready for pickup. Volunteers nearby will see new stock.</p>
                    <div className="mt-4">
                        <ItemForm submitText="Add to stock" onSubmit={add} />
                    </div>
                </section>
            </div>
        </AppShell>
    );
}
