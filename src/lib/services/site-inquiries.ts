import type Database from "better-sqlite3";
import type { Inquiry } from "@/lib/site-inquiries";

export type SiteInquiryRow = { id: number; kind: Inquiry["kind"]; topic: string | null; name: string; email: string; phone: string; message: string; details: string; created_at: string; handled_at: string | null };

/** Most submissions one sender (address + email) may send per hour; extra ones are refused. */
export const INQUIRIES_PER_HOUR = 5;
/**
 * Ceiling per network address alone. Much higher, because behind Cloudflare the address the app sees is a
 * Cloudflare edge server shared by many unrelated visitors.
 */
export const INQUIRIES_PER_ADDRESS_PER_HOUR = 60;

export class SiteInquiryService {
  constructor(private readonly db: Database.Database) {}

  /**
   * Stores a validated submission. `clientHash` identifies the network address (hashed, never raw).
   * Returns false when the sender or the address is over its hourly limit.
   */
  create(inquiry: Inquiry, clientHash: string | null): boolean {
    if (clientHash) {
      const recent = (sql: string, ...args: string[]) => (this.db.prepare(`SELECT COUNT(*) n FROM site_inquiries WHERE ${sql} AND created_at > datetime('now','-1 hour')`).get(...args) as { n: number }).n;
      if (recent("client_hash=? AND lower(email)=lower(?)", clientHash, inquiry.email) >= INQUIRIES_PER_HOUR) return false;
      if (recent("client_hash=?", clientHash) >= INQUIRIES_PER_ADDRESS_PER_HOUR) return false;
    }
    const details =
      inquiry.kind === "join" ? { community: inquiry.community, start: inquiry.start, duration: inquiry.duration }
      : inquiry.kind === "farmer" ? { farm: inquiry.farm, location: inquiry.location, crops: inquiry.crops, needs: inquiry.needs }
      : {};
    const filled = Object.fromEntries(Object.entries(details).filter(([, value]) => value !== "" && !(Array.isArray(value) && value.length === 0)));
    this.db.prepare("INSERT INTO site_inquiries(kind,topic,name,email,phone,message,details,client_hash) VALUES(?,?,?,?,?,?,?,?)")
      .run(inquiry.kind, inquiry.kind === "contact" ? inquiry.topic : null, inquiry.name, inquiry.email, inquiry.phone, inquiry.message, JSON.stringify(filled), clientHash);
    return true;
  }

  list(limit = 200): SiteInquiryRow[] {
    return this.db.prepare("SELECT id,kind,topic,name,email,phone,message,details,created_at,handled_at FROM site_inquiries ORDER BY id DESC LIMIT ?").all(limit) as SiteInquiryRow[];
  }

  openCount(): number {
    return (this.db.prepare("SELECT COUNT(*) n FROM site_inquiries WHERE handled_at IS NULL").get() as { n: number }).n;
  }

  setHandled(id: number, handled: boolean): void {
    this.db.prepare(`UPDATE site_inquiries SET handled_at=${handled ? "CURRENT_TIMESTAMP" : "NULL"} WHERE id=?`).run(id);
  }
}
