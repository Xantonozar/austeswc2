import { NextResponse } from 'next/server';
import { getAdminFromSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const MAX_RECIPIENTS = 50;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function escapeHtml(text) {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Escape first, then apply **bold**, linkify plain https URLs, and
// turn blank lines into paragraphs / single newlines into <br>.
function bodyToHtml(body) {
    const escaped = escapeHtml(body.trim());
    const bolded = escaped.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    const linked = bolded.replace(
        /(https:\/\/[^\s<]+)/g,
        (url) => {
            // Keep trailing punctuation / closing bold tag out of the href.
            const match = url.match(/^(.*?)([.,;:!?)]*)$/);
            const href = match[1];
            const tail = match[2] || '';
            return `<a href="${href}">${href}</a>${tail}`;
        }
    );
    return linked
        .split(/\n{2,}/)
        .map((para) => `<p style="margin:0 0 14px;">${para.replace(/\n/g, '<br>')}</p>`)
        .join('\n');
}

export async function POST(req) {
    try {
        const admin = await getAdminFromSession();
        if (!admin) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        if (!process.env.BREVO_API_KEY) {
            return NextResponse.json(
                { error: 'BREVO_API_KEY is not configured on the server. Email cannot be sent.' },
                { status: 500 }
            );
        }

        let payload;
        try {
            payload = await req.json();
        } catch {
            return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
        }

        const subject = typeof payload.subject === 'string' ? payload.subject.trim() : '';
        const body = typeof payload.body === 'string' ? payload.body.trim() : '';
        const rawRecipients = Array.isArray(payload.recipients) ? payload.recipients : [];

        if (!subject) {
            return NextResponse.json({ error: 'Subject is required.' }, { status: 400 });
        }
        if (!body) {
            return NextResponse.json({ error: 'Email body is required.' }, { status: 400 });
        }

        // Normalize, validate, dedupe.
        const seen = new Set();
        const recipients = [];
        const invalid = [];
        for (const entry of rawRecipients) {
            const email = typeof entry === 'string'
                ? entry.trim().toLowerCase()
                : (entry && typeof entry.email === 'string' ? entry.email.trim().toLowerCase() : '');
            if (!email) continue;
            if (!EMAIL_RE.test(email)) {
                invalid.push(email);
                continue;
            }
            if (seen.has(email)) continue;
            seen.add(email);
            const name = entry && typeof entry === 'object' && typeof entry.name === 'string'
                ? entry.name.trim()
                : '';
            recipients.push(name ? { email, name } : { email });
        }

        if (invalid.length > 0) {
            return NextResponse.json(
                { error: `Invalid email address(es): ${invalid.join(', ')}` },
                { status: 400 }
            );
        }
        if (recipients.length === 0) {
            return NextResponse.json({ error: 'At least one recipient is required.' }, { status: 400 });
        }
        if (recipients.length > MAX_RECIPIENTS) {
            return NextResponse.json(
                { error: `Too many recipients: ${recipients.length}. Maximum ${MAX_RECIPIENTS} per send.` },
                { status: 400 }
            );
        }

        const sender = {
            name: process.env.BREVO_SENDER_NAME || 'AUSTESWC',
            email: process.env.BREVO_SENDER_EMAIL || 'zadidsalman@gmail.com',
        };
        const htmlContent = `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#1a2e1a;max-width:600px;margin:0 auto;padding:20px;">${bodyToHtml(body)}</div>`;

        // One individual email per recipient so applicants never see each other.
        const results = [];
        for (const recipient of recipients) {
            try {
                const response = await fetch('https://api.brevo.com/v3/smtp/email', {
                    method: 'POST',
                    headers: {
                        accept: 'application/json',
                        'api-key': process.env.BREVO_API_KEY,
                        'content-type': 'application/json',
                    },
                    body: JSON.stringify({ sender, to: [recipient], subject, htmlContent }),
                });
                if (!response.ok) {
                    const detail = await response.text().catch(() => '');
                    console.error('Brevo mail API error:', response.status, detail.slice(0, 300));
                    results.push({ email: recipient.email, ok: false, error: `Brevo HTTP ${response.status}` });
                } else {
                    results.push({ email: recipient.email, ok: true });
                }
            } catch (err) {
                console.error('Brevo mail send failed:', err.message);
                results.push({ email: recipient.email, ok: false, error: err.message });
            }
        }

        const sent = results.filter((r) => r.ok).length;
        return NextResponse.json({
            result: sent === results.length ? 'success' : 'partial',
            total: results.length,
            sent,
            failed: results.length - sent,
            results,
        });
    } catch (err) {
        console.error('Admin mail route error:', err.message);
        return NextResponse.json({ error: 'Failed to send email.' }, { status: 500 });
    }
}
