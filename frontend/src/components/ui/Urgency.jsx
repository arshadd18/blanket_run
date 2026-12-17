const STYLE = {
    URGENT: "bg-madder text-white",
    HIGH: "bg-wool text-night",
    LOW: "bg-frost text-muted ring-1 ring-line",
};
const TEXT = { URGENT: "Urgent", HIGH: "High", LOW: "Low" };

export default function Urgency({ level }) {
    return <span className={`rounded px-2 py-0.5 text-xs font-bold ${STYLE[level]}`}>{TEXT[level] || level}</span>;
}
