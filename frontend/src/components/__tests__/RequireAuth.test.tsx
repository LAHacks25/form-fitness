import { describe, expect, test, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { RequireAuth } from "../RequireAuth";

function renderWithRouter() {
  return render(
    <MemoryRouter initialEntries={["/protected"]}>
      <Routes>
        <Route
          path="/protected"
          element={
            <RequireAuth>
              <div data-testid="protected">ok</div>
            </RequireAuth>
          }
        />
        <Route path="/login" element={<div data-testid="login-page">login</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe("RequireAuth", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("renders children when check_auth returns authenticated", async () => {
    fetchMock.mockResolvedValue({
      json: () => Promise.resolve({ authenticated: true }),
    } as Response);

    renderWithRouter();

    await waitFor(() => {
      expect(screen.getByTestId("protected")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("login-page")).toBeNull();
  });

  test("redirects to /login when check_auth returns authenticated:false", async () => {
    fetchMock.mockResolvedValue({
      json: () => Promise.resolve({ authenticated: false }),
    } as Response);

    renderWithRouter();

    await waitFor(() => {
      expect(screen.getByTestId("login-page")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("protected")).toBeNull();
  });

  test("redirects to /login when fetch rejects (network error)", async () => {
    fetchMock.mockRejectedValue(new Error("network"));

    renderWithRouter();

    await waitFor(() => {
      expect(screen.getByTestId("login-page")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("protected")).toBeNull();
  });

  test("calls /api/auth/check_auth with credentials: 'include'", async () => {
    fetchMock.mockResolvedValue({
      json: () => Promise.resolve({ authenticated: true }),
    } as Response);

    renderWithRouter();

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith("/api/auth/check_auth", {
        credentials: "include",
      });
    });
  });
});
