import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AuthContext } from "../src/auth/AuthContext.jsx";
import AuthPage from "../src/pages/AuthPage.jsx";

function setup(overrides = {}) {
  const auth = { signIn: vi.fn().mockResolvedValue(), signUp: vi.fn().mockResolvedValue(), ...overrides };
  render(<AuthContext.Provider value={auth}><AuthPage /></AuthContext.Provider>);
  return { auth, user: userEvent.setup() };
}
const fill = async (user, email, password) => {
  if (email) await user.type(screen.getByLabelText(/^email/i), email);
  if (password) await user.type(screen.getByLabelText(/^password/i), password);
};

describe("AuthPage", () => {
  it("rejects an invalid email without calling Firebase", async () => {
    const { auth, user } = setup();
    await fill(user, "not-an-email", "secret1");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/valid email/i);
    expect(auth.signIn).not.toHaveBeenCalled();
  });

  it("rejects a short password", async () => {
    const { auth, user } = setup();
    await fill(user, "a@b.co", "123");
    await user.click(screen.getAllByRole("button", { name: /sign in/i }).at(-1));
    expect(screen.getByRole("alert")).toHaveTextContent(/at least 6/i);
    expect(auth.signIn).not.toHaveBeenCalled();
  });

  it("signs in with trimmed credentials", async () => {
    const { auth, user } = setup();
    await fill(user, "  a@b.co ", "secret1");
    await user.click(screen.getAllByRole("button", { name: /sign in/i }).at(-1));
    await waitFor(() => expect(auth.signIn).toHaveBeenCalledWith("a@b.co", "secret1"));
  });

  it("shows a friendly message, not a raw code, when Firebase rejects", async () => {
    const { user } = setup({ signIn: vi.fn().mockRejectedValue({ code: "auth/invalid-credential" }) });
    await fill(user, "a@b.co", "secret1");
    await user.click(screen.getAllByRole("button", { name: /sign in/i }).at(-1));
    expect(await screen.findByRole("alert")).toHaveTextContent("Email or password is incorrect.");
    expect(screen.getByRole("alert")).not.toHaveTextContent("auth/");
  });

  it("switches to account creation, which asks for a name and calls signUp", async () => {
    const { auth, user } = setup();
    await user.click(screen.getByRole("tab", { name: /create account/i }));
    expect(screen.getByLabelText(/name/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/name/i), "Asha");
    await fill(user, "a@b.co", "secret1");
    await user.click(screen.getAllByRole("button", { name: /create account/i }).at(-1));
    await waitFor(() => expect(auth.signUp).toHaveBeenCalledWith("Asha", "a@b.co", "secret1"));
  });
});
