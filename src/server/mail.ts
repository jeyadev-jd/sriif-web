import "server-only";
// Outgoing email through SMTP (Gmail with an app password, or any provider). Credentials only from the environment.
import nodemailer from "nodemailer";

const SITE_MAIL = "events.sriic@gmail.com", SITE_PHONE = "+91 93448 41820";
const SITE_ADDRESS = "SRIIF, Dental Basement, Sri Ramachandra Institute of Higher Education and Research, Porur, Chennai – 600116";

let transport: nodemailer.Transporter | null = null;
function tx() {
  if (transport) return transport;
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return null;
  const port = Number(SMTP_PORT || 465);
  transport = nodemailer.createTransport({ host: SMTP_HOST, port, secure: port === 465, auth: { user: SMTP_USER, pass: SMTP_PASS } });
  return transport;
}
export const mailReady = () => !!tx();
export const baseUrl = () => (process.env.APP_BASE_URL || "http://localhost:3000").replace(/\/$/, "");

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Branded HTML email (matches the website: navy header, SRIIF logo, blue button, red accent). Values are escaped.
 *  Table layout + inline styles so it renders in Gmail, Outlook and phone mail apps. */
type Social = Partial<Record<"linkedin" | "x" | "instagram" | "youtube", string>>;
const SOCIAL_LABEL = { linkedin: "LinkedIn", x: "X", instagram: "Instagram", youtube: "YouTube" } as const;

/** Social links set by admins in Website content (same as the site footer); only https links are used. */
async function socialLinks(): Promise<Social> {
  try {
    const { loadDb } = await import("./data");
    const s = (await loadDb()).cms.social as Social;
    return Object.fromEntries(Object.entries(s ?? {}).filter(([, v]) => typeof v === "string" && /^https:\/\/\S+$/.test(v))) as Social;
  } catch { return {}; }
}

export function layout(title: string, lines: string[], button?: { label: string; url: string }, social: Social = {}) {
  const base = baseUrl();
  const logo = `${base}/img/logo-c.png`;
  const font = "'Plus Jakarta Sans',Segoe UI,Helvetica,Arial,sans-serif";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#f5f7fa;font-family:${font};color:#0a1630">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(lines[1] ?? title)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f7fa"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(10,22,48,.08)">
<tr><td style="background:#0a1630;padding:22px 28px">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="vertical-align:middle"><img src="${esc(logo)}" width="52" height="52" alt="SRIIF" style="display:block;border-radius:50%;background:#ffffff;border:2px solid #ffffff"></td>
    <td style="vertical-align:middle;padding-left:14px;color:#ffffff;font-family:${font}">
      <div style="font-size:16px;font-weight:800;line-height:1.25">Sri Ramachandra Innovation</div>
      <div style="font-size:16px;font-weight:800;line-height:1.25">Incubation Foundation</div>
      <div style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#9fb7d8;margin-top:3px">SRIIF Portal</div>
    </td></tr></table>
</td></tr>
<tr><td style="height:4px;background:#c0202a;line-height:4px;font-size:0">&nbsp;</td></tr>
<tr><td style="padding:32px 28px 8px">
  <h1 style="margin:0 0 18px;font-size:24px;line-height:1.3;font-weight:800;color:#0a1630">${esc(title)}</h1>
  ${lines.map((l) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#33405a">${esc(l)}</p>`).join("")}
  ${button ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 10px"><tr><td style="background:#1b60b1;border-radius:10px">
    <a href="${esc(button.url)}" style="display:inline-block;padding:14px 26px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;font-family:${font}">${esc(button.label)} &rarr;</a></td></tr></table>
  <p style="margin:14px 0 0;font-size:12px;line-height:1.6;color:#6b7891">Button not working? Copy this link into your browser:<br><a href="${esc(button.url)}" style="color:#1b60b1;word-break:break-all">${esc(button.url)}</a></p>` : ""}
</td></tr>
<tr><td style="padding:24px 28px 28px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef4fb;border-radius:12px"><tr><td style="padding:16px 18px;font-size:12px;line-height:1.6;color:#33405a">
    <strong style="color:#0a1630">Need help?</strong> Write to <a href="mailto:${SITE_MAIL}" style="color:#1b60b1">${SITE_MAIL}</a> or call ${SITE_PHONE}.
  </td></tr></table>
</td></tr>
<tr><td style="background:#0a1630;padding:20px 28px;color:#9fb7d8;font-size:12px;line-height:1.6">
  <div style="color:#ffffff;font-weight:700;margin-bottom:4px">Sri Ramachandra Innovation Incubation Foundation</div>
  ${esc(SITE_ADDRESS)}<br>
  <div style="margin:10px 0 2px">
    ${[["Website", "/"], ["Programs", "/incubation"], ["Events", "/events"], ["Apply", "/apply"], ["Contact", "/contact"]].map(([l, h]) => `<a href="${esc(base + h)}" style="color:#ffffff;text-decoration:none;font-weight:600;margin-right:14px">${l}</a>`).join("")}
  </div>
  ${Object.keys(social).length ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:14px"><tr>${(Object.keys(SOCIAL_LABEL) as (keyof typeof SOCIAL_LABEL)[]).filter((k) => social[k]).map((k) => `<td style="padding-right:10px"><a href="${esc(social[k]!)}" title="SRIIF on ${SOCIAL_LABEL[k]}"><img src="${esc(`${base}/img/mail/${k}.png`)}" width="32" height="32" alt="${SOCIAL_LABEL[k]}" style="display:block;border:0"></a></td>`).join("")}</tr></table>` : ""}
  <div style="margin-top:10px;color:#6f86a8">If you did not expect this email, you can safely ignore it.</div>
</td></tr>
</table></td></tr></table></body></html>`;
}

export async function sendMail(to: string, subject: string, title: string, lines: string[], button?: { label: string; url: string }) {
  const t = tx();
  if (!t) throw new Error("Email is not configured on the server.");
  const text = [title, "", ...lines, ...(button ? ["", `${button.label}: ${button.url}`] : [])].join("\n");
  await t.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject, text, html: layout(title, lines, button, await socialLinks()) });
}
