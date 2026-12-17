import { redirect } from "next/navigation";

export default function HomePage() {
  // The Proxy routes signed-in visitors to /dashboard and everyone else to
  // /login before this page renders. This fallback keeps the root meaningful
  // if the page is ever reached directly.
  redirect("/dashboard");
}
