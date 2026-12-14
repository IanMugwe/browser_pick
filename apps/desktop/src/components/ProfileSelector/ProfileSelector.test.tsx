import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { chrome, profile } from "../../test/fixtures";
import ProfileSelector from "./ProfileSelector";

const many = () =>
  chrome({
    profiles: ["Personal", "Work", "Client A", "Client B", "Testing", "Side", "Design"].map(
      (name, i) => profile("chrome", `Profile ${i}`, name),
    ),
  });

describe("ProfileSelector", () => {
  it("can take its search text from outside", () => {
    render(
      <ProfileSelector browser={many()} selectedId={null} onChange={vi.fn()} query="client" />,
    );
    expect(screen.getByRole("searchbox", { name: "Find a profile" })).toHaveValue("client");
    expect(screen.getAllByRole("radio").map((r) => r.getAttribute("value"))).toEqual([
      "chrome:Profile 2",
      "chrome:Profile 3",
    ]);
  });
});
