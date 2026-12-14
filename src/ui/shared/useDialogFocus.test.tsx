import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef, useState } from "react";
import { describe, expect, it } from "vitest";
import { renderWithServices } from "../testing/render";
import { useDialogFocus } from "./useDialogFocus";

function DialogHarness() {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLElement>(null);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open modal
      </button>
      {open ? <ModalDialog dialogRef={dialogRef} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

function ModalDialog({
  dialogRef,
  onClose,
}: {
  dialogRef: React.RefObject<HTMLElement | null>;
  onClose(): void;
}) {
  useDialogFocus(dialogRef, onClose);
  return (
    <section ref={dialogRef} role="dialog" aria-modal="true" aria-label="Test dialog">
      <button type="button">First</button>
      <button type="button" onClick={onClose}>
        Last
      </button>
    </section>
  );
}

describe("useDialogFocus", () => {
  it("focuses inside on open, wraps Tab, closes on Escape, and restores focus", async () => {
    renderWithServices(<DialogHarness />);
    const trigger = screen.getByRole("button", { name: "Open modal" });
    await userEvent.click(trigger);

    const first = screen.getByRole("button", { name: "First" });
    const last = screen.getByRole("button", { name: "Last" });
    expect(first).toHaveFocus();

    await userEvent.tab();
    expect(last).toHaveFocus();

    await userEvent.tab();
    expect(first).toHaveFocus();

    await userEvent.tab({ shift: true });
    expect(last).toHaveFocus();

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(trigger).toHaveFocus();
  });
});
