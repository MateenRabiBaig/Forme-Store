import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthContext } from "../src/auth/AuthContext.jsx";
import { CartContext } from "../src/data/CartContext.jsx";
import { CatalogueContext } from "../src/data/CatalogueContext.jsx";
import { joinCart } from "../src/lib/cart.js";
import AdminPage from "../src/pages/AdminPage.jsx";
import CartPage from "../src/pages/CartPage.jsx";
import ShopPage from "../src/pages/ShopPage.jsx";
import { SEED_PRODUCTS } from "../../server/src/data/products.js";

vi.mock("../src/lib/api.js", () => ({ placeOrder: vi.fn(), fetchMe: vi.fn() }));
import { placeOrder } from "../src/lib/api.js";

const products = SEED_PRODUCTS;
const bySku = Object.fromEntries(products.map((p) => [p.sku, p]));
const catalogue = { products, bySku, loading: false, error: "" };

function cartValue(lines, overrides = {}) {
  return { cart: joinCart(lines, bySku), qtyOf: (sku) => lines.find((l) => l.sku === sku)?.qty ?? 0,
    change: vi.fn().mockResolvedValue({ ok: true }), remove: vi.fn().mockResolvedValue({ ok: true }), ...overrides };
}
const auth = { user: { email: "a@b.co" }, role: "customer", getToken: async () => "tok" };

function renderWith(ui, { cart, authValue = auth, route = "/" } = {}) {
  return render(
    <AuthContext.Provider value={authValue}>
      <CatalogueContext.Provider value={catalogue}>
        <CartContext.Provider value={cart ?? cartValue([])}>
          <MemoryRouter initialEntries={[route]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <Routes>
              <Route path="/" element={ui} />
              <Route path="/cart" element={ui} />
              <Route path="/orders" element={<p>orders page</p>} />
            </Routes>
          </MemoryRouter>
        </CartContext.Provider>
      </CatalogueContext.Provider>
    </AuthContext.Provider>
  );
}

beforeEach(() => vi.clearAllMocks());

describe("ShopPage", () => {
  it("lists the catalogue and filters by search text, like the assistant will", async () => {
    const user = userEvent.setup();
    renderWith(<ShopPage />);
    expect(screen.getAllByRole("article")).toHaveLength(16);
    await user.type(screen.getByRole("searchbox"), "wireless headphones");
    const names = screen.getAllByRole("article").map((a) => a.getAttribute("aria-label"));
    expect(names).toEqual(expect.arrayContaining(["Wireless Headphones, Over-Ear", "Wireless Earbuds, Compact"]));
    expect(names).not.toContain("Wired Studio Headphones");
  });

  it("filters by category and in-stock, and explains an empty result", async () => {
    const user = userEvent.setup();
    renderWith(<ShopPage />);
    await user.selectOptions(screen.getByLabelText("Category"), "Bags");
    expect(screen.getAllByRole("article")).toHaveLength(3);
    await user.click(screen.getByLabelText(/in stock only/i));
    expect(screen.getAllByRole("article")).toHaveLength(2);
    await user.type(screen.getByRole("searchbox"), "zebra");
    expect(screen.getByText(/nothing matches/i)).toBeInTheDocument();
  });

  it("reports the outcome of adding to the cart", async () => {
    const user = userEvent.setup();
    const change = vi.fn().mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, message: "Only 8 of X available." });
    renderWith(<ShopPage />, { cart: cartValue([], { change }) });
    const card = screen.getByRole("article", { name: "Wired Studio Headphones" });
    await user.click(within(card).getByRole("button", { name: /add to cart/i }));
    expect(change).toHaveBeenCalledWith("AUD-003", 1);
    expect(await screen.findByRole("status")).toHaveTextContent(/added to your cart/i);
    await user.click(within(card).getByRole("button", { name: /add to cart/i }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Only 8 of X available."));
  });

  it("lets admins browse the catalogue without purchase controls", () => {
    renderWith(<ShopPage />, { authValue: { ...auth, role: "admin" } });
    expect(screen.getAllByRole("article")).toHaveLength(16);
    expect(screen.queryByRole("button", { name: /add to cart/i })).not.toBeInTheDocument();
  });
});

describe("CartPage", () => {
  it("shows an empty state", () => {
    renderWith(<CartPage />, { cart: cartValue([]), route: "/cart" });
    expect(screen.getByText(/your cart is empty/i)).toBeInTheDocument();
  });

  it("lists lines with prices and the total", () => {
    renderWith(<CartPage />, { cart: cartValue([{ sku: "AUD-001", qty: 2 }, { sku: "DSK-004", qty: 1 }]), route: "/cart" });
    expect(screen.getByText("Wireless Headphones, Over-Ear")).toBeInTheDocument();
    expect(screen.getByLabelText("Order summary")).toHaveTextContent("₹10,897"); // 2*4999 + 899
    expect(screen.getByRole("button", { name: /place demo order/i })).toBeEnabled();
  });

  it("blocks ordering while any line has a problem", () => {
    renderWith(<CartPage />, { cart: cartValue([{ sku: "BAG-003", qty: 1 }]), route: "/cart" });
    expect(screen.getAllByText("Out of stock").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /place demo order/i })).toBeDisabled();
  });

  it("places the order with the signed-in token and goes to the orders page", async () => {
    placeOrder.mockResolvedValue({ ok: true, data: { orderId: "abc12345xyz", total: 4999 } });
    const user = userEvent.setup();
    renderWith(<CartPage />, { cart: cartValue([{ sku: "AUD-001", qty: 1 }]), route: "/cart" });
    await user.click(screen.getByRole("button", { name: /place demo order/i }));
    await waitFor(() => expect(screen.getByText("orders page")).toBeInTheDocument());
    expect(placeOrder).toHaveBeenCalledWith("tok");
  });

  it("shows the server's reasons when the order is refused and lets the user try again", async () => {
    placeOrder.mockResolvedValue({ ok: false, error: "Wired Studio Headphones: only 1 left. Mouse is out of stock.", problems: ["a", "b"] });
    const user = userEvent.setup();
    renderWith(<CartPage />, { cart: cartValue([{ sku: "AUD-003", qty: 2 }]), route: "/cart" });
    await user.click(screen.getByRole("button", { name: /place demo order/i }));
    expect(await screen.findByText(/only 1 left/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /place demo order/i })).toBeEnabled();
  });

  it("changes and removes lines through the cart actions", async () => {
    const value = cartValue([{ sku: "AUD-001", qty: 2 }]);
    const user = userEvent.setup();
    renderWith(<CartPage />, { cart: value, route: "/cart" });
    await user.click(screen.getByRole("button", { name: "More AUD-001" }));
    await user.click(screen.getByRole("button", { name: "Fewer AUD-001" }));
    await user.click(screen.getByRole("button", { name: /remove/i }));
    expect(value.change.mock.calls).toEqual([["AUD-001", 1], ["AUD-001", -1]]);
    expect(value.remove).toHaveBeenCalledWith("AUD-001");
  });
});

describe("AdminPage", () => {
  it("is closed to customers", () => {
    renderWith(<AdminPage />);
    expect(screen.getByRole("alert")).toHaveTextContent(/admins only/i);
  });
});
