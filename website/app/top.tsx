import Link from "next/link";
import { PLACES, type Place } from "./art";
import { inbox } from "@/lib/session";

export async function Top({ on }: { on?: Place }) {
  const { asks } = await inbox();
  return (
    <header>
      <nav data-cursor="" aria-label="Pages">{Object.entries(PLACES).map(([key, p]) => (
        <Link key={key} href={p.href} aria-current={on === key ? "page" : undefined}>{p.name}{key === "friends" && asks > 0 && <i aria-label={`, ${asks} waiting`}>{asks}</i>}</Link>
      ))}</nav>
    </header>
  );
}
