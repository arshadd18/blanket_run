import { useState } from "react";
import Button from "../ui/Button.jsx";
import Stepper from "../ui/Stepper.jsx";
import { Field, Select } from "../ui/Field.jsx";

const ITEMS = [
    ["blanket", "Blankets"],
    ["jacket", "Jackets"],
];
const CATEGORIES = [
    ["adult", "Adult"],
    ["kids", "Kids"],
];
const URGENCIES = [
    ["URGENT", "Urgent: tonight"],
    ["HIGH", "High: next day or two"],
    ["LOW", "Low: this week"],
];

// Shared by "Post a need" (withUrgency) and "Add stock"
export default function ItemForm({ withUrgency = false, submitText, onSubmit }) {
    const [form, setForm] = useState({ itemType: "blanket", category: "adult", qty: 10, urgency: "HIGH" });
    const [busy, setBusy] = useState(false);
    const set = (key) => (value) => setForm({ ...form, [key]: value });

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        const { urgency, ...rest } = form;
        const ok = await onSubmit(withUrgency ? form : rest);
        setBusy(false);
        if (ok) setForm({ ...form, qty: 10 });
    };

    return (
        <form onSubmit={submit} className="grid gap-4 rounded-xl bg-white p-4 ring-1 ring-line sm:grid-cols-2">
            <Field label="Item">
                <Select value={form.itemType} onChange={set("itemType")} options={ITEMS} />
            </Field>
            <Field label="Size">
                <Select value={form.category} onChange={set("category")} options={CATEGORIES} />
            </Field>
            <Field label="How many">
                <Stepper value={form.qty} onChange={set("qty")} min={1} max={10000} label="How many" />
            </Field>
            {withUrgency && (
                <Field label="How soon">
                    <Select value={form.urgency} onChange={set("urgency")} options={URGENCIES} />
                </Field>
            )}
            <Button type="submit" tone="warm" busy={busy} className="sm:col-span-2">
                {submitText}
            </Button>
        </form>
    );
}
