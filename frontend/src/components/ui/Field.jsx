export function Field({ label, children }) {
    return (
        <label className="flex flex-col gap-1 text-sm">
            <span className="font-bold text-muted">{label}</span>
            {children}
        </label>
    );
}

export const inputClass = "min-h-11 rounded-lg bg-white px-3 ring-1 ring-line focus:outline-none focus:ring-2 focus:ring-wool";

export function Select({ value, onChange, options, ...props }) {
    return (
        <select value={value} onChange={(e) => onChange(e.target.value)} className={inputClass} {...props}>
            {options.map(([key, text]) => (
                <option key={key} value={key}>
                    {text}
                </option>
            ))}
        </select>
    );
}
