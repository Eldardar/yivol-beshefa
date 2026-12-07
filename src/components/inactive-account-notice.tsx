"use client";
import { useState } from "react";
import { Modal } from "./modal";

// Shown after a disabled user signs in with the right password (/login?inactive=1).
export function InactiveAccountNotice() {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  const close = () => {
    setOpen(false);
    // Drop ?inactive=1 so a refresh doesn't reopen the popup.
    window.history.replaceState(null, "", "/login");
  };
  return (
    <Modal title="החשבון אינו פעיל" onClose={close}>
      <p>החשבון שלך אינו פעיל כרגע. יש לפנות למנהל המערכת.</p>
      <button type="button" className="btn" onClick={close}>הבנתי</button>
    </Modal>
  );
}
