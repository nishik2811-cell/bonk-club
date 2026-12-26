import { redirect } from "next/navigation";

// Groups open on the Friends page now. This keeps old links working.
export default async function OldLink({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/friends?group=${encodeURIComponent((await params).id)}`);
}
