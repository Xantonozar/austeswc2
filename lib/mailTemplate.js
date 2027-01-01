// Shared AUSTESWC email design — used by the mail API route (actual send)
// and the admin Mail page preview, so what ozar sees is what recipients get.
// Email-safe: table layout, inline styles only, no external CSS/JS.

const GREEN_DARK = '#14532d';
const GREEN = '#15803d';
const GREEN_TINT = '#eef6f0';
const PAGE_BG = '#e8f1ea';
const TEXT = '#26332a';
const MUTED = '#5f7163';
const BORDER = '#d7e5da';
const FONT = "Arial, Helvetica, sans-serif";

export function escapeHtml(text) {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function linkify(escaped) {
    return escaped.replace(/(https:\/\/[^\s<]+)/g, (url) => {
        const match = url.match(/^(.*?)([.,;:!?)]*)$/);
        const href = match[1];
        const tail = match[2] || '';
        return `<a href="${href}" target="_blank" style="color:${GREEN};text-decoration:underline;word-break:break-all;">${href}</a>${tail}`;
    });
}

function inlineHtml(line) {
    const bolded = escapeHtml(line).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    return linkify(bolded);
}

const URL_ONLY_RE = /^https:\/\/[^\s]+$/;

function buttonBlock(url) {
    const label = url.includes('m.me/') ? 'Join Messenger Group' : 'Open Link';
    const href = escapeHtml(url);
    return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 16px;">
  <tr><td align="center" bgcolor="${GREEN}" style="border-radius:10px;">
    <a href="${href}" target="_blank" style="display:inline-block;padding:11px 26px;font-family:${FONT};font-size:14px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:10px;">${label}</a>
  </td></tr>
  <tr><td style="padding-top:8px;font-family:${FONT};font-size:12px;line-height:1.5;color:${MUTED};">
    Or copy this link:<br><a href="${href}" target="_blank" style="color:${GREEN};text-decoration:underline;word-break:break-all;">${href}</a>
  </td></tr>
</table>`;
}

function bodyToHtml(body) {
    return body
        .trim()
        .split(/\n{2,}/)
        .map((para) => {
            const trimmed = para.trim();
            if (URL_ONLY_RE.test(trimmed)) return buttonBlock(trimmed);
            const lines = trimmed.split('\n').map((line) => {
                const t = line.trim();
                return URL_ONLY_RE.test(t) ? buttonBlock(t) : inlineHtml(line);
            });
            return `<p style="margin:0 0 14px;font-family:${FONT};font-size:14px;line-height:1.65;color:${TEXT};">${lines.join('<br>')}</p>`;
        })
        .join('\n');
}

export function buildEmailHtml(subject, body) {
    const safeSubject = escapeHtml(subject.trim());
    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:${PAGE_BG};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${PAGE_BG};">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid ${BORDER};border-radius:16px;overflow:hidden;">
      <tr><td style="height:6px;background-color:${GREEN};font-size:0;line-height:0;">&nbsp;</td></tr>
      <tr><td style="padding:22px 28px 18px;border-bottom:1px solid ${BORDER};">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">
          <tr>
            <td width="76" style="width:76px;padding-right:14px;vertical-align:middle;">
              <img src="https://austeswc.org/eswclogo.png" alt="AUST Environmental and Social Welfare Club logo" width="62" height="60" style="display:block;width:auto;height:60px;max-width:64px;object-fit:contain;border:0;">
            </td>
            <td style="vertical-align:middle;">
              <div style="font-family:${FONT};font-size:17px;font-weight:bold;line-height:1.3;color:${GREEN_DARK};">AUST Environmental and Social Welfare Club</div>
              <div style="font-family:${FONT};font-size:12px;font-weight:bold;letter-spacing:2px;color:${GREEN};padding-top:3px;">AUSTESWC</div>
            </td>
          </tr>
        </table>
      </td></tr>
      <tr><td style="padding:24px 28px 10px;">
        <h1 style="margin:0 0 16px;font-family:${FONT};font-size:17px;line-height:1.4;color:${GREEN_DARK};">${safeSubject}</h1>
        ${bodyToHtml(body)}
      </td></tr>
      <tr><td style="padding:18px 28px 22px;background-color:${GREEN_TINT};border-top:1px solid ${BORDER};">
        <div style="font-family:${FONT};font-size:12px;line-height:1.7;color:${MUTED};">
          <strong style="color:${GREEN_DARK};">AUST Environmental and Social Welfare Club (AUSTESWC)</strong><br>
          Ahsanullah University of Science and Technology (AUST)<br>
          141 &amp; 142, Love Road, Tejgaon Industrial Area, Dhaka-1208<br>
          <a href="mailto:austeswc@aust.edu" style="color:${GREEN};text-decoration:none;">austeswc@aust.edu</a> &middot; +880 2 8870422 &middot; <a href="https://austeswc.org" target="_blank" style="color:${GREEN};text-decoration:none;">austeswc.org</a><br>
          <a href="https://www.facebook.com/austeswc" target="_blank" style="color:${GREEN};text-decoration:none;">Facebook</a> &middot;
          <a href="https://twitter.com/austeswc" target="_blank" style="color:${GREEN};text-decoration:none;">Twitter</a> &middot;
          <a href="https://www.instagram.com/austeswc" target="_blank" style="color:${GREEN};text-decoration:none;">Instagram</a> &middot;
          <a href="https://www.linkedin.com/company/austeswc" target="_blank" style="color:${GREEN};text-decoration:none;">LinkedIn</a>
        </div>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

export function buildEmailText(body) {
    const clean = body.trim().replace(/\*\*([^*]+)\*\*/g, '$1');
    return `${clean}

--
AUST Environmental and Social Welfare Club (AUSTESWC)
Ahsanullah University of Science and Technology (AUST)
141 & 142, Love Road, Tejgaon Industrial Area, Dhaka-1208
austeswc@aust.edu | +880 2 8870422 | https://austeswc.org`;
}
