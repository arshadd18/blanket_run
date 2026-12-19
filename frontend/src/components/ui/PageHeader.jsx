export default function PageHeader({ eyebrow, title, description, action }) {
    return (
        <div className="mb-6 flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
                {eyebrow && <p className="text-xs font-bold uppercase tracking-[.16em] text-wool-dark">{eyebrow}</p>}
                <h1 className="mt-1 font-display text-3xl font-extrabold leading-tight text-night sm:text-4xl">{title}</h1>
                {description && <p className="mt-2 leading-relaxed text-muted">{description}</p>}
            </div>
            {action && <div className="shrink-0">{action}</div>}
        </div>
    );
}
