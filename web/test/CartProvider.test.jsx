import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { AuthContext } from "../src/auth/AuthContext.jsx";
import Header from "../src/components/Header.jsx";
import { CartProvider, useCart } from "../src/data/CartContext.jsx";
import { CatalogueContext } from "../src/data/CatalogueContext.jsx";
import { fetchCart, updateCartLine } from "../src/lib/api.js";

vi.mock("../src/firebase.js", () => ({ getFirebase: () => ({ db: {} }) }));
vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  onSnapshot: (_ref, _options, _onNext, onError) => {
    onError({ code: "permission-denied" });
    return () => {};
  },
}));
vi.mock("../src/lib/api.js", () => ({ fetchCart: vi.fn(), updateCartLine: vi.fn() }));

function AddItem() {
  const { change } = useCart();
  return <button onClick={() => change("AUD-001", 1)}>Add item</button>;
}

it("loads and updates the header count even when the Firestore listener is denied", async () => {
  fetchCart.mockResolvedValue([{ sku: "AUD-001", qty: 2 }]);
  updateCartLine.mockResolvedValue({ sku: "AUD-001", qty: 3 });
  const auth = { role: "customer", user: { uid: "customer", email: "a@b.co" }, getToken: async () => "customer-token" };
  render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthContext.Provider value={auth}>
        <CatalogueContext.Provider value={{ bySku: {} }}>
          <CartProvider>
            <Header />
            <AddItem />
          </CartProvider>
        </CatalogueContext.Provider>
      </AuthContext.Provider>
    </MemoryRouter>
  );
  const nav = within(screen.getByRole("navigation"));
  expect(await nav.findByRole("link", { name: "Cart 2" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Add item" }));
  expect(await nav.findByRole("link", { name: "Cart 3" })).toBeInTheDocument();
  expect(updateCartLine).toHaveBeenCalledWith("customer-token", "AUD-001", 1);
});
