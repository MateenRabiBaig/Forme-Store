import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ProductForm from "../src/components/ProductForm.jsx";

const fill = async (user, values) => {
  for (const [label, value] of Object.entries(values)) {
    const field = screen.getByLabelText(label);
    await user.clear(field);
    if (value) await user.type(field, value);
  }
};

describe("ProductForm", () => {
  it("shows every problem and does not save invalid data", async () => {
    const onSave = vi.fn();
    const user = userEvent.setup();
    render(<ProductForm existingSkus={[]} onSave={onSave} onCancel={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: /add product/i }));
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(/sku/i);
    expect(alert).toHaveTextContent(/price/i);
    expect(alert).toHaveTextContent(/stock/i);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("saves a cleaned product: code upper-cased, numbers parsed, tags split", async () => {
    const onSave = vi.fn().mockResolvedValue();
    const user = userEvent.setup();
    render(<ProductForm existingSkus={[]} onSave={onSave} onCancel={vi.fn()} />);
    await fill(user, { Code: "aud-010", Name: "  Test   Speaker ", "Price (₹)": "1999", Stock: "7", "Tags (comma separated)": "Wireless, BT ,," });
    await user.click(screen.getByRole("button", { name: /add product/i }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0]).toEqual({
      sku: "AUD-010", name: "Test Speaker", description: "", category: "Audio", price: 1999, stock: 7, tags: ["wireless", "bt"],
    });
  });

  it("rejects decimals and negative numbers", async () => {
    const onSave = vi.fn();
    const user = userEvent.setup();
    render(<ProductForm existingSkus={[]} onSave={onSave} onCancel={vi.fn()} />);
    await fill(user, { Code: "AUD-011", Name: "Thing", "Price (₹)": "99.5", Stock: "-1" });
    await user.click(screen.getByRole("button", { name: /add product/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/price/i);
    expect(screen.getByRole("alert")).toHaveTextContent(/stock/i);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("refuses a code that already exists", async () => {
    const onSave = vi.fn();
    const user = userEvent.setup();
    render(<ProductForm existingSkus={["AUD-001"]} onSave={onSave} onCancel={vi.fn()} />);
    await fill(user, { Code: "aud-001", Name: "Dup", "Price (₹)": "10", Stock: "1" });
    await user.click(screen.getByRole("button", { name: /add product/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/already exists/i);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("locks the code when editing and prefills the rest", () => {
    const initial = { sku: "AUD-001", name: "Phones", category: "Audio", price: 100, stock: 5, description: "d", tags: ["a", "b"] };
    render(<ProductForm initial={initial} onSave={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByLabelText("Code")).toBeDisabled();
    expect(screen.getByLabelText("Code")).toHaveValue("AUD-001");
    expect(screen.getByLabelText("Tags (comma separated)")).toHaveValue("a, b");
    expect(screen.getByRole("button", { name: /save changes/i })).toBeInTheDocument();
  });

  it("shows a friendly message when saving fails", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockRejectedValue({ code: "permission-denied" });
    render(<ProductForm existingSkus={[]} onSave={onSave} onCancel={vi.fn()} />);
    await fill(user, { Code: "AUD-012", Name: "Thing", "Price (₹)": "10", Stock: "1" });
    await user.click(screen.getByRole("button", { name: /add product/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/permission denied/i);
  });
});
