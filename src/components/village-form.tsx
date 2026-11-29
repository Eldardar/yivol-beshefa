"use client";
import { ActionForm } from "@/components/action-form";
import { useState } from "react";
import { HEBREW_MONTHS } from "@/lib/dates";
import { PlusIcon, XIcon } from "./icons";
import { CoordinatesField } from "./location-value";

export type EditableSleepingOption = {
  id: number; name: string; description: string; cost_per_day: number;
  guest_published: number; guest_description: string; guest_price_per_person: number | null; guest_units: number | null; guest_max_people: number | null; guest_second_night_free: number;
};
export type EditableVillage = { id: number; name: string; description: string; location: string; latitude: number | null; longitude: number | null; sleepingOptions: EditableSleepingOption[]; months: number[] };

type OptionLine = {
  key: number; id: number | null; name: string; description: string; cost: string;
  guestPublished: boolean; guestDescription: string; guestPrice: string; guestUnits: string; guestMaxPeople: string; guestFreeNight: boolean;
};
let nextKey = 0;
const asText = (value: number | null | undefined) => (value == null ? "" : String(value));
const makeLine = (option?: EditableSleepingOption): OptionLine => ({
  key: nextKey++, id: option?.id ?? null, name: option?.name ?? "", description: option?.description ?? "", cost: option ? String(option.cost_per_day) : "",
  guestPublished: option?.guest_published === 1, guestDescription: option?.guest_description ?? "", guestPrice: asText(option?.guest_price_per_person),
  guestUnits: asText(option?.guest_units), guestMaxPeople: asText(option?.guest_max_people), guestFreeNight: option ? option.guest_second_night_free === 1 : true,
});

export function VillageForm({ csrf, village }: { csrf: string; village?: EditableVillage }) {
  const [options, setOptions] = useState<OptionLine[]>(() => village?.sleepingOptions.map(makeLine) ?? []);
  const update = (key: number, patch: Partial<OptionLine>) => setOptions(list => list.map(line => (line.key === key ? { ...line, ...patch } : line)));
  const months = new Set(village?.months ?? []);

  return (
    <ActionForm className="stack">
      <input type="hidden" name="csrf" value={csrf} />
      <input type="hidden" name="action" value={village ? "villageUpdate" : "villageCreate"} />
      {village && <input type="hidden" name="villageId" value={village.id} />}
      <div className="field"><label>שם הכפר<input className="input" name="name" required maxLength={150} defaultValue={village?.name} /></label></div>
      <div className="field"><label>מיקום (קישור גוגל מפות)<input className="input" name="location" maxLength={300} dir="auto" placeholder="https://maps.app.goo.gl/..." defaultValue={village?.location} /></label></div>
      <CoordinatesField latitude={village?.latitude ?? null} longitude={village?.longitude ?? null} />
      <div className="field"><label>תיאור<textarea className="input" name="description" maxLength={2000} defaultValue={village?.description} /></label></div>

      <fieldset className="field village-fieldset">
        <legend>חודשים פתוחים להזמנה</legend>
        <div className="village-months">
          {HEBREW_MONTHS.map((label, i) => (
            <label className="checkbox-row" key={label}>
              <input type="checkbox" name="months" value={i + 1} defaultChecked={months.has(i + 1)} />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="field village-fieldset">
        <legend>אפשרויות לינה</legend>
        {options.length === 0 && <p className="muted">לא הוגדרו אפשרויות לינה</p>}
        {options.map((line, i) => (
          <div className="village-option" key={line.key}>
            <input type="hidden" name="optionId" value={line.id ?? ""} />
            <div className="village-option-row">
              <input className="input" name="optionName" required maxLength={150} placeholder="שם האפשרות" aria-label={`שם אפשרות לינה ${i + 1}`} value={line.name} onChange={e => update(line.key, { name: e.target.value })} />
              <input className="input" name="optionCost" type="number" required min="0" step="0.01" placeholder="עלות ליום (₪)" aria-label={`עלות ליום לאפשרות ${i + 1}`} value={line.cost} onChange={e => update(line.key, { cost: e.target.value })} />
              <button type="button" className="icon-btn" aria-label={`הסרת אפשרות לינה ${i + 1}`} onClick={() => setOptions(list => list.filter(x => x.key !== line.key))}><XIcon size={18} /></button>
            </div>
            <textarea className="input" name="optionDescription" maxLength={2000} placeholder="תיאור האפשרות" aria-label={`תיאור אפשרות לינה ${i + 1}`} value={line.description} onChange={e => update(line.key, { description: e.target.value })} />
            <GuestFields line={line} index={i} onChange={patch => update(line.key, patch)} />
          </div>
        ))}
        <div>
          <button type="button" className="btn secondary btn-sm btn-icon-leading" onClick={() => setOptions(list => [...list, makeLine()])}><PlusIcon size={16} /><span>הוספת אפשרות לינה</span></button>
        </div>
      </fieldset>

      <button className="btn">{village ? "שמירת שינויים" : "הוספת כפר"}</button>
    </ActionForm>
  );
}

/**
 * Publishing a sleeping option to guests on the public site. Every option always submits one value per
 * guest field (hidden while unpublished), so the form's parallel option arrays stay aligned.
 */
function GuestFields({ line, index, onChange }: { line: OptionLine; index: number; onChange: (patch: Partial<OptionLine>) => void }) {
  const n = index + 1;
  return (
    <div className="village-guest">
      <input type="hidden" name="optionGuestPublished" value={line.guestPublished ? "1" : "0"} />
      <input type="hidden" name="optionGuestFreeNight" value={line.guestFreeNight ? "1" : "0"} />
      <label className="checkbox-row">
        <input type="checkbox" checked={line.guestPublished} onChange={e => onChange({ guestPublished: e.target.checked })} />
        <span>פרסום לאורחים באתר</span>
      </label>
      {line.guestPublished ? (
        <div className="village-guest-fields">
          <div className="village-guest-row">
            <label className="field">מחיר לאדם ללילה (₪)
              <input className="input" name="optionGuestPrice" type="number" required min="0" step="0.01" inputMode="decimal" aria-label={`מחיר לאדם ללילה לאורחים, אפשרות ${n}`} value={line.guestPrice} onChange={e => onChange({ guestPrice: e.target.value })} />
            </label>
            <label className="field">יחידות זמינות
              <input className="input" name="optionGuestUnits" type="number" required min="1" step="1" inputMode="numeric" aria-label={`מספר יחידות לאורחים, אפשרות ${n}`} value={line.guestUnits} onChange={e => onChange({ guestUnits: e.target.value })} />
            </label>
            <label className="field">אורחים ביחידה (עד)
              <input className="input" name="optionGuestMaxPeople" type="number" required min="1" step="1" inputMode="numeric" aria-label={`מספר אורחים מרבי ליחידה, אפשרות ${n}`} value={line.guestMaxPeople} onChange={e => onChange({ guestMaxPeople: e.target.value })} />
            </label>
          </div>
          <label className="field">תיאור לאורחים
            <textarea className="input" name="optionGuestDescription" required maxLength={2000} placeholder="מה מחכה לאורחים: המקום, מה כלול, מה להביא" aria-label={`תיאור לאורחים, אפשרות ${n}`} value={line.guestDescription} onChange={e => onChange({ guestDescription: e.target.value })} />
          </label>
          <label className="checkbox-row">
            <input type="checkbox" checked={line.guestFreeNight} onChange={e => onChange({ guestFreeNight: e.target.checked })} />
            <span>כל לילה שני חינם</span>
          </label>
        </div>
      ) : (
        <>
          <input type="hidden" name="optionGuestPrice" value={line.guestPrice} />
          <input type="hidden" name="optionGuestUnits" value={line.guestUnits} />
          <input type="hidden" name="optionGuestMaxPeople" value={line.guestMaxPeople} />
          <input type="hidden" name="optionGuestDescription" value={line.guestDescription} />
        </>
      )}
    </div>
  );
}
