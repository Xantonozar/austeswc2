// Cheap routine extraction via the HF Space routine-service
// (OpenCV grid + RapidOCR + dictionary). Server-side only:
// ROUTINE_API_KEY must live in Vercel server env, never in browser code.

const HF_BASE = process.env.ROUTINE_SERVICE_URL || 'https://xantozar-routine-service.hf.space';

export function routineServiceConfigured() {
    return !!process.env.ROUTINE_API_KEY;
}

// Starts an extraction job on the HF service and returns its event id
// immediately (the extraction itself takes ~1-3 minutes).
export async function startRoutineExtraction(imageUrl) {
    if (!process.env.ROUTINE_API_KEY) {
        const err = new Error('ROUTINE_API_KEY is not set in server environment');
        err.code = 'ENV_MISSING';
        throw err;
    }
    const res = await fetch(`${HF_BASE}/gradio_api/call/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: [imageUrl, process.env.ROUTINE_API_KEY] }),
    });
    if (!res.ok) {
        throw new Error(`Routine service start failed (${res.status})`);
    }
    const data = await res.json().catch(() => ({}));
    if (!data.event_id) {
        throw new Error('Routine service did not return a job id');
    }
    return data.event_id;
}

// Polls a started job. Waits up to timeoutMs on the service stream;
// returns { done: false } if still extracting, or
// { done: true, result: { ok, busy, parsed, flagged, cells } }.
export async function pollRoutineExtraction(eventId, timeoutMs = 40000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(`${HF_BASE}/gradio_api/call/extract/${eventId}`, {
            signal: controller.signal,
        });
        if (!res.ok) {
            throw new Error(`Routine service poll failed (${res.status})`);
        }
        const text = await res.text();
        const line = text.split('\n').find(l => l.startsWith('data: ['));
        if (!line) {
            if (text.includes('event: error')) {
                throw new Error('Routine service reported an extraction error');
            }
            return { done: false };
        }
        const [json] = JSON.parse(line.slice(5));
        const result = typeof json === 'string' ? JSON.parse(json) : json;
        return { done: true, result };
    } catch (err) {
        if (err.name === 'AbortError') return { done: false };
        throw err;
    } finally {
        clearTimeout(timer);
    }
}

// Maps extracted cells to the slot shape the Routine page grid uses.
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
