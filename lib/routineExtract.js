// Cheap routine extraction via the routine-service
// (OpenCV grid + RapidOCR + dictionary). Server-side only:
// ROUTINE_API_KEY must live in Vercel server env, never in browser code.
//
// Engine: Render service async jobs (POST /extract -> jobId,
// GET /jobs/{id} poll). Chosen over the HF Space stream for the website
// because HF's SSE stream must stay open 1-3 min, which exceeds Vercel
// function limits, and abort/reconnect did not complete in testing
// (2026-12-28). Render jobs poll cleanly in short requests.
// Override with ROUTINE_SERVICE_URL if the service moves.

const SERVICE_BASE = process.env.ROUTINE_SERVICE_URL || 'https://routine-service-5tdk.onrender.com';

export function routineServiceConfigured() {
    return !!process.env.ROUTINE_API_KEY;
}

// Starts an extraction job and returns its job id immediately
// (the extraction itself takes ~1-5 minutes; free tier may cold-start).
export async function startRoutineExtraction(imageUrl) {
    if (!process.env.ROUTINE_API_KEY) {
        const err = new Error('ROUTINE_API_KEY is not set in server environment');
        err.code = 'ENV_MISSING';
        throw err;
    }
    const res = await fetch(`${SERVICE_BASE}/extract`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-API-Key': process.env.ROUTINE_API_KEY,
        },
        body: JSON.stringify({ imageUrl }),
    });
    if (!res.ok) {
        throw new Error(`Routine service start failed (${res.status})`);
    }
    const data = await res.json().catch(() => ({}));
    const jobId = data.jobId || data.id;
    if (!jobId) {
        throw new Error('Routine service did not return a job id');
    }
    return jobId;
}

// Polls a started job in one short request.
// Returns { done: false } while queued/running, or
// { done: true, result: { ok, busy, parsed, flagged, cells } }.
export async function pollRoutineExtraction(jobId) {
    const res = await fetch(`${SERVICE_BASE}/jobs/${jobId}`, {
        headers: { 'X-API-Key': process.env.ROUTINE_API_KEY },
    });
    if (!res.ok) {
        throw new Error(`Routine service poll failed (${res.status})`);
    }
    const data = await res.json().catch(() => ({}));
    const status = (data.status || '').toLowerCase();
    if (['queued', 'running', 'pending', 'processing'].includes(status)) {
        return { done: false };
    }
    const result = data.result || data;
    if (['failed', 'error'].includes(status)) {
        return { done: true, result: { ok: false, error: data.error || result.error || '' } };
    }
    return { done: true, result };
}

// Maps extracted cells to the slot shape the admin grid uses.
export function cellsToSlots(cells = []) {
    return cells
        .filter(c => c && c.day && c.course)
        .map(c => ({
            day: c.day,
            time: c.start && c.end ? `${c.start}-${c.end}` : (c.start || ''),
            course: c.course,
            courseTitle: '',
            teacher: '',
            section: c.subgroup || '',
        }));
}

export function normalizeCells(cells = []) {
    return cells.map(c => ({
        day: c.day || '',
        start: c.start || '',
        end: c.end || '',
        span: c.span || 1,
        subRow: c.subRow || 0,
        course: c.course || '',
        subgroup: c.subgroup || '',
        flags: Array.isArray(c.flags) ? c.flags : [],
    }));
}
