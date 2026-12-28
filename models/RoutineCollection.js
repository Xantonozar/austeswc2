import mongoose from 'mongoose';

const RoutineSlotSchema = new mongoose.Schema({
    day: { type: String, required: true },
    time: { type: String, required: true },
    course: { type: String, default: '' },
    courseTitle: { type: String, default: '' },
    teacher: { type: String, default: '' },
    section: { type: String, default: '' },
}, { _id: false });

const RoutineCellSchema = new mongoose.Schema({
    day: { type: String, default: '' },
    start: { type: String, default: '' },
    end: { type: String, default: '' },
    span: { type: Number, default: 1 },
    subRow: { type: Number, default: 0 },
    course: { type: String, default: '' },
    subgroup: { type: String, default: '' },
    flags: { type: [String], default: [] },
}, { _id: false });

const RoutineCollectionSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Name is required'],
        trim: true,
        maxlength: 100,
    },
    department: {
        type: String,
        required: [true, 'Department is required'],
        enum: ['CSE', 'EEE', 'CE', 'ME', 'IPE', 'TE', 'Architecture', 'BBA'],
    },
    yearSemester: {
        type: String,
        required: [true, 'Year-semester is required'],
        enum: ['1-1', '1-2', '2-1', '2-2', '3-1', '3-2', '4-1', '4-2', '5-1', '5-2'],
    },
    section: {
        type: String,
        // BBA has no section / lab group; required for every other department.
        required: function () { return this.department !== 'BBA'; },
        default: '',
        enum: ['', 'A-1', 'A-2', 'B-1', 'B-2', 'C-1', 'C-2', 'D-1', 'D-2'],
    },
    routineImageUrl: {
        type: String,
        required: [true, 'Routine image is required'],
    },
    routinePublicId: {
        type: String,
        default: '',
    },
    semester: {
        type: String,
        default: 'Spring 2026',
    },
    source: {
        type: String,
        default: 'collect',
    },
    cells: [RoutineCellSchema],
    slots: [RoutineSlotSchema],
    parsed: { type: Number, default: 0 },
    flagged: { type: Number, default: 0 },
    // none | extracting | pending_review | approved | failed
    extractionStatus: { type: String, default: 'none' },
    extractionEventId: { type: String, default: '' },
    extractionStartedAt: { type: Date, default: null },
    extractionError: { type: String, default: '' },
    cachedFrom: { type: String, default: '' },
    extractedAt: {
        type: Date,
        default: null,
    },
    approvedAt: {
        type: Date,
        default: null,
    },
    createdAt: {
        type: Date,
        default: Date.now,
    },
});

if (process.env.NODE_ENV === 'development') {
    delete mongoose.models.RoutineCollection;
}

const RoutineCollection = mongoose.models.RoutineCollection || mongoose.model('RoutineCollection', RoutineCollectionSchema);
export default RoutineCollection;
