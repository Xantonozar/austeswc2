import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import RoutineCollection from '@/models/RoutineCollection';

export const dynamic = 'force-dynamic';

const DEPARTMENTS = ['CSE', 'EEE', 'CE', 'ME', 'IPE', 'TE', 'Architecture', 'BBA'];
const YEAR_SEMESTERS = ['1-1', '1-2', '2-1', '2-2', '3-1', '3-2', '4-1', '4-2', '5-1', '5-2'];
const SECTIONS = ['A-1', 'A-2', 'B-1', 'B-2', 'C-1', 'C-2', 'D-1', 'D-2'];
const SEMESTER = 'Spring 2026';

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function POST(req) {
    try {
        const body = await req.json().catch(() => null);
        if (!body || typeof body !== 'object') {
            return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
        }

        const name = typeof body.name === 'string' ? body.name.trim() : '';
        const department = typeof body.department === 'string' ? body.department.trim() : '';
        const yearSemester = typeof body.yearSemester === 'string' ? body.yearSemester.trim() : '';
        const section = typeof body.section === 'string' ? body.section.trim() : '';
        const routineImageUrl = typeof body.routineImageUrl === 'string' ? body.routineImageUrl.trim() : '';
        const routinePublicId = typeof body.routinePublicId === 'string' ? body.routinePublicId.trim() : '';

        const fieldErrors = {};
        if (!name) fieldErrors.name = 'Name is required';
        else if (name.length > 100) fieldErrors.name = 'Name is too long';
        if (!DEPARTMENTS.includes(department)) fieldErrors.department = 'Select your department';
        if (!YEAR_SEMESTERS.includes(yearSemester)) fieldErrors.yearSemester = 'Select your year-semester';
        else if (department && department !== 'Architecture' && yearSemester.startsWith('5')) {
            fieldErrors.yearSemester = '5-1 / 5-2 is only for Architecture';
        }
        if (!SECTIONS.includes(section)) fieldErrors.section = 'Select your section / lab group';
        if (!routineImageUrl) fieldErrors.routine = 'Upload your routine image';
        else if (!routineImageUrl.startsWith('https://res.cloudinary.com/')) {
            fieldErrors.routine = 'Routine upload did not finish. Please upload again';
        }

        if (Object.keys(fieldErrors).length > 0) {
            return NextResponse.json(
                { error: 'Please fix the highlighted fields', fieldErrors },
                { status: 422 }
            );
        }

        await connectDB();

        const existing = await RoutineCollection.findOne({
            name: { $regex: `^${escapeRegex(name)}$`, $options: 'i' },
            department,
            yearSemester,
            section,
            semester: SEMESTER,
        }).lean();

        if (existing) {
            return NextResponse.json(
                { error: 'This routine was already submitted for this name, department, year-semester and section.' },
                { status: 409 }
            );
        }

        const record = await RoutineCollection.create({
            name,
            department,
            yearSemester,
            section,
            routineImageUrl,
            routinePublicId,
            semester: SEMESTER,
        });

        return NextResponse.json({ success: true, id: record._id }, { status: 201 });
    } catch (err) {
        console.error('CollectRoutine POST Error:', err);
        return NextResponse.json({ error: 'Failed to submit routine. Please try again' }, { status: 500 });
    }
}
