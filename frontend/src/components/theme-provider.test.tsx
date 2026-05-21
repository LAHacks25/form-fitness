import { render } from "@testing-library/react";
import { describe, it, expect, beforeEach } from "vitest";
import { ThemeProvider } from "./theme-provider";

describe("ThemeProvider (dark-only, D-14)", () => {
  beforeEach(() => {
    // Reset document classes before each test
    document.documentElement.className = "";
    localStorage.clear();
  });

  it("Test 1: adds 'dark' class to documentElement when no stored theme", () => {
    // No theme in localStorage
    render(<ThemeProvider defaultTheme="dark"><div>test</div></ThemeProvider>);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("Test 2: still resolves to dark when localStorage has no theme (defaultTheme fallback)", () => {
    localStorage.removeItem("vite-ui-theme");
    render(<ThemeProvider defaultTheme="dark"><div>fallback test</div></ThemeProvider>);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});
