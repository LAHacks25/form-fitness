import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { GradeBadge } from "./GradeBadge";

describe("GradeBadge (UI-08)", () => {
  it('renders green color token for grade "GOOD"', () => {
    const { container } = render(<GradeBadge grade="GOOD" />);
    const badge = container.firstElementChild as HTMLElement;
    expect(badge).not.toBeNull();
    // Should contain a green-related class
    expect(badge.className).toMatch(/green/);
  });

  it('renders red color token for grade "BAD"', () => {
    const { container } = render(<GradeBadge grade="BAD" />);
    const badge = container.firstElementChild as HTMLElement;
    expect(badge).not.toBeNull();
    expect(badge.className).toMatch(/red/);
  });

  it("renders yellow fallback for unexpected grade string", () => {
    const { container } = render(<GradeBadge grade="UNKNOWN" />);
    const badge = container.firstElementChild as HTMLElement;
    expect(badge).not.toBeNull();
    expect(badge.className).toMatch(/yellow/);
  });

  it("displays the grade text", () => {
    render(<GradeBadge grade="GOOD" />);
    expect(screen.getByText("GOOD")).toBeTruthy();
  });

  it("does not crash on empty string grade (defensive fallback)", () => {
    const { container } = render(<GradeBadge grade="" />);
    const badge = container.firstElementChild as HTMLElement;
    expect(badge).not.toBeNull();
    expect(badge.className).toMatch(/yellow/);
  });

  it("pairs an accessible icon with each grade (WCAG 1.4.1)", () => {
    for (const grade of ["GOOD", "BAD", "READY"]) {
      const { container, unmount } = render(<GradeBadge grade={grade} />);
      expect(container.querySelector("svg")).not.toBeNull();
      unmount();
    }
  });
});
