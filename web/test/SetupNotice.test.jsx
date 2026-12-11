import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import SetupNotice from "../src/components/SetupNotice.jsx";

it("tells the developer exactly which settings are missing", () => {
  render(<SetupNotice missing={["VITE_FIREBASE_API_KEY", "VITE_FIREBASE_APP_ID"]} />);
  expect(screen.getByText("VITE_FIREBASE_API_KEY")).toBeInTheDocument();
  expect(screen.getByText("VITE_FIREBASE_APP_ID")).toBeInTheDocument();
  expect(screen.getByRole("heading")).toHaveTextContent(/not configured/i);
});
