import { DriveContext } from "./lectures";

// Both of these are meant to be seen by the browser. The key only works from this site's address.
export default function Layout({ children }: { children: React.ReactNode }) {
  const client = process.env.GOOGLE_CLIENT_ID, key = process.env.GOOGLE_PICKER_KEY;
  return <DriveContext value={client && key ? { client, key } : null}>{children}</DriveContext>;
}
