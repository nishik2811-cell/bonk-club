import { ResetForm } from "../forms";
import { Door } from "../hero";

export default async function Reset({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return <Door><ResetForm token={String((await searchParams).token ?? "")} /></Door>;
}
