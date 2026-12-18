import { MapPinIcon } from "./icons";

const isLink = (text: string) => /^https?:\/\//i.test(text.trim());

function formatCoordinates(latitude: number | null, longitude: number | null): string {
  return latitude !== null && longitude !== null ? `${latitude.toFixed(6)}, ${longitude.toFixed(6)}` : "";
}

/** Shows a location: a map link opens in a new tab, plain text is shown as is. */
export function LocationValue({ location, latitude, longitude }: { location: string; latitude: number | null; longitude: number | null }) {
  if (!location) return <>—</>;
  const coordinates = formatCoordinates(latitude, longitude);
  if (!isLink(location)) return <>{location}</>;
  return (
    <a href={location} target="_blank" rel="noopener noreferrer" title={coordinates || undefined} className="btn-icon-leading">
      <MapPinIcon size={16} /><span>פתיחה במפה</span>
    </a>
  );
}

/**
 * The coordinates, filled in from the location's map link on save, or typed by hand (they then win over the link).
 * The hidden original tells the server whether the box was changed; see chooseCoordinates.
 */
export function CoordinatesField({ latitude, longitude }: { latitude: number | null; longitude: number | null }) {
  const coordinates = formatCoordinates(latitude, longitude);
  return (
    <div className="field field-stack">
      <label>קואורדינטות
        <input className="input" name="coordinates" dir="ltr" autoComplete="off" maxLength={300} defaultValue={coordinates} placeholder="32.0853, 34.7818" />
      </label>
      <input type="hidden" name="coordinatesOriginal" value={coordinates} />
      <p className="muted field-hint">מחושבות מקישור גוגל מפות בשמירה. אפשר גם להדביק ידנית: לחיצה ארוכה על הנקודה בגוגל מפות מציגה אותן למעלה. קואורדינטות שהוזנו גוברות על הקישור; ריקון השדה מחשב מחדש מהקישור.</p>
    </div>
  );
}
