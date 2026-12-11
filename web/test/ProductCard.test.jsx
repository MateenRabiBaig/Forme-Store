import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ProductCard from "../src/components/ProductCard.jsx";

const product = { sku: "AUD-001", name: "Wireless Headphones", category: "Audio", price: 4999, stock: 14, description: "Nice." };

describe("ProductCard", () => {
  it("displays the configured image and keeps the product usable if the image fails", () => {
    const image = "https://images.example.com/headphones.jpg";
    render(<ProductCard product={{ ...product, image }} inCart={0} onAdd={vi.fn()} />);
    const photo = screen.getByRole("img", { name: product.name });
    expect(photo).toHaveAttribute("src", image);
    fireEvent.error(photo);
    expect(photo).toHaveAttribute("hidden");
    expect(screen.getByRole("button", { name: "Add to cart" })).toBeEnabled();
  });
  it("shows name, price and stock, and adds by sku", async () => {
    const onAdd = vi.fn();
    render(<ProductCard product={product} inCart={0} onAdd={onAdd} />);
    expect(screen.getByRole("heading", { name: "Wireless Headphones" })).toBeInTheDocument();
    expect(screen.getByText("₹4,999")).toBeInTheDocument();
    expect(screen.getByText("14 in stock")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /add to cart/i }));
    expect(onAdd).toHaveBeenCalledWith("AUD-001");
  });
  it("disables a sold-out product", () => {
    render(<ProductCard product={{ ...product, stock: 0 }} inCart={0} onAdd={vi.fn()} />);
    expect(screen.getByRole("button", { name: /unavailable/i })).toBeDisabled();
  });
  it("shows how many are already in the cart", () => {
    render(<ProductCard product={product} inCart={3} onAdd={vi.fn()} />);
    expect(screen.getByText(/in your cart: 3/i)).toBeInTheDocument();
  });
});
