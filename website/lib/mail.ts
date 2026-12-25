import nodemailer from "nodemailer";
import { APP } from "./site.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

// Never throws: the account already exists by now, and the person can ask for the email again.
export async function sendMail(m: { to: string; name: string; subject: string; line: string; note: string } & ({ button: string; link: string; pin?: undefined } | { pin: string })) {
  const text = `Hi ${m.name},\n\n${m.line}\n\n${m.pin ?? `${m.button}:\n${m.link}`}\n\n${m.note}\n\n${APP}`;
  if (!process.env.SMTP_HOST) {
    if (process.env.NODE_ENV === "production" && !process.env.ALLOW_LOCAL_DB) console.error("[mail] not sent: SMTP_HOST is not set");
    else console.log(`[mail] No mail server is set up, so here is the email instead.\nTo: ${m.to}\nSubject: ${m.subject}\n\n${text}\n`);
    return;
  }
  const html = `<!doctype html><body style="margin:0;padding:32px 12px;background:#e6e1df;font-family:Helvetica,Arial,sans-serif;color:#1a0902">
<table role="presentation" align="center" style="max-width:480px;width:100%;background:#fff9f7;border-radius:12px"><tr><td style="padding:32px">
<p style="margin:0 0 24px;font:12px 'Courier New',monospace;letter-spacing:1px">${esc(APP.toUpperCase())}</p>
<p style="margin:0 0 12px;font-size:16px">Hi ${esc(m.name)},</p><p style="margin:0 0 24px;font-size:16px;line-height:1.5">${esc(m.line)}</p>
${m.pin !== undefined ? `<p style="margin:0 0 24px;font:700 32px 'Courier New',monospace;letter-spacing:6px">${esc(m.pin)}</p>` : `<p style="margin:0 0 24px"><a href="${esc(m.link)}" style="display:inline-block;background:#1a0902;color:#fff9f7;text-decoration:none;font-weight:700;padding:13px 22px;border-radius:8px">${esc(m.button)}</a></p>
<p style="margin:0 0 6px;font-size:13px;color:#6b5a52">Button not working? Copy this link:</p><p style="margin:0 0 24px;font-size:12px;word-break:break-all;color:#6b5a52">${esc(m.link)}</p>`}
<p style="margin:0;font-size:13px;color:#6b5a52">${esc(m.note)}</p></td></tr></table></body>`;
  try {
    const port = Number(process.env.SMTP_PORT || 587);
    await nodemailer.createTransport({ host: process.env.SMTP_HOST, port, secure: port === 465, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    }).sendMail({ from: process.env.MAIL_FROM, to: m.to, subject: m.subject, text, html });
  } catch (e) { console.error("[mail] could not send:", (e as Error).message); }
}
