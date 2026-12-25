import { redirect } from "next/navigation";
import { JoinForm } from "../forms";
import { Door } from "../hero";
import { googleReady } from "@/lib/google";
import { me } from "@/lib/session";

export default async function Join() {
  if (await me()) redirect("/");
  return <Door><JoinForm google={googleReady()} /></Door>;
}
