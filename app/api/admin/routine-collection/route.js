import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import RoutineCollection from '@/models/RoutineCollection';
import { getAdminFromSession } from '@/lib/auth';
import {
    startRoutineExtraction,
    pollRoutineExtraction,
    cellsToSlots,
    normalizeCells,
    routineServiceConfigured,
} from '@/lib/routineExtract';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function isAuthenticated() {
    return !!(await getAdminFromSession());
}

function unauthorized() {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}

const LIST_FIELDS = 'name department yearSemester section routineImageUrl semester cells slots parsed flagged extractionStatus extractionError cachedFrom extractedAt approvedAt createdAt';

export async function GET() {
    try {
        if (!await isAuthenticated()) return unauthorized();
        await connectDB();
        const records = await RoutineCollection.find({}, LIST_FIELDS)
            .sort({ createdAt: -1 }).lean();
        const response = NextResponse.json({ records, routineServiceConfigured: routineServiceConfigured() });
        response.headers.set('Cache-Control', 'no-store, max-age=0');
        return response;
    } catch (error) {
        console.error('RoutineCollection GET Error:', error.message);
        return NextResponse.json({ error: 'Failed to fetch records' }, { status: 500 });
    }
}

async function saveExtraction(record, cells, parsed, flagged, cachedFrom = '') {
    const normalized = normalizeCells(cells);
    record.cells = normalized;
    record.slots = cellsToSlots(normalized);
    record.parsed = parsed;
    record.flagged = flagged;
    record.extractionStatus = flagged > 0 ? 'pending_review' : 'approved';
    record.extractionEventId = '';
    record.extractionError = '';
    record.cachedFrom = cachedFrom;
    record.extractedAt = new Date();
    record.approvedAt = record.extractionStatus === 'approved' ? new Date() : null;
    await record.save();
    return {
        status: record.extractionStatus,
        parsed,
        flagged,
        slots: record.slots.length,
    };
}

// POST actions: start | poll | approve  (HF cheap extraction, new data only)
export async function POST(req) {
    try {
        if (!await isAuthenticated()) return unauthorized();
        await connectDB();
        const body = await req.json().catch(() => ({}));
        const { action, id } = body;
        if (!['start', 'poll', 'approve'].includes(action) || !id) {
            return NextResponse.json({ error: 'action and id are required' }, { status: 400 });
        }

        const record = await RoutineCollection.findById(id);
        if (!record) {
            return NextResponse.json({ error: 'Record not found' }, { status: 404 });
        }

        if (action === 'approve') {
            const cells = normalizeCells(
                Array.isArray(body.cells) && body.cells.length ? body.cells : record.cells
            );
            record.cells = cells;
            record.slots = cellsToSlots(cells);
            record.flagged = 0;
            record.extractionStatus = 'approved';
            record.approvedAt = new Date();
            await record.save();
            return NextResponse.json({ success: true, status: 'approved', slots: record.slots.length });
        }

        if (action === 'start') {
            if (!record.routineImageUrl) {
                return NextResponse.json({ error: 'No routine image for this record' }, { status: 400 });
            }
            // Unique section routine extracted once, then cached.
            if (!body.force) {
                const cached = await RoutineCollection.findOne({
                    _id: { $ne: record._id },
                    department: record.department,
                    yearSemester: record.yearSemester,
                    section: record.section,
                    semester: record.semester || 'Spring 2026',
                    'cells.0': { $exists: true },
                }).lean();
                if (cached) {
                    const saved = await saveExtraction(record, cached.cells, cached.parsed, cached.flagged, String(cached._id));
                    return NextResponse.json({ success: true, cached: true, ...saved });
                }
            }
            let eventId;
            try {
                eventId = await startRoutineExtraction(record.routineImageUrl);
            } catch (err) {
                if (err.code === 'ENV_MISSING') {
                    return NextResponse.json(
                        { error: 'ROUTINE_API_KEY is not set in Vercel server env. Add it, redeploy, then extract.' },
                        { status: 503 }
                    );
                }
                console.error('RoutineCollection start failed:', err.message);
                return NextResponse.json({ error: 'Could not start extraction. Please try again' }, { status: 502 });
            }
            record.extractionStatus = 'extracting';
            record.extractionEventId = eventId;
            record.extractionStartedAt = new Date();
            record.extractionError = '';
            await record.save();
            return NextResponse.json({ success: true, status: 'extracting' });
        }

        // action === 'poll'
        if (record.extractionStatus !== 'extracting' || !record.extractionEventId) {
            return NextResponse.json({ success: true, status: record.extractionStatus || 'none' });
        }
        let outcome;
        try {
            outcome = await pollRoutineExtraction(record.extractionEventId, 40000);
        } catch (err) {
            console.error('RoutineCollection poll failed:', err.message);
            record.extractionStatus = 'failed';
            record.extractionError = 'Extraction service error. Please re-extract.';
            record.extractionEventId = '';
            await record.save();
            return NextResponse.json({ success: false, status: 'failed', error: record.extractionError });
        }
        if (!outcome.done) {
            return NextResponse.json({ success: true, status: 'extracting' });
        }
        const result = outcome.result || {};
        if (!result.ok) {
            record.extractionStatus = 'failed';
            record.extractionError = result.busy
                ? 'Routine service is busy. Please try again in a minute.'
                : 'Extraction could not read this routine image. Check the image and re-extract.';
            record.extractionEventId = '';
            await record.save();
            return NextResponse.json({ success: false, status: 'failed', error: record.extractionError });
        }
        const cells = normalizeCells(result.cells || []);
        const flagged = typeof result.flagged === 'number'
            ? result.flagged
            : cells.filter(c => c.flags.length > 0).length;
        const parsed = typeof result.parsed === 'number' ? result.parsed : cells.length;
        const saved = await saveExtraction(record, cells, parsed, flagged);
        return NextResponse.json({ success: true, ...saved });
    } catch (error) {
        console.error('RoutineCollection POST Error:', error.message);
        return NextResponse.json({ error: 'Failed to process extraction' }, { status: 500 });
    }
}

export async function DELETE(req) {
    try {
        if (!await isAuthenticated()) return unauthorized();
        const { searchParams } = new URL(req.url);
        const id = searchParams.get('id');
        if (!id) {
            return NextResponse.json({ error: 'Record ID required' }, { status: 400 });
        }
        await connectDB();
        const deleted = await RoutineCollection.findByIdAndDelete(id);
        if (!deleted) {
            return NextResponse.json({ error: 'Record not found' }, { status: 404 });
        }
        return NextResponse.json({ success: true, message: 'Record deleted' });
    } catch (error) {
        console.error('RoutineCollection DELETE Error:', error.message);
        return NextResponse.json({ error: 'Failed to delete record' }, { status: 500 });
    }
}
