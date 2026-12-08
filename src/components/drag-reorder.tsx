"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { GripIcon } from "./icons";

// סידור מחדש בגרירה, מותאם למגע בטאבלט: גוררים את הידית והפריט זז בזמן אמת.
// רק הידית חוסמת גלילה (touch-action: none), כך שאפשר עדיין לגלול את הדף באצבע.
// מבוסס Pointer Events — עובד זהה באצבע, בעט ובעכבר; חיצים במקלדת מזיזים פריט אחד.

type Drag = { id: number; startIds: string; lastTarget: number | null; x: number; y: number; frame: number };

const EDGE = 72;
const MAX_SPEED = 18;

function moveTo<T extends { id: number }>(list: T[], id: number, index: number): T[] {
  const from = list.findIndex(item => item.id === id);
  if (from < 0 || index < 0 || index >= list.length || from === index) return list;
  const next = list.slice();
  next.splice(index, 0, ...next.splice(from, 1));
  return next;
}

const idsOf = (list: { id: number }[]) => list.map(item => item.id).join(",");

export function useDragReorder<T extends { id: number }>(items: T[], group: string, save: (ids: number[]) => Promise<void>) {
  const [list, setList] = useState(items);
  const [source, setSource] = useState(items);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const drag = useRef<Drag | null>(null);
  const rects = useRef<Map<number, DOMRect> | null>(null);

  // הרשימה מהשרת התעדכנה (הוספה, מחיקה, רענון) — מתחילים ממנה מחדש
  if (items !== source) {
    setSource(items);
    setList(items);
  }

  const nodes = () => Array.from(document.querySelectorAll<HTMLElement>(`[data-sort-group="${group}"] [data-sort-id]`));

  // FLIP: הפריטים שזזו מחליקים למקומם החדש במקום לקפוץ
  function remember() {
    rects.current = new Map(nodes().map(node => [Number(node.dataset.sortId), node.getBoundingClientRect()]));
  }
  useLayoutEffect(() => {
    const before = rects.current;
    rects.current = null;
    if (!before || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const node of nodes()) {
      const prev = before.get(Number(node.dataset.sortId));
      if (!prev) continue;
      const now = node.getBoundingClientRect();
      const dx = prev.left - now.left;
      const dy = prev.top - now.top;
      if (!dx && !dy) continue;
      node.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], { duration: 180, easing: "ease-out" });
    }
  });

  function move(id: number, index: number) {
    setList(current => {
      const next = moveTo(current, id, index);
      if (next !== current) remember();
      return next;
    });
  }

  // בודק מעל איזה פריט האצבע נמצאת ומזיז אליו את הפריט הנגרר.
  // אחרי החלפה מתעלמים מאותו יעד עד שהאצבע עוזבת אותו, כדי שפריטים בגבהים שונים לא יקפצו הלוך ושוב
  function hitTest() {
    const d = drag.current;
    if (!d) return;
    const over = document.elementFromPoint(d.x, d.y)?.closest<HTMLElement>(`[data-sort-group="${group}"] [data-sort-id]`);
    const target = over ? Number(over.dataset.sortId) : null;
    if (target === null || target === d.id) { d.lastTarget = null; return; }
    if (target === d.lastTarget) return;
    d.lastTarget = target;
    setList(current => {
      const next = moveTo(current, d.id, current.findIndex(item => item.id === target));
      if (next !== current) remember();
      return next;
    });
  }

  // גלילה אוטומטית כשגוררים לקצה המסך, לרשימות ארוכות מגובה הטאבלט
  function autoScroll() {
    const d = drag.current;
    if (!d) return;
    const top = d.y < EDGE ? -(EDGE - d.y) : 0;
    const bottom = d.y > window.innerHeight - EDGE ? d.y - (window.innerHeight - EDGE) : 0;
    const speed = Math.round(((top || bottom) / EDGE) * MAX_SPEED);
    if (speed) {
      window.scrollBy(0, speed);
      hitTest();
    }
    d.frame = requestAnimationFrame(autoScroll);
  }

  async function commit(ids: number[], revertTo: T[]) {
    setSaving(true);
    setError("");
    try {
      await save(ids);
    } catch (err) {
      setList(revertTo);
      setError(err instanceof Error ? err.message : "שמירת הסדר נכשלה");
    } finally {
      setSaving(false);
    }
  }

  function end(cancelled: boolean) {
    const d = drag.current;
    if (!d) return;
    cancelAnimationFrame(d.frame);
    drag.current = null;
    setDraggingId(null);
    if (cancelled) {
      const original = d.startIds.split(",").map(Number);
      remember();
      setList(current => original.map(id => current.find(item => item.id === id)!).filter(Boolean));
      return;
    }
    if (idsOf(list) === d.startIds) return;
    const revertTo = d.startIds.split(",").map(id => list.find(item => item.id === Number(id))!);
    void commit(list.map(item => item.id), revertTo);
  }

  useEffect(() => () => { if (drag.current) cancelAnimationFrame(drag.current.frame); }, []);

  function handleProps(id: number, label: string) {
    return {
      type: "button" as const,
      className: "drag-handle",
      "aria-label": `גרירה לשינוי המיקום של ${label}`,
      title: "גררו כדי לשנות את הסדר",
      disabled: saving,
      children: <GripIcon size={20} />,
      onPointerDown(e: React.PointerEvent<HTMLButtonElement>) {
        if (saving || drag.current || (e.pointerType === "mouse" && e.button !== 0)) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        setError("");
        drag.current = { id, startIds: idsOf(list), lastTarget: null, x: e.clientX, y: e.clientY, frame: 0 };
        drag.current.frame = requestAnimationFrame(autoScroll);
        setDraggingId(id);
      },
      onPointerMove(e: React.PointerEvent<HTMLButtonElement>) {
        if (!drag.current) return;
        drag.current.x = e.clientX;
        drag.current.y = e.clientY;
        hitTest();
      },
      onPointerUp() { end(false); },
      onPointerCancel() { end(true); },
      onLostPointerCapture() { end(false); },
      // מקלדת: למעלה/ימינה = מוקדם יותר, למטה/שמאלה = מאוחר יותר (האתר מימין לשמאל)
      onKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
        const step = e.key === "ArrowUp" || e.key === "ArrowRight" ? -1 : e.key === "ArrowDown" || e.key === "ArrowLeft" ? 1 : 0;
        if (!step || saving) return;
        e.preventDefault();
        const from = list.findIndex(item => item.id === id);
        const to = from + step;
        if (to < 0 || to >= list.length) return;
        const before = list;
        move(id, to);
        void commit(moveTo(list, id, to).map(item => item.id), before);
        const button = e.currentTarget;
        requestAnimationFrame(() => button.focus());
      },
    };
  }

  function itemProps(id: number) {
    return { "data-sort-id": id, "data-dragging": draggingId === id ? "" : undefined };
  }

  return { list, saving, error, dragging: draggingId !== null, handleProps, itemProps, groupProps: { "data-sort-group": group } };
}
