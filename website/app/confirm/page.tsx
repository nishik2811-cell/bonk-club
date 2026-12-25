import { ConfirmForm } from "../forms";
import { Door } from "../hero";

export default async function Confirm({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return <Door><ConfirmForm token={String((await searchParams).token ?? "")} /></Door>;
}
