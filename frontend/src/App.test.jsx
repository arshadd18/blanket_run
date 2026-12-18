// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "./App.jsx";
import { meService } from "./services/index.js";
import api from "./services/api.js";
import { resetPassword, confirmResetPassword } from "aws-amplify/auth";

vi.mock("./conf/conf.js", () => ({ default: { userPoolId: "test", demoMode: true } }));
vi.mock("aws-amplify/auth", () => ({
    signOut: vi.fn(async () => {}), resetPassword: vi.fn(), confirmResetPassword: vi.fn(),
    fetchAuthSession: vi.fn(async () => ({})),
}));
vi.mock("./pages/volunteer/VolunteerHome.jsx", () => ({ default: () => <p>Volunteer dashboard</p> }));
vi.mock("./pages/provider/ProviderHome.jsx", () => ({ default: () => <p>Provider dashboard</p> }));
vi.mock("./pages/shelter/ShelterHome.jsx", () => ({ default: () => <p>Shelter dashboard</p> }));
vi.mock("./components/map/PlacesMap.jsx", () => ({ default: ({ onPick }) =>
    <button type="button" onClick={() => onPick(12, 77)}>Choose entrance</button> }));

function open(path) {
    history.replaceState(null, "", path);
    render(<App />);
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it.each(["/volunteer", "/shelter", "/provider", "/race", "/location"])("sends guests from %s to login", async path => {
    open(path);
    await screen.findByText("Forgot password?");
    expect(location.pathname).toBe("/login");
});

it.each([["volunteer", "/login"], ["shelter", "/provider"], ["provider", "/volunteer"]])(
    "keeps %s on their own dashboard and clears a rejected session", async (role, path) => {
        vi.spyOn(meService, "get").mockResolvedValue({ role, lat: 0, lng: 0 });
        open(path);
        await screen.findByText(new RegExp(role + " dashboard", "i"));
        expect(location.pathname).toBe("/" + role);
        await api.get("/me").catch(() => {});
        await screen.findByText("Forgot password?");
        expect(location.pathname).toBe("/login");
    });

it.each(["provider", "shelter"])("requires a valid pin before opening the %s dashboard", async role => {
    const user = { role, userId: role };
    vi.spyOn(meService, "get").mockResolvedValue(user);
    const save = vi.spyOn(meService, "update").mockImplementation(async point => ({ ...user, ...point }));
    open("/" + role);
    const button = await screen.findByText("Save location");
    expect(button.disabled).toBe(true);
    fireEvent.click(screen.getByText("Choose entrance"));
    fireEvent.change(screen.getByLabelText("Latitude"), { target: { value: "91" } });
    expect(button.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Latitude"), { target: { value: "0" } });
    fireEvent.click(button);
    await screen.findByText(new RegExp(role + " dashboard", "i"));
    expect(save).toHaveBeenCalledWith({ lat: 0, lng: 77 });
});

it("requests a reset code and returns to sign in after confirmation", async () => {
    open("/login");
    fireEvent.click(await screen.findByText("Forgot password?"));
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "test@example.org" } });
    fireEvent.click(screen.getByText("Email reset code"));
    await screen.findByLabelText("New password");
    expect(resetPassword).toHaveBeenCalledWith({ username: "test@example.org" });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "example123" } });
    fireEvent.change(screen.getByLabelText("Code we emailed to test@example.org"), { target: { value: "123456" } });
    fireEvent.click(screen.getByText("Reset password"));
    await waitFor(() => expect(confirmResetPassword).toHaveBeenCalledOnce());
    await screen.findByText("Forgot password?");
});
