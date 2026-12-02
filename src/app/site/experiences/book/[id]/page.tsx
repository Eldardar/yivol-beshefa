import { redirect } from "next/navigation";
import { sitePath } from "@/lib/hosts";

// Booking now happens on the hospitality page itself; older per-option links land there with the option chosen.
export default async function BookStayPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  redirect(sitePath(Number.isSafeInteger(id) && id > 0 ? `/experiences?stay=${id}#stay` : "/experiences"));
}
