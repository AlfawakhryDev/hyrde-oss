import { redirect } from "next/navigation";

// The old Airtm billing desk is retired; delivery starts at the client list.
export default function AdminPage() {
  redirect("/admin/clients");
}
