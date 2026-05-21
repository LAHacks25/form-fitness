import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { RepCounter } from "./RepCounter";

describe("RepCounter (UI-07)", () => {
  it("renders the rep value with tabular-nums class", () => {
    const { container } = render(<RepCounter reps={5} />);
    const span = container.querySelector("span");
    expect(span).not.toBeNull();
    expect(span!.className).toMatch(/tabular-nums/);
  });

  it("renders the rep value with text-7xl class", () => {
    const { container } = render(<RepCounter reps={10} />);
    const span = container.querySelector("span");
    expect(span).not.toBeNull();
    expect(span!.className).toMatch(/text-7xl/);
  });

  it("displays the correct rep count", () => {
    render(<RepCounter reps={42} />);
    expect(screen.getByText("42")).toBeTruthy();
  });

  it("re-renders on prop change without crashing", () => {
    const { rerender } = render(<RepCounter reps={0} />);
    expect(screen.getByText("0")).toBeTruthy();
    rerender(<RepCounter reps={1} />);
    expect(screen.getByText("1")).toBeTruthy();
    rerender(<RepCounter reps={99} />);
    expect(screen.getByText("99")).toBeTruthy();
  });
});
