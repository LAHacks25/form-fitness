/**
 * REF-09 regression test.
 *
 * Asserts that LogoutButton awaits response.json() before calling navigate("/").
 * Uses a deferred promise to prove ordering: navigate must NOT fire before the
 * fetch response's .json() promise resolves.
 */
import { render, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import Logout from "../LogoutButton";

// Mock react-router-dom so useNavigate returns a spy
const mockNavigate = vi.fn();
vi.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
}));

describe("LogoutButton (REF-09)", () => {
  let resolveJson: (value: unknown) => void;

  beforeEach(() => {
    mockNavigate.mockReset();

    // Build a deferred promise for response.json()
    const jsonPromise = new Promise((resolve) => {
      resolveJson = resolve;
    });

    // Mock global.fetch to return a Response-like object
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => jsonPromise,
    } as unknown as Response);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("does not call navigate before response.json() resolves", async () => {
    const { getByRole } = render(<Logout />);
    const button = getByRole("button", { name: /log out/i });

    // Click button — triggers async handleClick but doesn't await it
    fireEvent.click(button);

    // Allow microtasks for the fetch promise to resolve but NOT the json() promise
    await Promise.resolve();
    await Promise.resolve();

    // navigate should NOT have been called yet because response.json() is still pending
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("calls navigate('/') after response.json() resolves", async () => {
    const { getByRole } = render(<Logout />);
    const button = getByRole("button", { name: /log out/i });

    fireEvent.click(button);

    // Resolve the deferred json() promise
    resolveJson({ message: "Logout successful" });

    // Wait for navigate to be called
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/");
    });
  });
});
