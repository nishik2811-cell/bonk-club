import { SEES, type Sees } from "@/lib/sees";

const SAYS: Record<Sees, string> = { friends: "Friends and groups", me: "Only me", everyone: "Everyone here" };
export const SeesField = ({ sees = "friends", legend = "Who can see it?" }: { sees?: Sees; legend?: string }) => (
  <fieldset><legend>{legend}</legend><div className="choices">{SEES.map((s) => <label key={s}><input type="radio" name="sees" value={s} defaultChecked={s === sees} /><span>{SAYS[s]}</span></label>)}</div></fieldset>
);
export const seenBy = (s: Sees) => (s === "me" ? "Only you see this" : s === "everyone" ? "Everyone here sees this" : "");
