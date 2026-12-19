import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { signIn, signUp, confirmSignUp, resendSignUpCode, resetPassword, confirmResetPassword, signOut } from "aws-amplify/auth";
import { useAuth } from "../../context/AuthContext.jsx";
import { isDevAuth } from "../../auth/session.js";
import Button from "../../components/ui/Button.jsx";
import { Field, Select, inputClass } from "../../components/ui/Field.jsx";

// Same users as backend/scripts/seed.js and src/mocks/data.js
const DEMO_USERS = [
    { id: "vol_1:volunteer", name: "Arjun Rao", role: "Volunteer", note: "Sees pickups near him and claims them" },
    { id: "vol_2:volunteer", name: "Riya Sen", role: "Volunteer", note: "Use a second tab to race Arjun for the same bundle" },
    { id: "shel_1:shelter", name: "Hope Night Shelter", role: "Shelter", note: "Posts what it needs, gives the handoff code" },
    { id: "shel_2:shelter", name: "St. Mary's Shelter", role: "Shelter", note: "A second shelter for reroutes" },
    { id: "prov_1:provider", name: "Napier Town Collection Point", role: "Collection point", note: "Adds donated stock" },
];

const ROLE_OPTIONS = [
    ["volunteer", "Volunteer: I can drive or carry"],
    ["shelter", "Shelter: we need blankets and jackets"],
    ["provider", "Collection point: we hold donations"],
];

function DemoPicker() {
    const { loginAs } = useAuth();

    return (
        <>
            <p className="mt-2 text-muted">Development mode. Pick who you are; open another tab to be someone else at the same time.</p>
            <ul className="mt-6 divide-y divide-line overflow-hidden rounded-xl bg-white ring-1 ring-line">
                {DEMO_USERS.map((u) => (
                    <li key={u.id}>
                        <button onClick={() => loginAs(u.id)} className="flex w-full items-center gap-4 px-4 py-4 text-left hover:bg-frost">
                            <span className="flex-1">
                                <span className="block font-bold">{u.name}</span>
                                <span className="block text-sm text-muted">{u.note}</span>
                            </span>
                            <span className="rounded bg-frost px-2 py-1 text-xs font-bold text-muted">{u.role}</span>
                        </button>
                    </li>
                ))}
            </ul>
        </>
    );
}

// Remembers a sign-up waiting for its email code, so a reload goes back to the code screen
const PENDING_KEY = "br-pending-signup";
const getPending = () => sessionStorage.getItem(PENDING_KEY) || "";
const setPending = (email) => (email ? sessionStorage.setItem(PENDING_KEY, email) : sessionStorage.removeItem(PENDING_KEY));

const COGNITO_TEXT = {
    CodeMismatchException: "That code is wrong. Check the latest email and try again.",
    ExpiredCodeException: "That code has expired. Press \"Send a new code\".",
    LimitExceededException: "Too many tries. Wait a few minutes, then try again.",
    TooManyFailedAttemptsException: "Too many tries. Wait a few minutes, then try again.",
    NotAuthorizedException: "Wrong email or password.",
    UserNotFoundException: "No account with that email. Create one below.",
    InvalidPasswordException: "Password needs at least 8 characters with upper and lower case letters and a number.",
};
const cognitoError = (err) => COGNITO_TEXT[err?.name] || err?.message || "Something went wrong. Try again.";

function CognitoForm() {
    const { refresh } = useAuth();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const pending = getPending();
    const [mode, setMode] = useState(pending ? "confirm" : pathname === "/register" ? "signUp" : "signIn");
    const [form, setForm] = useState({ name: "", email: pending, password: "", role: "volunteer", code: "" });
    const [error, setError] = useState("");
    const [note, setNote] = useState(pending ? `Finish signing up: enter the code we emailed to ${pending}.` : "");
    const [busy, setBusy] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const set = (key) => (e) => setForm({ ...form, [key]: e.target ? e.target.value : e });

    const switchMode = (next, message = "") => {
        setError("");
        setNote(message);
        setForm((current) => ({ ...current, password: next === "confirm" ? current.password : "", code: "" }));
        setMode(next);
        if (next === "signUp") navigate("/register", { replace: true });
        if (next === "signIn") navigate("/login", { replace: true });
    };

    // Unconfirmed account: send a fresh code and show the code screen
    const startConfirm = async (email, message) => {
        await resendSignUpCode({ username: email });
        setPending(email);
        switchMode("confirm", message);
    };

    const signInNow = async () => {
        const { nextStep } = await signIn({ username: form.email, password: form.password });
        if (nextStep?.signInStep === "CONFIRM_SIGN_UP") {
            await startConfirm(form.email, `Your email isn't confirmed yet. We sent a new code to ${form.email}.`);
            return;
        }
        setPending("");
        if (!(await refresh())) {
            await signOut();
            switchMode("signIn");
            setError("Could not load your account. Please try again.");
        }
    };

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
            if (mode === "reset") {
                await resetPassword({ username: form.email });
                switchMode("newPassword", `We emailed a code to ${form.email}.`);
            } else if (mode === "newPassword") {
                await confirmResetPassword({ username: form.email, confirmationCode: form.code, newPassword: form.password });
                switchMode("signIn", "Password changed. Sign in with the new one.");
            } else if (mode === "signUp") {
                try {
                    await signUp({
                        username: form.email,
                        password: form.password,
                        options: { userAttributes: { email: form.email, name: form.name, "custom:role": form.role } },
                    });
                    setPending(form.email);
                    switchMode("confirm", `We emailed a code to ${form.email}.`);
                } catch (err) {
                    if (err.name !== "UsernameExistsException") throw err;
                    // Same email again: either a sign-up that never got its code, or a finished account
                    try {
                        await startConfirm(form.email, `You started signing up with ${form.email} before. We sent a new code.`);
                    } catch {
                        switchMode("signIn", "This email already has an account. Sign in instead.");
                    }
                }
            } else if (mode === "confirm") {
                await confirmSignUp({ username: form.email, confirmationCode: form.code.trim() });
                setPending("");
                if (form.password) await signInNow();
                else switchMode("signIn", "Email confirmed. Sign in to continue.");
            } else {
                await signInNow();
            }
        } catch (err) {
            if (err.name === "UserNotConfirmedException") {
                await startConfirm(form.email, `Your email isn't confirmed yet. We sent a new code to ${form.email}.`).catch(() => {});
            } else {
                setError(cognitoError(err));
                if (mode === "confirm") setForm((current) => ({ ...current, code: "" }));
            }
        } finally {
            setBusy(false);
        }
    };

    const resend = async () => {
        setBusy(true);
        setError("");
        try {
            await resendSignUpCode({ username: form.email });
            setNote(`New code sent to ${form.email}. Only the newest code works.`);
        } catch (err) {
            setError(cognitoError(err));
        } finally {
            setBusy(false);
        }
    };

    const differentEmail = () => {
        setPending("");
        setForm((current) => ({ ...current, email: "", password: "", code: "" }));
        switchMode("signUp");
    };

    const submitText = { signUp: "Create account", confirm: "Confirm email", signIn: "Sign in", reset: "Email reset code", newPassword: "Reset password" }[mode];

    return (
        <form onSubmit={submit} className="mt-6 flex flex-col gap-4 rounded-xl bg-white p-5 ring-1 ring-line">
            {note && <p className="text-sm text-muted">{note}</p>}
            {mode === "signUp" && (
                <>
                    <Field label="Your name, or your shelter's">
                        <input className={inputClass} value={form.name} onChange={set("name")} required />
                    </Field>
                    <Field label="I am joining as">
                        <Select value={form.role} onChange={set("role")} options={ROLE_OPTIONS} />
                    </Field>
                </>
            )}
            {mode !== "confirm" && (
                <Field label="Email">
                    <input type="email" readOnly={mode === "newPassword"} className={inputClass} value={form.email} onChange={set("email")} autoComplete="email" required />
                </Field>
            )}
            {mode !== "confirm" && mode !== "reset" && (
                <Field label={mode === "newPassword" ? "New password" : "Password"}>
                    <span className="relative block">
                        <input
                            type={showPassword ? "text" : "password"}
                            className={`${inputClass} w-full pr-20`}
                            value={form.password}
                            onChange={set("password")}
                            autoComplete={mode === "signIn" ? "current-password" : "new-password"}
                            minLength={8}
                            required
                        />
                        <button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute inset-y-0 right-3 text-sm font-bold text-night underline" aria-label={showPassword ? "Hide password" : "Show password"}>
                            {showPassword ? "Hide" : "Show"}
                        </button>
                    </span>
                </Field>
            )}
            {(mode === "confirm" || mode === "newPassword") && (
                <Field label={`Code we emailed to ${form.email}`}>
                    <input className={inputClass} value={form.code} onChange={set("code")} inputMode="numeric" autoComplete="one-time-code" required />
                </Field>
            )}
            {error && <p role="alert" className="text-sm font-bold text-madder">{error}</p>}
            <Button type="submit" busy={busy}>
                {submitText}
            </Button>
            {mode === "confirm" && (
                <div className="flex flex-wrap justify-between gap-2 text-sm font-bold text-night">
                    <button type="button" disabled={busy} onClick={resend} className="underline">
                        Send a new code
                    </button>
                    <button type="button" disabled={busy} onClick={differentEmail} className="underline">
                        Use a different email
                    </button>
                </div>
            )}
            {mode === "signIn" && <button type="button" disabled={busy} onClick={() => switchMode("reset")}>Forgot password?</button>}
            {mode !== "confirm" && (
                <button type="button" disabled={busy} onClick={() => switchMode(mode === "signIn" ? "signUp" : "signIn")} className="text-sm font-bold text-night underline">
                    {mode === "signIn" ? "New here? Create an account" : "Have an account? Sign in"}
                </button>
            )}
        </form>
    );
}

export default function Login() {
    return (
        <div className="grid min-h-dvh bg-frost lg:grid-cols-[1.05fr_.95fr]">
            <aside className="relative flex min-h-[30vh] flex-col justify-between overflow-hidden bg-night px-6 py-7 text-white sm:px-10 lg:min-h-dvh lg:px-14 lg:py-12">
                <Link to="/" className="relative z-10 flex items-center gap-3 font-display text-xl font-extrabold"><span className="grid h-10 w-10 place-items-center rounded-xl bg-wool text-night">BR</span>Blanket Run</Link>
                <div className="relative z-10 my-10 max-w-xl lg:my-0">
                    <p className="text-sm font-bold uppercase tracking-[.18em] text-wool">Warmth moves when we do</p>
                    <h1 className="mt-4 font-display text-4xl font-extrabold leading-tight sm:text-5xl">A little help can make tonight warmer.</h1>
                    <p className="mt-4 max-w-lg leading-relaxed text-white/70">Connect donated blankets and jackets with nearby shelters through local collection points and volunteers.</p>
                    <div className="mt-7 hidden h-2 max-w-sm overflow-hidden rounded-full sm:flex" aria-hidden="true"><span className="flex-[5] bg-wool" /><span className="flex-1 bg-madder" /><span className="flex-[2] bg-sky" /><span className="flex-1 bg-madder" /><span className="flex-[5] bg-wool" /></div>
                </div>
                <p className="relative z-10 hidden text-sm text-white/50 lg:block">Neighbors helping neighbors stay warm.</p>
                <div className="absolute -bottom-28 -right-24 h-80 w-80 rounded-full border-[40px] border-white/5" aria-hidden="true" />
            </aside>
            <main className="flex items-center justify-center px-4 py-10 sm:px-8 lg:px-12">
                <div className="w-full max-w-md">
                    <Link to="/" className="text-sm font-bold text-muted hover:text-night">← Back to home</Link>
                    <section className="mt-5 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line sm:p-8">
                        <p className="text-sm font-bold uppercase tracking-[.14em] text-wool-dark">Your community account</p>
                        <h2 className="mt-2 font-display text-3xl font-extrabold text-night">Welcome</h2>
                        <p className="mt-2 text-sm text-muted">Sign in or create an account to take part in a local handoff.</p>
                        {isDevAuth() ? <DemoPicker /> : <CognitoForm />}
                    </section>
                </div>
            </main>
        </div>
    );
}
