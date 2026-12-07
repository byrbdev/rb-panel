import { redirect } from "next/navigation";

// Middleware sudah mengarahkan "/" — ini hanya jaring pengaman.
export default function RootPage() {
  redirect("/app/");
}
