import { redirect } from "next/navigation";
import { SignInForm } from "../forms";
import { Door } from "../hero";
import { googleReady } from "@/lib/google";
import { me } from "@/lib/session";

const PROBLEMS: Record<string, string> = {
  google: "Signing in with Google didn't work. Try again.",
  cancelled: "You left Google before finishing. Try again when you're ready.",
  unverified: "Google hasn't confirmed that email address yet.",
  invite: "You're not in the group yet. Open the invite link from your friend first.",
  deleted: "Your account is deleted, and everything in it.",
  other_google: "That email is already used with a different Google account here.",
};
export default async function SignIn({ searchParams }: { searchParams: Promise<{ problem?: string }> }) {
  if (await me()) redirect("/");
  const { problem } = await searchParams;
  return <Door><SignInForm google={googleReady()} problem={typeof problem === "string" ? PROBLEMS[problem] : undefined} /></Door>;
}
