import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthContext } from "../src/auth/AuthContext.jsx";
import ChatPanel, { toolLabel } from "../src/components/ChatPanel.jsx";
import { cancelAction, confirmAction, loadChat, resetChat, sendChat } from "../src/lib/chatApi.js";

vi.mock("../src/lib/chatApi.js", () => ({ loadChat: vi.fn(), sendChat: vi.fn(), confirmAction: vi.fn(), cancelAction: vi.fn(), resetChat: vi.fn() }));

const auth = (role = "customer") => ({ user: { email: "a@b.co" }, role, getToken: async () => "tok" });
function show(role) {
  return render(<AuthContext.Provider value={auth(role)}><ChatPanel open onClose={() => {}} /></AuthContext.Provider>);
}
beforeEach(() => { vi.resetAllMocks(); loadChat.mockResolvedValue({ ok: true, data: { messages: [], pending: null } }); });

describe("ChatPanel", () => {
  it("shows role-appropriate suggestions and fills the box when one is clicked", async () => {
    const user = userEvent.setup();
    show("admin");
    await user.click(await screen.findByRole("button", { name: /low on stock/i }));
    expect(screen.getByLabelText(/message to the assistant/i)).toHaveValue("Which products are low on stock?");
  });

  it("sends a message and shows the reply with what the assistant did", async () => {
    sendChat.mockResolvedValue({ ok: true, data: { reply: "Added 1 to your cart.", trace: [{ tool: "add_to_cart", ok: true, summary: "x" }], pending: null } });
    const user = userEvent.setup();
    show("customer");
    await user.type(screen.getByLabelText(/message to the assistant/i), "add earbuds{Enter}");
    expect(await screen.findByText("Added 1 to your cart.")).toBeInTheDocument();
    expect(screen.getByText("add earbuds")).toBeInTheDocument();
    expect(screen.getByLabelText(/what the assistant did/i)).toHaveTextContent("Add to cart");
    expect(sendChat).toHaveBeenCalledWith("tok", "add earbuds");
  });

  it("shows a pending action and only the Confirm button performs it", async () => {
    sendChat.mockResolvedValue({ ok: true, data: { reply: "Please confirm.", trace: [], pending: { id: "p1", kind: "remove_product", summary: "Remove Canvas Tote (BAG-003)" } } });
    confirmAction.mockResolvedValue({ ok: true, data: { reply: "Removed Canvas Tote.", ok: true, pending: null } });
    const user = userEvent.setup();
    show("admin");
    await user.type(screen.getByLabelText(/message to the assistant/i), "remove the tote{Enter}");
    expect(await screen.findByText("Remove Canvas Tote (BAG-003)")).toBeInTheDocument();
    expect(confirmAction).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    expect(confirmAction).toHaveBeenCalledWith("tok", "p1");
    expect(await screen.findByText("Removed Canvas Tote.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument();
  });

  it("Cancel discards the action without confirming", async () => {
    loadChat.mockResolvedValue({ ok: true, data: { messages: [{ role: "assistant", text: "Please confirm." }], pending: { id: "p2", kind: "checkout", summary: "Place order" } } });
    cancelAction.mockResolvedValue({ ok: true, data: { reply: "Cancelled. Nothing was changed.", ok: true, pending: null } });
    const user = userEvent.setup();
    show("customer");
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(cancelAction).toHaveBeenCalledWith("tok", "p2");
    expect(confirmAction).not.toHaveBeenCalled();
    expect(await screen.findByText(/nothing was changed/i)).toBeInTheDocument();
  });

  it("shows server errors, keeps the typed text for a retry and re-enables the form", async () => {
    sendChat.mockResolvedValue({ ok: false, error: "The AI service is busy right now. Please try again in a minute.", status: 503 });
    const user = userEvent.setup();
    show("customer");
    const box = screen.getByLabelText(/message to the assistant/i);
    await user.type(box, "hello{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent(/busy right now/i);
    await waitFor(() => expect(box).toHaveValue("hello"));
    expect(box).toBeEnabled();
  });

  it("restores the conversation the server remembers, and New chat clears it", async () => {
    loadChat.mockResolvedValue({ ok: true, data: { messages: [{ role: "user", text: "hi" }, { role: "assistant", text: "Hello!" }], pending: null } });
    resetChat.mockResolvedValue({ ok: true, data: { ok: true } });
    const user = userEvent.setup();
    show("customer");
    expect(await screen.findByText("Hello!")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /new chat/i }));
    await waitFor(() => expect(screen.queryByText("Hello!")).not.toBeInTheDocument());
  });

  it("does not send blank messages and labels unknown tools by name", async () => {
    show("customer");
    await waitFor(() => expect(loadChat).toHaveBeenCalled());
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    expect(toolLabel("something_new")).toBe("something_new");
  });
});
