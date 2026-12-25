"use client";
import { useFormStatus } from "react-dom";
export function CheckButton() { const { pending } = useFormStatus(); return <button className="plain" disabled={pending}>{pending ? "Checking…" : "Check now"}</button>; }
