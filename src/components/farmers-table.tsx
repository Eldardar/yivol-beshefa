"use client";
import { Fragment, useState } from "react";
import { AddFarmerButton } from "./add-farmer-button";
import { EditFarmerButton } from "./edit-farmer-button";
import { AddPlantationFieldButton } from "./add-plantation-field-button";
import { EditPlantationFieldButton } from "./edit-plantation-field-button";
import { LocationValue } from "./location-value";
import { FieldFinancialsButton } from "./field-financials-button";
import { ActiveSwitch } from "./active-switch";
import { StatusSelect } from "./status-select";
import { FARM_STATUSES, FARM_STATUS_LABEL, farmStatus, type FarmCategory } from "@/lib/farm-status";
import { ShowArchivedToggle } from "./show-archived-toggle";
import { ChevronDownIcon } from "./icons";
import { DeleteRecordButton } from "./delete-record-button";
import type { Unit } from "@/lib/units";

export type FarmRow = { id: number; name: string; contact_person: string; phone: string; address: string; navigation_link: string | null; notes: string; email: string; active: number; farm_category: FarmCategory };
export type PlantationFieldRow = { id: number; farm_id: number; name: string; fruit_type: string; fruit_subtype: string; size: number | null; location: string; latitude: number | null; longitude: number | null; details: string; active: number; company_rates: Partial<Record<Unit, number>> };
export type PlantationFieldsByFarm = Record<number, PlantationFieldRow[]>;

function FarmStatus({ csrf, row }: { csrf: string; row: FarmRow }) {
  return <StatusSelect csrf={csrf} action="setFarmStatus" idField="farmId" id={row.id} status={farmStatus(row)} statuses={FARM_STATUSES} labels={FARM_STATUS_LABEL}
    inactiveConfirm={`להעביר את "${row.name}" ללא פעיל?`} ariaLabel="מצב חקלאי" />;
}

export function FarmersTable({ farms, plantationFieldsByFarm, csrf }: { farms: FarmRow[]; plantationFieldsByFarm: PlantationFieldsByFarm; csrf: string }) {
  const [expanded, setExpanded] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const query = search.trim().toLowerCase();
  const visible = showArchived ? farms : farms.filter(row => Boolean(row.active));
  const filtered = query
    ? visible.filter(row => row.name.toLowerCase().includes(query) || row.contact_person.toLowerCase().includes(query) || row.phone.toLowerCase().includes(query) || row.address.toLowerCase().includes(query))
    : visible;

  return (
    <div className="stack">
      <div className="table-toolbar">
        <input className="input search-input" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="חיפוש לפי שם, איש קשר, טלפון או כתובת" aria-label="חיפוש חקלאים" />
        <ShowArchivedToggle checked={showArchived} onChange={setShowArchived} />
        <AddFarmerButton csrf={csrf} />
      </div>

      {filtered.length === 0 && <p className="muted">לא נמצאו חקלאים</p>}

      {/* Mobile: scannable cards */}
      <div className="record-list mobile-only">
        {filtered.map(row => {
          const isOpen = expanded === row.id;
          const fields = plantationFieldsByFarm[row.id] ?? [];
          return (
            <article className="record-card" key={row.id}>
              <div className="record-card-head">
                <div className="record-card-body">
                  <span className="record-card-name">{row.name}</span>
                  <div className="record-card-meta">
                    <span>{row.contact_person}</span>
                    <span>·</span>
                    <span dir="ltr" className="ltr-field">{row.phone}</span>
                  </div>
                </div>
                <button type="button" className={`expand-btn${isOpen ? " is-open" : ""}`} aria-expanded={isOpen} aria-label={isOpen ? "סגירת פרטי חקלאי" : "פתיחת פרטי חקלאי"} onClick={() => setExpanded(isOpen ? null : row.id)}>
                  <ChevronDownIcon size={28} />
                </button>
              </div>
              <div className="record-card-actions">
                <FarmStatus csrf={csrf} row={row} />
                <EditFarmerButton csrf={csrf} farm={row} />
              </div>
              {isOpen && (
                <div className="record-card-details">
                  <div className="sub-tables">
                    <PlantationFieldsList fields={fields} farmId={row.id} farmName={row.name} csrf={csrf} showArchived={showArchived} />
                    {!row.active && (
                      <div className="actions">
                        <DeleteRecordButton csrf={csrf} entity="FARM" id={row.id} name={row.name} />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {/* Desktop: data table */}
      <div className="table-wrap desktop-only">
        <table className="table">
          <thead>
            <tr><th aria-hidden="true"></th><th>שם</th><th>איש קשר</th><th>טלפון</th><th>כתובת</th><th>מצב</th><th>פעולה</th></tr>
          </thead>
          <tbody>
            {filtered.map(row => {
              const isOpen = expanded === row.id;
              const fields = plantationFieldsByFarm[row.id] ?? [];
              return (
                <Fragment key={row.id}>
                  <tr>
                    <td>
                      <button type="button" className={`expand-btn${isOpen ? " is-open" : ""}`} aria-expanded={isOpen} aria-label={isOpen ? "סגירת פרטי חקלאי" : "פתיחת פרטי חקלאי"} onClick={() => setExpanded(isOpen ? null : row.id)}>
                        <ChevronDownIcon size={28} />
                      </button>
                    </td>
                    <td>{row.name}</td>
                    <td>{row.contact_person}</td>
                    <td><span dir="ltr" className="ltr-field">{row.phone}</span></td>
                    <td>{row.address}</td>
                    <td><FarmStatus csrf={csrf} row={row} /></td>
                    <td>
                      <div className="actions-cell">
                        <EditFarmerButton csrf={csrf} farm={row} />
                      </div>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="worker-expand-row">
                      <td colSpan={7}>
                        <div className="sub-tables">
                          <PlantationFieldsList fields={fields} farmId={row.id} farmName={row.name} csrf={csrf} showArchived={showArchived} />
                          {!row.active && (
                            <div className="actions">
                              <DeleteRecordButton csrf={csrf} entity="FARM" id={row.id} name={row.name} />
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PlantationFieldsList({ fields, farmId, farmName, csrf, showArchived }: { fields: PlantationFieldRow[]; farmId: number; farmName: string; csrf: string; showArchived: boolean }) {
  const visibleFields = showArchived ? fields : fields.filter(f => Boolean(f.active));
  return (
    <div className="stack">
      <div className="table-toolbar">
        <h3>חלקות גידול</h3>
        <AddPlantationFieldButton csrf={csrf} farmId={farmId} farmName={farmName} />
      </div>
      {visibleFields.length === 0 ? <p className="muted">אין חלקות רשומות</p> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>שם</th><th>סוג פרי</th><th>תת-סוג</th><th>גודל</th><th>מיקום</th><th>מצב</th><th>פעולה</th></tr></thead>
            <tbody>
              {visibleFields.map(f => (
                <tr key={f.id}>
                  <td>{f.name}</td>
                  <td>{f.fruit_type}</td>
                  <td>{f.fruit_subtype}</td>
                  <td>{f.size ?? "—"}</td>
                  <td><LocationValue location={f.location} latitude={f.latitude} longitude={f.longitude} /></td>
                  <td><ActiveSwitch csrf={csrf} entity="PLANTATION_FIELD" id={f.id} active={Boolean(f.active)} /></td>
                  <td>
                    <div className="actions-cell">
                      <EditPlantationFieldButton csrf={csrf} farmId={farmId} field={f} />
                      <FieldFinancialsButton csrf={csrf} field={f} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
