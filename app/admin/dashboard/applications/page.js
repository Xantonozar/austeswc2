"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
    ChevronLeft, Loader2, CheckCircle, XCircle, Trash2,
    ImageIcon, ExternalLink, Users, Clock, ThumbsUp, ThumbsDown,
    X, Phone, Mail, Hash, BookOpen, Layers, Facebook,
    Star, Search, Filter, Eye, Calendar, LayoutGrid, Download, Droplet
} from "lucide-react";
import Link from "next/link";
import toast, { Toaster } from "react-hot-toast";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";
import SemesterTabs, { getSemesterFromDate, getSemestersFromItems } from "@/components/dashboard/SemesterTabs";

const currentSemester = getSemesterFromDate(new Date());

/* ─── Status & Role helpers ───────────────────── */
const STATUS_META = {
    Pending:  { bg: "bg-amber-50",   text: "text-amber-600",  border: "border-amber-200",  dot: "bg-amber-400" },
    Accepted: { bg: "bg-emerald-50", text: "text-emerald-600",border: "border-emerald-200",dot: "bg-emerald-500" },
    Rejected: { bg: "bg-rose-50",    text: "text-rose-600",   border: "border-rose-200",   dot: "bg-rose-500"  },
};
const ROLE_META = {
    "Batch Ambassador": { bg: "bg-indigo-50",  text: "text-indigo-700",  border: "border-indigo-100" },
    "Junior Executive": { bg: "bg-sky-50",     text: "text-sky-700",     border: "border-sky-100"    },
    "Sub Executive":    { bg: "bg-violet-50",  text: "text-violet-700",  border: "border-violet-100" },
};

// "Poster Design, Other: Drone videography" — appends the free-text Other skill
function formatBaSkills(app) {
    const otherText = app.otherSkills?.trim();
    const parts = (app.skills || []).map(s => (s === "Other" && otherText ? `Other: ${otherText}` : s));
    if (otherText && !(app.skills || []).includes("Other")) parts.push(`Other: ${otherText}`);
    return parts.join(", ");
}

// Face-aware Cloudinary crop for thumbnails; falls back to the original URL
// for non-Cloudinary links or URLs that already carry a transformation.
function cloudinaryFaceCrop(url, width, height) {
    try {
        const u = new URL(url);
        if (u.hostname !== "res.cloudinary.com") return url;
        const parts = u.pathname.split("/");
        const idx = parts.indexOf("upload");
        if (idx === -1 || parts[idx - 1] !== "image") return url;
        const next = parts[idx + 1] || "";
        if (next && !/^v\d+$/.test(next) && (next.includes("_") || next.includes(","))) return url;
        parts.splice(idx + 1, 0, `c_fill,g_face,w_${width},h_${height}`);
        u.pathname = parts.join("/");
        return u.toString();
    } catch {
        return url;
    }
}

function formatAppliedDate(value, includeTime = false) {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString("en-GB", {
        day: "2-digit", month: "short", year: "numeric",
        ...(includeTime ? { hour: "numeric", minute: "2-digit" } : {}),
    });
}

// Table thumbnail with initial-letter fallback if the photo fails to load.
function ApplicantPhoto({ app }) {
    const [failed, setFailed] = useState(false);
    if (!app.imageUrl || failed) {
        return (
            <div className="w-14 h-[4.5rem] rounded-xl bg-gradient-to-br from-indigo-100 to-violet-100 border-2 border-white shadow-md flex items-center justify-center text-xl font-black text-indigo-400">
                {app.name?.[0] || "?"}
            </div>
        );
    }
    return (
        <img
            src={cloudinaryFaceCrop(app.imageUrl, 168, 216)}
            alt={app.name}
            loading="lazy"
            onError={() => setFailed(true)}
            className="w-14 h-[4.5rem] rounded-xl object-cover object-top border-2 border-white shadow-md group-hover:scale-105 group-hover:shadow-lg transition-all"
        />
    );
}

function StatusBadge({ status }) {
    const m = STATUS_META[status] || STATUS_META.Pending;
    return (
        <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider border ${m.bg} ${m.text} ${m.border}`}>
            <span className={`w-2 h-2 rounded-full ${m.dot}`} />
            {status}
        </span>
    );
}

/* ─── Detail Modal ────────────────────────────── */
function ApplicationModal({ app, onClose, onAccept, onReject, onDelete, pendingAction }) {
    const isPending = pendingAction?.id === app?._id;
    const [photoFailed, setPhotoFailed] = useState(false);
    useEffect(() => { setPhotoFailed(false); }, [app?._id, app?.imageUrl]);
    if (!app) return null;

    const isBA = app.role === "Batch Ambassador";
    const reachOrTeams = isBA
        ? app.convinceStrategy
        : app.teamPreferences?.filter(t => t?.trim()).map((t, i) => `${i + 1}. ${t}`).join(", ");
    const whyOrSkills = isBA ? app.motivation : app.skillHelp;
    const rm = ROLE_META[app.role] || ROLE_META["Batch Ambassador"];

    return (
        <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-end sm:items-center justify-center sm:p-4"
            onClick={onClose}
        >
            <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 40 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 40 }}
                transition={{ type: "spring", stiffness: 350, damping: 30 }}
                className="bg-white sm:rounded-[2rem] rounded-t-[2rem] shadow-2xl w-full sm:max-w-2xl max-h-[95vh] sm:max-h-[90vh] overflow-y-auto"
                onClick={e => e.stopPropagation()}
            >
                {/* Photo Header */}
                <div className="relative bg-slate-100 sm:rounded-t-[2rem] overflow-hidden">
                    {app.imageUrl && !photoFailed ? (
                        <a href={app.imageUrl} target="_blank" rel="noreferrer" title="Open full photo" className="block relative h-72 sm:h-96">
                            <img src={app.imageUrl} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover object-top blur-2xl scale-110 opacity-40" />
                            <img
                                src={app.imageUrl} alt={app.name}
                                onError={() => setPhotoFailed(true)}
                                className="relative h-full w-auto max-w-full mx-auto object-contain"
                            />
                        </a>
                    ) : (
                        <div className="w-full h-56 sm:h-64 bg-gradient-to-br from-indigo-100 via-sky-50 to-violet-100 flex items-center justify-center">
                            <span className="text-5xl sm:text-6xl font-black text-indigo-300 select-none">{app.name?.[0] || "?"}</span>
                        </div>
                    )}
                    <button onClick={onClose} className="absolute top-3 right-3 sm:top-4 sm:right-4 bg-white/90 backdrop-blur hover:bg-red-50 text-slate-500 hover:text-red-600 p-2.5 rounded-full shadow-lg transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                    <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent px-4 sm:px-6 pb-4 sm:pb-5 pt-12">
                        <h2 className="text-white text-xl sm:text-2xl font-black">{app.name}</h2>
                        <div className="flex flex-wrap items-center gap-2 mt-1.5">
                            <StatusBadge status={app.status} />
                            <span className={`inline-flex items-center px-3 py-1 rounded-full text-[10px] sm:text-[11px] font-black uppercase tracking-wider border ${rm.bg} ${rm.text} ${rm.border}`}>{app.role}</span>
                        </div>
                    </div>
                </div>

                <div className="p-4 sm:p-6 space-y-4 sm:space-y-5">
                    {/* Identity grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                        {[
                            { icon: Mail,     label: "Email",      val: app.email },
                            { icon: Phone,    label: "Phone",      val: app.phone },
                            { icon: Hash,     label: "Student ID", val: app.studentId },
                            { icon: BookOpen, label: "Department",    val: app.department || "—" },
                            { icon: BookOpen, label: "Year-Semester", val: app.semester || "—" },
                            { icon: Layers,   label: "Lab Group",     val: app.section || "—" },
                            ...(isBA ? [{ icon: Droplet, label: "Blood Group", val: app.bloodGroup || "—" }] : []),
                            { icon: Star,     label: isBA ? "BA of Other Club" : "Other Club", val: isBA ? (app.isOtherClubAmbassador || "No") : (app.isOtherClubExecutive || app.isOtherClubAmbassador || "No") },
                            ...(isBA ? [{ icon: CheckCircle, label: "Declaration Agreed", val: app.agreedToTerms ? "Yes" : "No" }] : []),
                            { icon: Calendar, label: "Applied",       val: formatAppliedDate(app.createdAt, true) },
                        ].map(({ icon: Icon, label, val }) => (
                            <div key={label} className="flex items-start gap-3 bg-slate-50 rounded-xl sm:rounded-2xl p-3 sm:p-3.5 border border-slate-100">
                                <div className="w-8 h-8 rounded-lg sm:rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
                                    <Icon className="w-4 h-4 text-indigo-500" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{label}</p>
                                    <p className="text-sm font-bold text-slate-800 break-all leading-snug mt-0.5">{val}</p>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Facebook */}
                    <a href={app.fbLink} target="_blank" rel="noreferrer"
                        className="flex items-center gap-3 bg-blue-50 border border-blue-100 rounded-xl sm:rounded-2xl px-4 py-3 text-blue-700 font-bold text-sm hover:bg-blue-100 transition-colors group">
                        <Facebook className="w-4 h-4 shrink-0" />
                        Facebook Profile
                        <ExternalLink className="w-3.5 h-3.5 ml-auto opacity-50 group-hover:opacity-100 shrink-0" />
                    </a>

                    {/* Text blocks */}
                    {[
                        { icon: Star,     label: isBA ? "Why Batch Ambassador" : "Skills & Help",     val: whyOrSkills || "—" },
                        { icon: Layers,   label: isBA ? "How They'll Reach Batchmates" : "Team Preferences", val: reachOrTeams || "—" },
                        ...(isBA ? [{ icon: Star, label: "Skills", val: formatBaSkills(app) || "—" }] : []),
                        { icon: BookOpen, label: "Past Experience",   val: app.experience || "No experience mentioned." },
                    ].map(({ icon: Icon, label, val }) => (
                        <div key={label} className="rounded-xl sm:rounded-2xl border border-slate-100 bg-slate-50 p-3.5 sm:p-4">
                            <p className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">
                                <Icon className="w-3.5 h-3.5" /> {label}
                            </p>
                            <p className="text-sm text-slate-700 leading-relaxed">{val}</p>
                        </div>
                    ))}

                    {/* Actions */}
                    <div className="flex gap-2.5 sm:gap-3 pt-2 pb-2 sm:pb-0">
                        {app.status !== "Accepted" && (
                            <button disabled={isPending} onClick={async () => { if (await onAccept(app._id)) onClose(); }}
                                className="flex-1 flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 sm:py-3.5 rounded-xl transition-colors text-sm shadow-lg shadow-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed">
                                {pendingAction?.action === 'Accepted' ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />} Accept
                            </button>
                        )}
                        {app.status !== "Rejected" && (
                            <button disabled={isPending} onClick={async () => { if (await onReject(app._id)) onClose(); }}
                                className="flex-1 flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-600 text-white font-bold py-3 sm:py-3.5 rounded-xl transition-colors text-sm shadow-lg shadow-amber-100 disabled:opacity-50 disabled:cursor-not-allowed">
                                {pendingAction?.action === 'Rejected' ? <Loader2 className="w-4 h-4 animate-spin" /> : <XCircle className="w-4 h-4" />} Reject
                            </button>
                        )}
                        <button disabled={isPending} onClick={async () => { if (await onDelete(app._id)) onClose(); }}
                            className="flex items-center justify-center gap-2 bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold py-3 sm:py-3.5 px-4 rounded-xl transition-colors text-sm border border-rose-100 disabled:opacity-50 disabled:cursor-not-allowed">
                            {pendingAction?.action === 'delete' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                        </button>
                    </div>
                </div>
            </motion.div>
        </motion.div>
    );
}

/* ─── Page ─────────────────────────────────────── */
export default function ApplicationsAdmin() {
    const [applications, setApplications] = useState([]);
    const [loading, setLoading]           = useState(true);
    const [filterRole, setFilterRole]     = useState("All");
    const [filterStatus, setFilterStatus] = useState("All");
    const [search, setSearch]             = useState("");
    const [selected, setSelected]         = useState(null);
    const [semesterFilter, setSemesterFilter] = useState(currentSemester);
    const [loadError, setLoadError] = useState("");
    const [pendingAction, setPendingAction] = useState(null);
    const router = useRouter();

    const parseJsonSafe = async (res) => {
        try {
            const text = await res.text();
            return text ? JSON.parse(text) : null;
        } catch {
            return null;
        }
    };

    const fetchApplications = async () => {
        setLoading(true);
        try {
            const res = await fetch('/api/admin/applications');
            if (res.status === 401) { router.push('/admin/login'); return false; }
            const data = await parseJsonSafe(res);
            if (!res.ok) {
                throw new Error(data?.message || data?.error || `Failed to load applications (server error ${res.status}).`);
            }
            if (!data || !Array.isArray(data.applications)) {
                throw new Error("The server sent an unexpected response while loading applications.");
            }
            setApplications(data.applications);
            setLoadError("");
            return true;
        } catch (error) {
            const message = error instanceof TypeError
                ? "Could not reach the server. Check your connection and try again."
                : (error?.message || "Failed to load applications.");
            setLoadError(message);
            toast.error(message);
            return false;
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchApplications(); }, []);

    const updateStatus = async (id, status) => {
        if (pendingAction) return false;
        setPendingAction({ id, action: status });
        try {
            const res = await fetch(`/api/admin/applications/${id}`, {
                method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status })
            });
            if (res.status === 401) { router.push('/admin/login'); return false; }
            const data = await parseJsonSafe(res);
            if (!res.ok) {
                toast.error(data?.message || data?.error || `Failed to update status (server error ${res.status}).`);
                return false;
            }
            toast.success(`Marked as ${status}`);
            await fetchApplications();
            return true;
        } catch {
            toast.error("Could not reach the server. Check your connection and try again.");
            return false;
        } finally {
            setPendingAction(null);
        }
    };

    const deleteApplication = async (id) => {
        if (pendingAction) return false;
        if (!confirm("Delete this application?")) return false;
        setPendingAction({ id, action: 'delete' });
        try {
            const res = await fetch(`/api/admin/applications/${id}`, { method: 'DELETE' });
            if (res.status === 401) { router.push('/admin/login'); return false; }
            const data = await parseJsonSafe(res);
            if (!res.ok) {
                toast.error(data?.message || data?.error || `Failed to delete application (server error ${res.status}).`);
                return false;
            }
            toast.success("Application deleted");
            await fetchApplications();
            return true;
        } catch {
            toast.error("Could not reach the server. Check your connection and try again.");
            return false;
        } finally {
            setPendingAction(null);
        }
    };

    // Derive available semesters from application data
    const availableSemesters = getSemestersFromItems(applications);

    // Role-only filter ("All" hides Junior Executive by default)
    const roleFiltered = applications.filter(app => {
        if (filterRole === "All" && app.role === "Junior Executive") return false;
        return filterRole === "All" || app.role === filterRole;
    });
    // Semester-only filter (all roles) — used for role button counts + overview
    const semesterFilteredApps = applications.filter(app =>
        semesterFilter === "all" || getSemesterFromDate(app.createdAt) === semesterFilter
    );
    const roleSemesterFiltered = roleFiltered.filter(app =>
        semesterFilter === "all" || getSemesterFromDate(app.createdAt) === semesterFilter
    );

    const counts = {
        All:      roleSemesterFiltered.length,
        Pending:  roleSemesterFiltered.filter(a => a.status === "Pending").length,
        Accepted: roleSemesterFiltered.filter(a => a.status === "Accepted").length,
        Rejected: roleSemesterFiltered.filter(a => a.status === "Rejected").length,
    };

    // Semester tab counts come from the role-filtered set only, so switching
    // semester tabs never changes the numbers shown on the tabs themselves.
    const semesterCounts = {
        'all': roleFiltered.length,
        ...availableSemesters.reduce((acc, sem) => {
            acc[sem] = roleFiltered.filter(a => getSemesterFromDate(a.createdAt) === sem).length;
            return acc;
        }, {})
    };

    const filtered = roleSemesterFiltered.filter(app => {
        const statusMatch = filterStatus === "All" || app.status === filterStatus;
        const q = search.toLowerCase();
        const searchMatch = !q
            || (app.name || "").toLowerCase().includes(q)
            || (app.email || "").toLowerCase().includes(q)
            || (app.studentId || "").toLowerCase().includes(q)
            || (app.department || "").toLowerCase().includes(q)
            || (app.role || "").toLowerCase().includes(q)
            || (app.bloodGroup || "").toLowerCase().includes(q)
            || formatBaSkills(app).toLowerCase().includes(q);
        return statusMatch && searchMatch;
    });

    const handleExport = () => {
        if (filtered.length === 0) {
            toast.error("No data to export");
            return;
        }

        const exportData = filtered.map(app => {
            const isBatchAmbassador = app.role === "Batch Ambassador";
            const reachOrTeams = isBatchAmbassador
                ? app.convinceStrategy || "—"
                : app.teamPreferences?.filter(t => t?.trim()).map((t, i) => `${i + 1}. ${t}`).join("\n") || "—";
            const whyOrSkills = isBatchAmbassador
                ? app.motivation || "—"
                : app.skillHelp || "—";

            return {
                "Name": app.name,
                "Role": app.role,
                "Year-Semester": app.semester,
                "Department": app.department,
                "Lab Group": app.section || "—",
                "Student ID": app.studentId,
                "Email": app.email,
                "Phone Number": app.phone,
                "Why BA / Skills & Help": whyOrSkills,
                "Reach Batchmates / Team Preferences": reachOrTeams,
                "Experience": app.experience || "—",
                "Blood Group": app.bloodGroup || "—",
                "Skills": formatBaSkills(app) || "—",
                "Facebook Link": app.fbLink || "—",
                "Other Club BA": isBatchAmbassador
                    ? (app.isOtherClubAmbassador || "No")
                    : (app.isOtherClubExecutive || app.isOtherClubAmbassador || "No"),
                "Declaration": isBatchAmbassador ? (app.agreedToTerms ? "Yes" : "No") : "—",
                "Applied Date": formatAppliedDate(app.createdAt, true),
                "Status": app.status,
                "Image Link": app.imageUrl || "No Image"
            };
        });

        const ws = XLSX.utils.json_to_sheet(exportData);
        
        // Add clickable hyperlinks to the 'Image Link' column (Column S = index 18)
        for (let i = 0; i < filtered.length; i++) {
            const cellAddress = `S${i + 2}`;
            const cell = ws[cellAddress];
            if (cell && cell.v !== "No Image") {
                cell.l = { Target: cell.v, Tooltip: "Click to open image" };
            }
        }
        
        // Professional spacing
        ws['!cols'] = [
            { wch: 28 }, // Name
            { wch: 18 }, // Role
            { wch: 14 }, // Year-Semester
            { wch: 30 }, // Department
            { wch: 12 }, // Lab Group
            { wch: 20 }, // Student ID
            { wch: 32 }, // Email
            { wch: 18 }, // Phone Number
            { wch: 45 }, // Why BA / Skills & Help
            { wch: 40 }, // Reach Batchmates / Team Preferences
            { wch: 45 }, // Experience
            { wch: 14 }, // Blood Group
            { wch: 35 }, // Skills
            { wch: 40 }, // Facebook Link
            { wch: 14 }, // Other Club BA
            { wch: 12 }, // Declaration
            { wch: 20 }, // Applied Date
            { wch: 12 }, // Status
            { wch: 55 }  // Image Link
        ];

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Applications");
        XLSX.writeFile(wb, `Applications_${semesterFilter}_${Date.now()}.xlsx`);
    };

    if (loadError && applications.length === 0 && !loading) return (
        <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center gap-4 px-6 text-center">
            <Toaster position="top-right" />
            <div className="w-16 h-16 rounded-2xl bg-rose-100 flex items-center justify-center">
                <XCircle className="w-8 h-8 text-rose-600" />
            </div>
            <div>
                <p className="text-slate-900 font-black text-lg">Could not load applications</p>
                <p className="text-slate-500 text-sm mt-1 max-w-md">{loadError}</p>
            </div>
            <button
                onClick={fetchApplications}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-6 py-3 rounded-xl transition-colors"
            >
                Retry
            </button>
        </div>
    );

    if (loading && applications.length === 0) return (
        <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-indigo-600 flex items-center justify-center shadow-xl shadow-indigo-200 animate-pulse">
                <Users className="w-8 h-8 text-white" />
            </div>
            <p className="text-slate-500 font-black uppercase tracking-widest text-xs">Loading Applications…</p>
        </div>
    );

    return (
        <div className="min-h-screen bg-[#F8FAFC] pb-24 font-sans">
            <Toaster position="top-right" />

            {/* Modal */}
            <AnimatePresence>
                {selected && (
                    <ApplicationModal
                        key="app-modal"
                        app={selected}
                        onClose={() => setSelected(null)}
                        onAccept={id => updateStatus(id, "Accepted")}
                        onReject={id => updateStatus(id, "Rejected")}
                        onDelete={deleteApplication}
                        pendingAction={pendingAction}
                    />
                )}
            </AnimatePresence>

            {/* Navbar */}
            <nav className="bg-white/80 backdrop-blur-md sticky top-0 z-30 border-b border-slate-200">
                <div className="w-full px-4 md:px-8 h-16 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <Link href="/admin/dashboard" className="p-2 hover:bg-slate-100 rounded-xl transition-colors text-slate-500">
                            <ChevronLeft className="w-5 h-5" />
                        </Link>
                        <div className="w-8 h-8 bg-indigo-600 rounded-xl flex items-center justify-center shadow shadow-indigo-200">
                            <Users className="w-4 h-4 text-white" />
                        </div>
                        <h1 className="text-lg font-extrabold text-slate-900 tracking-tight">Application Management</h1>
                    </div>
                    <div className="flex items-center gap-3">
                        <span className="hidden sm:block text-[10px] font-black uppercase text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full border border-indigo-100 tracking-widest">
                            {applications.length} Total
                        </span>
                        <button 
                            onClick={handleExport}
                            className="flex items-center gap-2 bg-slate-900 hover:bg-black text-white px-4 py-2 rounded-xl font-bold transition-all text-sm shadow-md active:scale-95"
                        >
                            <Download className="w-4 h-4" />
                            <span className="hidden sm:inline">Export Excel</span>
                        </button>
                    </div>
                </div>
            </nav>

            <main className="w-full px-2 md:px-4 xl:px-8 py-10 space-y-7 overflow-x-auto">
                {loadError && applications.length > 0 && (
                    <div role="alert" className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4">
                        <p className="text-sm font-semibold text-rose-700 flex-1">Could not refresh applications: {loadError} Showing the last loaded data.</p>
                        <button onClick={fetchApplications} disabled={loading} className="bg-rose-600 hover:bg-rose-700 text-white font-bold px-5 py-2.5 rounded-xl transition-colors disabled:opacity-50">
                            {loading ? "Retrying..." : "Retry"}
                        </button>
                    </div>
                )}

                {/* ── Stat cards ── */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {[
                        { label: "Total",    count: counts.All,      icon: Users,      palette: "bg-indigo-50  text-indigo-600  border-indigo-100"  },
                        { label: "Pending",  count: counts.Pending,  icon: Clock,      palette: "bg-amber-50   text-amber-600   border-amber-100"   },
                        { label: "Accepted", count: counts.Accepted, icon: ThumbsUp,   palette: "bg-emerald-50 text-emerald-600 border-emerald-100" },
                        { label: "Rejected", count: counts.Rejected, icon: ThumbsDown, palette: "bg-rose-50    text-rose-600    border-rose-100"    },
                    ].map(({ label, count, icon: Icon, palette }, i) => (
                        <motion.div key={label}
                            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: i * 0.07 }}
                            className="bg-white rounded-[1.5rem] border border-slate-100 shadow-lg shadow-slate-200/40 p-5 flex items-center gap-4">
                            <div className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${palette}`}>
                                <Icon className="w-5 h-5" />
                            </div>
                            <div>
                                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{label}</p>
                                <p className="text-2xl font-black text-slate-900 leading-none mt-0.5">{count}</p>
                            </div>
                        </motion.div>
                    ))}
                </div>

                {/* ── Semester Tabs ── */}
                <section>
                    <div className="flex items-center justify-between mb-4">
                        <div>
                            <h2 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                                <Calendar className="w-5 h-5 text-indigo-600" />
                                Filter by Semester
                            </h2>
                            <p className="text-slate-500 font-medium text-xs">Select a semester to view its applications.</p>
                        </div>
                        <span className="text-[10px] font-black uppercase text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full border border-indigo-100 tracking-widest">
                            {filtered.length} Shown
                        </span>
                    </div>
                    <SemesterTabs
                        semesters={availableSemesters}
                        activeTab={semesterFilter}
                        onTabChange={setSemesterFilter}
                        counts={semesterCounts}
                    />
                </section>

                {/* ── Search + Filters ── */}
                <div className="flex flex-col lg:flex-row gap-3">
                    {/* Search */}
                    <div className="relative flex-1">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                        <input
                            type="text" value={search} onChange={e => setSearch(e.target.value)}
                            placeholder="Search by name, email, student ID, or department…"
                            className="w-full pl-11 pr-4 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-medium text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-400 shadow-sm transition-all"
                        />
                    </div>
                    {/* Status */}
                    <div className="flex gap-1.5 bg-white border border-slate-200 rounded-2xl p-1.5 shadow-sm self-start">
                        {["All","Pending","Accepted","Rejected"].map(s => (
                            <button key={s} onClick={() => setFilterStatus(s)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${filterStatus === s ? "bg-indigo-600 text-white shadow-md shadow-indigo-200" : "text-slate-500 hover:bg-slate-50"}`}>
                                {s} <span className="opacity-60 text-[10px]">{counts[s] ?? counts.All}</span>
                            </button>
                        ))}
                    </div>
                    {/* Role */}
                    <div className="flex gap-1.5 bg-white border border-slate-200 rounded-2xl p-1.5 shadow-sm self-start flex-wrap">
                        {["All","Batch Ambassador","Junior Executive","Sub Executive"].map(r => {
                            const roleCount = r === "All"
                                ? semesterFilteredApps.filter(a => a.role !== "Junior Executive").length
                                : semesterFilteredApps.filter(a => a.role === r).length;
                            return (
                                <button key={r} onClick={() => setFilterRole(r)}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all whitespace-nowrap ${filterRole === r ? "bg-slate-900 text-white shadow-md" : "text-slate-500 hover:bg-slate-50"}`}>
                                    {r === "All" ? "All Roles" : r} <span className="opacity-60 text-[10px]">{roleCount}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                <p className="flex items-center gap-1.5 text-xs font-bold text-slate-400 -mt-2">
                    <Filter className="w-3.5 h-3.5" />
                    Showing <span className="text-slate-700 mx-1">{filtered.length}</span> of {roleSemesterFiltered.length} applications
                    <span className="text-indigo-600">({semesterFilter === "all" ? "All Time" : semesterFilter})</span>
                    {filterRole !== "All" && <span className="text-indigo-600">({filterRole})</span>}
                </p>

                {/* ── Table ── */}
                <div className="bg-white rounded-[2rem] shadow-xl shadow-slate-200/50 border border-slate-100 overflow-hidden">
                    {filtered.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
                            <div className="w-20 h-20 rounded-3xl bg-slate-100 flex items-center justify-center">
                                <Users className="w-9 h-9 text-slate-300" />
                            </div>
                            <p className="text-slate-500 font-bold text-lg">No applications in {semesterFilter === 'all' ? 'any semester' : semesterFilter}</p>
                            <p className="text-slate-400 text-sm">Applications will appear here once submitted for this semester.</p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse min-w-[2400px]">
                                <thead>
                                    <tr className="bg-slate-50/80 border-b border-slate-100">
                                        {["Photo","Name","Email","Phone","Student ID","Department","Year-Semester","Lab Group","Blood Group","Why BA / Skills & Help","Reach Batchmates / Team Preferences","Skills","Experience","Other Club BA","FB","Applied","Status","Actions"].map(h => (
                                            <th key={h} className="px-4 py-5 text-xs font-black uppercase tracking-wider text-slate-500 whitespace-nowrap">
                                                {h}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    <AnimatePresence>
                                        {filtered.map((app, i) => {
                                            const rm = ROLE_META[app.role] || ROLE_META["Batch Ambassador"];
                                            const isBA = app.role === "Batch Ambassador";
                                            const reachOrTeams = isBA
                                                ? app.convinceStrategy
                                                : app.teamPreferences?.filter(t => t?.trim()).map((t, idx) => `${idx + 1}. ${t}`).join(", ");
                                            const whyOrSkills = isBA ? app.motivation : app.skillHelp;
                                            const baSkills = isBA ? formatBaSkills(app) : "";
                                            return (
                                                <motion.tr
                                                    key={app._id}
                                                    initial={{ opacity: 0, y: 8 }}
                                                    animate={{ opacity: 1, y: 0 }}
                                                    exit={{ opacity: 0 }}
                                                    transition={{ delay: i * 0.03 }}
                                                    className="hover:bg-indigo-50/30 transition-colors group"
                                                >
                                                    {/* Photo */}
                                                    <td className="px-4 py-4">
                                                        <button onClick={() => setSelected(app)} className="block" title="View details">
                                                            <ApplicantPhoto app={app} />
                                                        </button>
                                                    </td>

                                                    {/* Name */}
                                                    <td className="px-4 py-4 min-w-[180px]">
                                                        <p className="font-black text-slate-900 text-sm leading-tight">{app.name}</p>
                                                        <span className={`inline-block mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${rm.bg} ${rm.text} ${rm.border}`}>{app.role}</span>
                                                    </td>

                                                    {/* Email */}
                                                    <td className="px-4 py-4 min-w-[280px]">
                                                        <p className="text-sm text-slate-600 whitespace-nowrap">{app.email}</p>
                                                    </td>

                                                    {/* Phone */}
                                                    <td className="px-4 py-4">
                                                        <p className="text-sm text-slate-600">{app.phone}</p>
                                                    </td>

                                                    {/* Student ID */}
                                                    <td className="px-4 py-4">
                                                        <p className="text-sm font-bold text-indigo-600">#{app.studentId}</p>
                                                    </td>

                                                    {/* Department */}
                                                    <td className="px-4 py-4">
                                                        <p className="text-sm font-bold text-slate-700">{app.department}</p>
                                                    </td>

                                                    {/* Year-Semester */}
                                                    <td className="px-4 py-4">
                                                        <p className="text-sm text-slate-600 whitespace-nowrap">{app.semester || "—"}</p>
                                                    </td>

                                                    {/* Lab Group */}
                                                    <td className="px-4 py-4">
                                                        <p className="text-sm text-slate-600 whitespace-nowrap">{app.section || "—"}</p>
                                                    </td>

                                                    {/* Blood Group */}
                                                    <td className="px-4 py-4">
                                                        <p className="text-sm font-bold text-rose-500 whitespace-nowrap">{app.bloodGroup || "—"}</p>
                                                    </td>

                                                    {/* Why BA / Skills & Help */}
                                                    <td className="px-4 py-4 max-w-[260px]">
                                                        <p className="text-sm text-slate-600 leading-relaxed line-clamp-3" title={whyOrSkills}>{whyOrSkills || "—"}</p>
                                                    </td>

                                                    {/* Reach Batchmates / Team Preferences */}
                                                    <td className="px-4 py-4 max-w-[260px]">
                                                        <p className="text-sm text-slate-600 leading-relaxed line-clamp-3" title={reachOrTeams}>{reachOrTeams || "—"}</p>
                                                    </td>

                                                    {/* Skills (BA checkboxes incl. Other text) */}
                                                    <td className="px-4 py-4 max-w-[220px]">
                                                        <p className="text-sm text-slate-600 leading-relaxed line-clamp-3" title={baSkills}>{baSkills || "—"}</p>
                                                    </td>

                                                    {/* Experience */}
                                                    <td className="px-4 py-4 max-w-[260px]">
                                                        <p className="text-sm text-slate-600 leading-relaxed line-clamp-3" title={app.experience}>{app.experience || "—"}</p>
                                                    </td>

                                                    {/* Other Club */}
                                                    <td className="px-4 py-4">
                                                        <span className={`text-sm font-bold ${app.isOtherClubExecutive === "Yes" || app.isOtherClubAmbassador === "Yes" ? "text-rose-500" : "text-emerald-500"}`}>
                                                            {app.isOtherClubExecutive || app.isOtherClubAmbassador || "No"}
                                                        </span>
                                                    </td>

                                                    {/* FB Link */}
                                                    <td className="px-4 py-4">
                                                        <a href={app.fbLink} target="_blank" rel="noreferrer"
                                                            className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg border border-blue-100 transition-colors">
                                                            <Facebook className="w-3.5 h-3.5" /> FB
                                                        </a>
                                                    </td>

                                                    {/* Applied */}
                                                    <td className="px-4 py-4">
                                                        <p className="text-sm text-slate-600 whitespace-nowrap">{formatAppliedDate(app.createdAt)}</p>
                                                    </td>

                                                    {/* Status */}
                                                    <td className="px-4 py-4">
                                                        <StatusBadge status={app.status} />
                                                    </td>

                                                    {/* Actions */}
                                                    <td className="px-4 py-4">
                                                        <div className="flex items-center gap-1.5">
                                                            <button onClick={() => setSelected(app)}
                                                                className="p-2 text-indigo-500 hover:bg-indigo-50 rounded-xl transition-colors" title="View Details">
                                                                <Eye className="w-5 h-5" />
                                                            </button>
                                                            {app.status !== "Accepted" && (
                                                                <button disabled={pendingAction?.id === app._id} onClick={() => updateStatus(app._id, "Accepted")}
                                                                    className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors disabled:opacity-40 disabled:cursor-not-allowed" title="Accept">
                                                                    <CheckCircle className="w-5 h-5" />
                                                                </button>
                                                            )}
                                                            {app.status !== "Rejected" && (
                                                                <button disabled={pendingAction?.id === app._id} onClick={() => updateStatus(app._id, "Rejected")}
                                                                    className="p-2 text-amber-500 hover:bg-amber-50 rounded-xl transition-colors disabled:opacity-40 disabled:cursor-not-allowed" title="Reject">
                                                                    <XCircle className="w-5 h-5" />
                                                                </button>
                                                            )}
                                                            <button disabled={pendingAction?.id === app._id} onClick={() => deleteApplication(app._id)}
                                                                className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl transition-colors disabled:opacity-40 disabled:cursor-not-allowed" title="Delete">
                                                                <Trash2 className="w-5 h-5" />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </motion.tr>
                                            );
                                        })}
                                    </AnimatePresence>
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {/* ── Application Overview ── */}
                <section className="space-y-6">
                    <h2 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                        <LayoutGrid className="w-5 h-5 text-indigo-600" />
                        Application Overview — {semesterFilter === "all" ? "All Time" : semesterFilter}
                    </h2>

                    {/* Role Breakdown */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {["Batch Ambassador", "Junior Executive", "Sub Executive"].map(role => {
                            const roleApps = semesterFilteredApps.filter(a => a.role === role);
                            const accepted = roleApps.filter(a => a.status === "Accepted").length;
                            const pending = roleApps.filter(a => a.status === "Pending").length;
                            const rejected = roleApps.filter(a => a.status === "Rejected").length;
                            const total = roleApps.length;
                            const rm = ROLE_META[role];
                            return (
                                <motion.div key={role}
                                    initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                                    className={`bg-white rounded-2xl border ${rm.border} shadow-md p-5 space-y-3`}>
                                    <div className="flex items-center justify-between">
                                        <span className={`inline-block px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider border ${rm.bg} ${rm.text} ${rm.border}`}>
                                            {role}
                                        </span>
                                        <span className="text-2xl font-black text-slate-900">{total}</span>
                                    </div>
                                    <div className="flex gap-3 text-xs font-bold">
                                        <span className="text-emerald-600">✓ {accepted} Accepted</span>
                                        <span className="text-amber-500">◷ {pending} Pending</span>
                                        <span className="text-rose-500">✗ {rejected} Rejected</span>
                                    </div>
                                    {total > 0 && (
                                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden flex">
                                            {accepted > 0 && <div className="h-full bg-emerald-500 rounded-l-full" style={{ width: `${(accepted / total) * 100}%` }} />}
                                            {pending > 0 && <div className="h-full bg-amber-400" style={{ width: `${(pending / total) * 100}%` }} />}
                                            {rejected > 0 && <div className="h-full bg-rose-400 rounded-r-full" style={{ width: `${(rejected / total) * 100}%` }} />}
                                        </div>
                                    )}
                                </motion.div>
                            );
                        })}
                    </div>

                    {/* Department Breakdown */}
                    <div className="bg-white rounded-2xl border border-slate-100 shadow-md p-5">
                        <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider mb-4">By Department</h3>
                        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3">
                            {(() => {
                                const deptMap = {};
                                filtered.forEach(app => {
                                    if (!deptMap[app.department]) deptMap[app.department] = { total: 0, accepted: 0, pending: 0, rejected: 0 };
                                    deptMap[app.department].total++;
                                    deptMap[app.department][app.status.toLowerCase()]++;
                                });
                                return Object.entries(deptMap).sort((a, b) => b[1].total - a[1].total).map(([dept, counts]) => (
                                    <div key={dept} className="bg-slate-50 rounded-xl border border-slate-100 p-3 space-y-1.5">
                                        <p className="text-sm font-black text-slate-800">{dept}</p>
                                        <p className="text-xs text-slate-500">{counts.total} total</p>
                                        <div className="flex gap-2 text-[10px] font-bold">
                                            <span className="text-emerald-600">{counts.accepted}</span>
                                            <span className="text-amber-500">{counts.pending}</span>
                                            <span className="text-rose-500">{counts.rejected}</span>
                                        </div>
                                    </div>
                                ));
                            })()}
                        </div>
                    </div>

                    {/* Semester Breakdown */}
                    <div className="bg-white rounded-2xl border border-slate-100 shadow-md p-5">
                        <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider mb-4">By Semester</h3>
                        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                            {(() => {
                                const semMap = {};
                                filtered.forEach(app => {
                                    const sem = app.semester || "Unknown";
                                    if (!semMap[sem]) semMap[sem] = { total: 0, accepted: 0, pending: 0, rejected: 0 };
                                    semMap[sem].total++;
                                    semMap[sem][app.status.toLowerCase()]++;
                                });
                                return Object.entries(semMap).sort((a, b) => b[1].total - a[1].total).map(([sem, counts]) => (
                                    <div key={sem} className="bg-slate-50 rounded-xl border border-slate-100 p-3 space-y-1.5">
                                        <p className="text-sm font-black text-slate-800">{sem}</p>
                                        <p className="text-xs text-slate-500">{counts.total} total</p>
                                        <div className="flex gap-2 text-[10px] font-bold">
                                            <span className="text-emerald-600">{counts.accepted}</span>
                                            <span className="text-amber-500">{counts.pending}</span>
                                            <span className="text-rose-500">{counts.rejected}</span>
                                        </div>
                                    </div>
                                ));
                            })()}
                        </div>
                    </div>

                    {/* Skills & Team Preferences Summary */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {/* Top Team Preferences */}
                        <div className="bg-white rounded-2xl border border-slate-100 shadow-md p-5">
                            <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider mb-4">Most Chosen Teams</h3>
                            <div className="space-y-2.5">
                                {(() => {
                                    const teamCount = {};
                                    const teams = ["Event Management", "Logistics", "Research & Development", "Public Relationship", "Content Writing", "Graphics", "Web Development"];
                                    teams.forEach(t => teamCount[t] = 0);
                                    filtered.forEach(app => {
                                        const prefs = app.teamPreferences || [];
                                        prefs.forEach(p => { if (teamCount[p] !== undefined) teamCount[p]++; });
                                    });
                                    const sorted = Object.entries(teamCount).sort((a, b) => b[1] - a[1]);
                                    const max = sorted[0]?.[1] || 1;
                                    return sorted.map(([team, count]) => (
                                        <div key={team} className="flex items-center gap-3">
                                            <p className="text-xs font-bold text-slate-700 w-40 truncate" title={team}>{team}</p>
                                            <div className="flex-1 h-4 bg-slate-100 rounded-full overflow-hidden">
                                                <div className="h-full bg-indigo-500 rounded-full transition-all" style={{ width: `${(count / max) * 100}%` }} />
                                            </div>
                                            <span className="text-xs font-black text-slate-600 w-8 text-right">{count}</span>
                                        </div>
                                    ));
                                })()}
                            </div>
                        </div>

                        {/* Top Skills Keywords */}
                        <div className="bg-white rounded-2xl border border-slate-100 shadow-md p-5">
                            <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider mb-4">Common Skills Keywords</h3>
                            <div className="flex flex-wrap gap-2">
                                {(() => {
                                    const keywords = {};
                                    const stopWords = new Set(["i", "me", "my", "we", "our", "you", "your", "he", "she", "it", "they", "am", "is", "are", "was", "were", "be", "been", "being", "have", "has", "had", "do", "does", "did", "will", "would", "could", "should", "may", "might", "shall", "can", "a", "an", "the", "and", "or", "but", "if", "in", "on", "at", "to", "for", "of", "with", "by", "from", "as", "into", "through", "during", "before", "after", "above", "below", "between", "out", "off", "over", "under", "again", "further", "then", "once", "here", "there", "when", "where", "why", "how", "all", "both", "each", "few", "more", "most", "other", "some", "such", "no", "nor", "not", "only", "own", "same", "so", "than", "too", "very", "that", "this", "these", "those", "which", "what", "who", "whom", "while", "about", "up", "also", "help", "will", "like", "know", "learn", "new", "things", "think", "make", "good", "well", "much", "many", "able"]);
                                    filtered.forEach(app => {
                                        const text = (app.skillHelp || app.motivation || "").toLowerCase();
                                        text.split(/[\s,.\-!?;:'"()]+/).forEach(w => {
                                            if (w.length > 3 && !stopWords.has(w)) keywords[w] = (keywords[w] || 0) + 1;
                                        });
                                    });
                                    return Object.entries(keywords).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([word, count]) => (
                                        <span key={word} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-indigo-50 border border-indigo-100 text-xs font-bold text-indigo-700">
                                            {word} <span className="text-[10px] text-indigo-400">×{count}</span>
                                        </span>
                                    ));
                                })()}
                            </div>
                        </div>
                    </div>

                    {/* Other Club Participation */}
                    <div className="bg-white rounded-2xl border border-slate-100 shadow-md p-5">
                        <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider mb-4">Other Club Participation</h3>
                        <div className="flex gap-6">
                            {(() => {
                                const yes = filtered.filter(a => a.isOtherClubExecutive === "Yes" || a.isOtherClubAmbassador === "Yes").length;
                                const no = filtered.length - yes;
                                return (
                                    <>
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center">
                                                <span className="text-lg font-black text-rose-500">{yes}</span>
                                            </div>
                                            <div>
                                                <p className="text-xs font-bold text-slate-500">In Other Club</p>
                                                <p className="text-sm font-black text-rose-600">{filtered.length ? ((yes / filtered.length) * 100).toFixed(1) : 0}%</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center">
                                                <span className="text-lg font-black text-emerald-500">{no}</span>
                                            </div>
                                            <div>
                                                <p className="text-xs font-bold text-slate-500">Not in Other Club</p>
                                                <p className="text-sm font-black text-emerald-600">{filtered.length ? ((no / filtered.length) * 100).toFixed(1) : 0}%</p>
                                            </div>
                                        </div>
                                    </>
                                );
                            })()}
                        </div>
                    </div>
                </section>

            </main>
        </div>
    );
}
