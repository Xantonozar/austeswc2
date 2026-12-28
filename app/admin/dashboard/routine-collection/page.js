'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
    ArrowLeft, Search, RefreshCw, Trash2, X, Loader2,
    Calendar, ExternalLink, Zap, Check, AlertTriangle, Clock
} from 'lucide-react';
import toast, { Toaster } from 'react-hot-toast';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
const TIME_SLOTS = [
    '8:00-8:50', '8:50-9:40', '9:40-10:30', '10:30-11:20',
    '11:20-12:10', '12:10-13:00', '13:00-13:50', '13:50-14:40',
    '14:40-15:30', '15:30-16:20', '16:20-17:10', '17:10-18:00',
];

const STATUS_LABEL = {
    none: ['Not extracted', 'bg-slate-100 text-slate-600'],
    extracting: ['Extracting...', 'bg-blue-50 text-blue-700'],
    pending_review: ['Needs review', 'bg-amber-50 text-amber-700'],
    approved: ['Approved', 'bg-emerald-50 text-emerald-700'],
    failed: ['Failed', 'bg-red-50 text-red-700'],
};

export default function RoutineCollectionAdmin() {
    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [deleteId, setDeleteId] = useState(null);
    const [fullscreenImage, setFullscreenImage] = useState(null);
    const [extractingIds, setExtractingIds] = useState(new Set());
    const [bulkRunning, setBulkRunning] = useState(false);
    const [bulkProgress, setBulkProgress] = useState('');
    const [reviewId, setReviewId] = useState(null);
    const [reviewCells, setReviewCells] = useState([]);
    const [serviceConfigured, setServiceConfigured] = useState(true);
    const router = useRouter();

    const fetchRecords = async () => {
        try {
            const res = await fetch('/api/admin/routine-collection');
            if (res.status === 401) {
                toast.error('Please login first');
                router.push('/admin/login');
                return;
            }
            const data = await res.json();
            setRecords(data.records || []);
            setServiceConfigured(data.routineServiceConfigured !== false);
        } catch {
            toast.error('Failed to fetch records');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchRecords(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const postAction = async (payload) => {
        const res = await fetch('/api/admin/routine-collection', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Request failed');
        return data;
    };

    // Start extraction, then poll until done (service takes ~1-3 min).
    const extractOne = async (record, { force = false } = {}) => {
        setExtractingIds(prev => new Set(prev).add(record._id));
        try {
            let data = await postAction({ action: 'start', id: record._id, force });
            if (data.cached) {
                toast.success(`Used cached ${[record.department, record.yearSemester, record.section].filter(Boolean).join(' ')} routine for ${record.name}`);
                await fetchRecords();
                return data;
            }
            const deadline = Date.now() + 12 * 60 * 1000;
            while (Date.now() < deadline) {
                data = await postAction({ action: 'poll', id: record._id });
                if (data.status === 'extracting') {
                    await new Promise(r => setTimeout(r, 8000));
                    continue;
                }
                if (data.status === 'failed') throw new Error(data.error || 'Extraction failed');
                toast.success(
                    data.status === 'pending_review'
                        ? `${record.name}: extracted with ${data.flagged} flagged cell(s) — review needed`
                        : `${record.name}: extracted ${data.parsed} classes, approved`
                );
                await fetchRecords();
                return data;
            }
            throw new Error('Extraction is taking too long. Refresh later to check status.');
        } finally {
            setExtractingIds(prev => {
                const next = new Set(prev);
                next.delete(record._id);
                return next;
            });
        }
    };

    const handleExtract = async (record, force = false) => {
        const toastId = toast.loading(`Extracting routine for ${record.name}... (1-3 min)`);
        try {
            await extractOne(record, { force });
            toast.dismiss(toastId);
        } catch (err) {
            toast.error(err.message, { id: toastId, duration: 6000 });
            await fetchRecords();
        }
    };

    const handleBulk = async () => {
        const queue = records.filter(r => ['none', 'failed'].includes(r.extractionStatus || 'none'));
        if (!queue.length) return;
        setBulkRunning(true);
        let ok = 0, failed = 0;
        for (let i = 0; i < queue.length; i++) {
            setBulkProgress(`Extracting ${i + 1}/${queue.length}: ${queue[i].name}`);
            try {
                await extractOne(queue[i]);
                ok++;
            } catch {
                failed++;
            }
        }
        setBulkProgress('');
        setBulkRunning(false);
        toast.success(`Bulk extraction done: ${ok} ok, ${failed} failed`);
        await fetchRecords();
    };

    const openReview = (record) => {
        setReviewId(record._id);
        setReviewCells((record.cells || []).map(c => ({ ...c })));
    };

    const handleApprove = async () => {
        const toastId = toast.loading('Approving...');
        try {
            await postAction({ action: 'approve', id: reviewId, cells: reviewCells });
            toast.success('Routine approved', { id: toastId });
            setReviewId(null);
            await fetchRecords();
        } catch (err) {
            toast.error(err.message, { id: toastId });
        }
    };

    const handleDelete = async () => {
        if (!deleteId) return;
        const original = [...records];
        setRecords(prev => prev.filter(r => r._id !== deleteId));
        setDeleteId(null);
        const toastId = toast.loading('Deleting...');
        try {
            const res = await fetch(`/api/admin/routine-collection?id=${deleteId}`, { method: 'DELETE' });
            if (!res.ok) throw new Error('Delete failed');
            toast.success('Record deleted', { id: toastId });
        } catch {
            setRecords(original);
            toast.error('Delete failed', { id: toastId });
        }
    };

    const filtered = records.filter(r => {
        const q = searchTerm.toLowerCase();
        return !q ||
            r.name?.toLowerCase().includes(q) ||
            r.department?.toLowerCase().includes(q) ||
            r.yearSemester?.toLowerCase().includes(q) ||
            r.section?.toLowerCase().includes(q);
    });

    const unextractedCount = records.filter(r => ['none', 'failed'].includes(r.extractionStatus || 'none')).length;
    const approved = records.filter(r => r.extractionStatus === 'approved');

    // Best meeting times from approved Spring 2026 routines only.
    const busyCount = {};
    for (const day of DAYS) for (const slot of TIME_SLOTS) busyCount[`${day}|${slot}`] = 0;
    for (const r of approved) {
        const seen = new Set();
        for (const s of r.slots || []) {
            const day = DAYS.find(d => d.toLowerCase() === (s.day || '').toLowerCase());
            const slot = TIME_SLOTS.find(t => s.time === t || (s.time || '').startsWith(t.split('-')[0] + '-'));
            if (day && slot) seen.add(`${day}|${slot}`);
        }
        for (const k of seen) busyCount[k]++;
    }
    const meetingRanking = Object.entries(busyCount)
        .map(([k, busy]) => {
            const [day, slot] = k.split('|');
            return { day, slot, busy, free: approved.length - busy };
        })
        .sort((a, b) => a.busy - b.busy || DAYS.indexOf(a.day) - DAYS.indexOf(b.day))
        .slice(0, 8);

    const reviewRecord = records.find(r => r._id === reviewId);

    return (
        <div className="min-h-screen bg-[#F8FAFC] font-sans">
            <Toaster position="top-center" />
            <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
                <Link href="/admin/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-900 mb-4">
                    <ArrowLeft className="w-4 h-4" /> Dashboard
                </Link>

                <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                            <Calendar className="w-6 h-6 text-emerald-600" /> Routine Collection
                            <span className="text-xs font-black uppercase bg-emerald-50 text-emerald-700 border border-emerald-100 px-2.5 py-1 rounded-full">Spring 2026</span>
                        </h1>
                        <p className="text-sm text-slate-500 mt-1">
                            New submissions from /collect-routine — {records.length} total, {approved.length} approved.
                            Kept separate from Data Collection.
                        </p>
                    </div>
                    <div className="flex gap-2">
                        <button
                            onClick={handleBulk}
                            disabled={bulkRunning || unextractedCount === 0}
                            className="inline-flex items-center gap-2 bg-blue-600 text-white font-semibold text-sm px-4 py-2.5 rounded-xl hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                            {bulkRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                            Extract All ({unextractedCount})
                        </button>
                        <button
                            onClick={fetchRecords}
                            className="inline-flex items-center gap-2 bg-white border border-slate-200 text-slate-700 font-semibold text-sm px-4 py-2.5 rounded-xl hover:border-slate-300 transition-colors"
                        >
                            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
                        </button>
                    </div>
                </div>

                {!serviceConfigured && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800 mb-4">
                        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                        <span>Extraction is not configured yet: ROUTINE_API_KEY is missing from Vercel server env. Add it and redeploy to enable Extract.</span>
                    </div>
                )}
                {bulkProgress && (
                    <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-800 mb-4">
                        {bulkProgress} — one at a time, each takes 1-3 min.
                    </div>
                )}

                <div className="relative mb-4">
                    <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                    <input
                        type="text" value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
                        placeholder="Search name, department, year-semester, section..."
                        className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-200 bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                    />
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden mb-6">
                    {loading ? (
                        <div className="flex items-center justify-center gap-2 py-16 text-slate-500 font-semibold">
                            <Loader2 className="w-5 h-5 animate-spin" /> Loading...
                        </div>
                    ) : filtered.length === 0 ? (
                        <p className="text-center text-slate-500 font-semibold py-16">
                            {records.length === 0 ? 'No routines submitted yet.' : 'No records match your search.'}
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="text-left text-xs uppercase tracking-wider text-slate-400 border-b border-slate-100">
                                        <th className="px-4 py-3 font-bold">Routine</th>
                                        <th className="px-4 py-3 font-bold">Name</th>
                                        <th className="px-4 py-3 font-bold">Department</th>
                                        <th className="px-4 py-3 font-bold">Year-Sem</th>
                                        <th className="px-4 py-3 font-bold">Section</th>
                                        <th className="px-4 py-3 font-bold">Status</th>
                                        <th className="px-4 py-3 font-bold">Submitted</th>
                                        <th className="px-4 py-3 font-bold text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filtered.map(r => {
                                        const status = extractingIds.has(r._id) ? 'extracting' : (r.extractionStatus || 'none');
                                        const [label, cls] = STATUS_LABEL[status] || STATUS_LABEL.none;
                                        return (
                                            <tr key={r._id} className="border-b border-slate-50 hover:bg-slate-50">
                                                <td className="px-4 py-3">
                                                    <button type="button" onClick={() => setFullscreenImage(r.routineImageUrl)} title="View full routine">
                                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                                        <img src={r.routineImageUrl} alt={`${r.name} routine`} className="w-16 h-12 object-cover rounded-lg border border-slate-200" />
                                                    </button>
                                                </td>
                                                <td className="px-4 py-3 font-semibold text-slate-900">{r.name}</td>
                                                <td className="px-4 py-3 text-slate-600">{r.department}</td>
                                                <td className="px-4 py-3 text-slate-600">{r.yearSemester}</td>
                                                <td className="px-4 py-3 text-slate-600">{r.section || '—'}</td>
                                                <td className="px-4 py-3">
                                                    <span className={`text-[10px] font-black uppercase px-2 py-1 rounded-full ${cls}`}>{label}</span>
                                                    {r.extractionStatus === 'approved' && (
                                                        <span className="block text-[10px] text-slate-400 mt-1">
                                                            {r.parsed} classes{r.cachedFrom ? ' · cached section' : ''}
                                                        </span>
                                                    )}
                                                    {r.extractionStatus === 'pending_review' && (
                                                        <span className="block text-[10px] text-amber-600 mt-1">{r.flagged} flagged</span>
                                                    )}
                                                    {r.extractionStatus === 'failed' && r.extractionError && (
                                                        <span className="block text-[10px] text-red-500 mt-1 max-w-[180px]">{r.extractionError}</span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                                                    {r.createdAt ? new Date(r.createdAt).toLocaleString() : '-'}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="flex items-center justify-end gap-1.5">
                                                        {r.extractionStatus === 'pending_review' && (
                                                            <button
                                                                type="button" onClick={() => openReview(r)}
                                                                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white bg-amber-600 hover:bg-amber-700 transition-colors"
                                                            >
                                                                Review
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() => handleExtract(r, r.extractionStatus === 'approved' || r.extractionStatus === 'pending_review')}
                                                            disabled={extractingIds.has(r._id) || bulkRunning}
                                                            title={r.cells?.length ? 'Re-extract' : 'Extract'}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 transition-colors"
                                                        >
                                                            {extractingIds.has(r._id)
                                                                ? <Loader2 className="w-3 h-3 animate-spin" />
                                                                : <Zap className="w-3 h-3" />}
                                                            {r.cells?.length ? 'Re-extract' : 'Extract'}
                                                        </button>
                                                        <a href={r.routineImageUrl} target="_blank" rel="noreferrer" title="Open full image"
                                                            className="p-2 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 transition-colors">
                                                            <ExternalLink className="w-4 h-4" />
                                                        </a>
                                                        <button type="button" onClick={() => setDeleteId(r._id)} title="Delete record"
                                                            className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors">
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {approved.length > 0 && (
                    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
                        <h2 className="font-bold text-slate-900 flex items-center gap-2 mb-1">
                            <Clock className="w-5 h-5 text-emerald-600" /> Best Meeting Times
                        </h2>
                        <p className="text-xs text-slate-500 mb-4">
                            From {approved.length} approved Spring 2026 routine(s) only — fewest people in class first.
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            {meetingRanking.map(m => (
                                <div key={`${m.day}|${m.slot}`} className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5">
                                    <p className="text-sm font-bold text-slate-800">{m.day.slice(0, 3)} {m.slot}</p>
                                    <p className="text-[11px] font-semibold text-emerald-600">{m.free}/{approved.length} free</p>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {reviewRecord && (
                <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full max-h-[85vh] overflow-auto p-6">
                        <div className="flex items-start justify-between mb-1">
                            <h2 className="text-lg font-bold text-slate-900">Review flagged cells — {reviewRecord.name}</h2>
                            <button type="button" aria-label="Close" onClick={() => setReviewId(null)} className="text-slate-400 hover:text-slate-700">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <p className="text-xs text-slate-500 mb-4">
                            {[reviewRecord.department, reviewRecord.yearSemester, reviewRecord.section].filter(Boolean).join(' · ')}.
                            Fix flagged course codes, then approve. Flagged cells do not count until approved.
                        </p>
                        <table className="w-full text-xs mb-5">
                            <thead>
                                <tr className="text-left text-slate-400 border-b border-slate-100">
                                    <th className="py-2 font-bold">Day</th>
                                    <th className="py-2 font-bold">Time</th>
                                    <th className="py-2 font-bold">Course</th>
                                    <th className="py-2 font-bold">Subgroup</th>
                                    <th className="py-2 font-bold">Flags</th>
                                </tr>
                            </thead>
                            <tbody>
                                {reviewCells.map((c, i) => (
                                    <tr key={i} className={`border-b border-slate-50 ${c.flags?.length ? 'bg-amber-50/60' : ''}`}>
                                        <td className="py-2 font-medium text-slate-700">{c.day}</td>
                                        <td className="py-2 font-mono text-slate-600">{c.start}-{c.end}</td>
                                        <td className="py-2">
                                            <input
                                                value={c.course}
                                                onChange={e => setReviewCells(prev => prev.map((x, j) => j === i ? { ...x, course: e.target.value } : x))}
                                                className="w-28 px-2 py-1 rounded-lg border border-slate-200 font-bold text-slate-800 outline-none focus:border-emerald-500"
                                            />
                                        </td>
                                        <td className="py-2">
                                            <input
                                                value={c.subgroup}
                                                onChange={e => setReviewCells(prev => prev.map((x, j) => j === i ? { ...x, subgroup: e.target.value } : x))}
                                                className="w-16 px-2 py-1 rounded-lg border border-slate-200 text-slate-700 outline-none focus:border-emerald-500"
                                            />
                                        </td>
                                        <td className="py-2 text-amber-700 font-semibold">{(c.flags || []).join(', ')}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <div className="flex gap-3">
                            <button onClick={() => setReviewId(null)}
                                className="flex-1 py-3 rounded-xl border border-slate-200 font-bold text-slate-700 hover:bg-slate-50">
                                Cancel
                            </button>
                            <button onClick={handleApprove}
                                className="flex-1 py-3 rounded-xl bg-emerald-600 font-bold text-white hover:bg-emerald-700 inline-flex items-center justify-center gap-2">
                                <Check className="w-4 h-4" /> Approve routine
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {fullscreenImage && (
                <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setFullscreenImage(null)}>
                    <button type="button" aria-label="Close" className="absolute top-4 right-4 bg-white/90 text-slate-700 p-2 rounded-full" onClick={() => setFullscreenImage(null)}>
                        <X className="w-5 h-5" />
                    </button>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={fullscreenImage} alt="Routine full view" className="max-w-full max-h-full object-contain rounded-xl" onClick={e => e.stopPropagation()} />
                </div>
            )}

            {deleteId && (
                <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl p-6 max-w-sm w-full text-center shadow-xl">
                        <h2 className="text-lg font-bold text-slate-900 mb-2">Delete this record?</h2>
                        <p className="text-sm text-slate-500 mb-6">This routine submission will be removed permanently.</p>
                        <div className="flex gap-3">
                            <button onClick={() => setDeleteId(null)} className="flex-1 py-3 rounded-xl border border-slate-200 font-bold text-slate-700 hover:bg-slate-50">Cancel</button>
                            <button onClick={handleDelete} className="flex-1 py-3 rounded-xl bg-red-600 font-bold text-white hover:bg-red-700">Delete</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
