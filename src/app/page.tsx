import { redirect } from "next/navigation";
import { getUser, inicioDe } from "@/lib/auth";
import { q1 } from "@/lib/db";

export default async function Home() {
  const u = await getUser();
  if (u) redirect(inicioDe(u));
  const hay = await q1("SELECT 1 AS x FROM users WHERE role='admin' LIMIT 1");
  redirect(hay ? "/login" : "/setup");
}
