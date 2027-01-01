"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bold, CheckCircle2, Loader2, Mail, Search, Send, XCircle } from "lucide-react";
import toast, { Toaster } from "react-hot-toast";

const TEST_EMAIL = "zadidsalman@gmail.com";
const MAX_RECIPIENTS = 50;

const DEFAULT_SUBJECT = "Rescheduled Online Interview – Batch Ambassador Recruitment";
const DEFAULT_BODY = `Dear Applicant,

Greetings from the **AUST Environmental and Social Welfare Club**.

Following several requests from applicants who were **unable to attend the previously scheduled interview on Thursday**, the club has decided to provide another opportunity to participate in the selection process.

We are pleased to inform you that an **online interview session** will be arranged **this Saturday, 2 January 2027**, for those who could not attend the previous interview.

All concerned applicants are requested to **join the Messenger group** through the link provided below **before Saturday**. Further instructions regarding the **interview schedule** and **joining procedure** will be communicated through the group.

**Messenger Group Link:**
https://m.me/j/iwBTWRYlt2YEPvH8/?send_source=gc%3Acopy_invite_link_c

Your cooperation and timely participation are highly appreciated.

We look forward to your participation.

Best Regards,
**AUST Environmental and Social Welfare Club**`;

function renderInline(text, keyPrefix) {
    // Split on **bold** first, then linkify https URLs inside each part.
    return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) => {
        const isBold = part.startsWith("**") && part.endsWith("**") && part.length > 4;
        const content = isBold ? part.slice(2, -2) : part;
        const nodes = content.split(/(https:\/\/[^\s]+)/g).map((seg, j) =>
            seg.startsWith("https://") ? (
                <a key={`${keyPrefix}-${i}-${j}`} href={seg} target="_blank" rel="noreferrer" className="text-emerald-700 underline break-all">
                    {seg}
                </a>
            ) : (
                <span key={`${keyPrefix}-${i}-${j}`}>{seg}</span>
            )
        );
        return isBold ? <strong key={`${keyPrefix}-${i}`}>{nodes}</strong> : <span key={`${keyPrefix}-${i}`}>{nodes}</span>;
    });
}

function Preview({ body }) {
    const paragraphs = body.split(/\n{2,}/);
    return (
        <div className="text-sm leading-relaxed text-slate-800">
            {paragraphs.map((para, i) => (
                <p key={i} className="mb-3 last:mb-0">
                    {para.split("\n").map((line, j, arr) => (
                        <span key={j}>
                            {renderInline(line, `p${i}l${j}`)}
                            {j < arr.length - 1 && <br />}
                        </span>
                    ))}
                </p>
            ))}
        </div>
    );
}

export default function MailPage() {
    const router = useRouter();
    const bodyRef = useRef(null);
    const [mode, setMode] = useState("test");
    const [subject, setSubject] = useState(DEFAULT_SUBJECT);
    const [body, setBody] = useState(DEFAULT_BODY);
    const [manual, setManual] = useState("");
    const [applicants, setApplicants] = useState([]);
    const [applicantsLoading, setApplicantsLoading] = useState(false);
    const [applicantsLoaded, setApplicantsLoaded] = useState(false);
    const [search, setSearch] = useState("");
    const [roleFilter, setRoleFilter] = useState("Batch Ambassador");
    const [selected, setSelected] = useState({}); // email -> {email, name}
    const [sending, setSending] = useState(false);
    const [result, setResult] = useState(null);

    useEffect(() => {
        if (mode !== "applicants" || applicantsLoaded || applicantsLoading) return;
        (async () => {
            setApplicantsLoading(true);
            try {
                const res = await fetch("/api/admin/applications");
                if (res.status === 401) {
                    toast.error("Session expired. Please login again.");
                    router.push("/admin/login");
                    return;
                }
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || "Failed to load applicants");
                setApplicants(data.applications || []);
                setApplicantsLoaded(true);
            } catch (err) {
                toast.error(err.message);
            } finally {
                setApplicantsLoading(false);
            }
        })();
    }, [mode, applicantsLoaded, applicantsLoading, router]);

    const manualRecipients = useMemo(() => {
        const seen = new Set();
        return manual
            .split(/[\s,;]+/)
            .map((e) => e.trim().toLowerCase())
            .filter((e) => e && !seen.has(e) && seen.add(e))
            .map((email) => ({ email }));
    }, [manual]);

    const recipients = useMemo(() => {
        if (mode === "test") return [{ email: TEST_EMAIL, name: "Salman Ahmed Zadid" }];
        if (mode === "manual") return manualRecipients;
        return Object.values(selected);
    }, [mode, manualRecipients, selected]);

    const visibleApplicants = useMemo(() => {
        const q = search.trim().toLowerCase();
        return applicants.filter((app) => {
            if (roleFilter !== "All" && app.role !== roleFilter) return false;
            if (!q) return true;
            return [app.name, app.email, app.role, app.semester, app.department, app.status]
                .some((v) => (v || "").toLowerCase().includes(q));
        });
    }, [applicants, search, roleFilter]);

    const toggleApplicant = (app) => {
        const email = (app.email || "").trim().toLowerCase();
        if (!email) return;
        setSelected((prev) => {
            const next = { ...prev };
            if (next[email]) delete next[email];
            else next[email] = { email, name: app.name || "" };
            return next;
        });
    };

    const applyBold = () => {
        const el = bodyRef.current;
        if (!el) return;
        const start = el.selectionStart ?? body.length;
        const end = el.selectionEnd ?? body.length;
        const selectedText = body.slice(start, end) || "bold text";
        const next = `${body.slice(0, start)}**${selectedText}**${body.slice(end)}`;
        setBody(next);
        requestAnimationFrame(() => {
            el.focus();
            el.setSelectionRange(start + 2, start + 2 + selectedText.length);
        });
    };

    const handleSend = async () => {
        if (!subject.trim()) return toast.error("Subject is required");
        if (!body.trim()) return toast.error("Email body is required");
        if (recipients.length === 0) return toast.error("Select at least one recipient");
        if (recipients.length > MAX_RECIPIENTS) {
            return toast.error(`Maximum ${MAX_RECIPIENTS} recipients per send (you selected ${recipients.length})`);
        }
        if (mode !== "test") {
            const ok = confirm(
                `Send this email to ${recipients.length} recipient${recipients.length === 1 ? "" : "s"}?\n\nEach person gets an individual email. This cannot be undone.`
            );
            if (!ok) return;
        }
        const finalSubject = mode === "test" && !subject.trim().startsWith("[TEST]")
            ? `[TEST] ${subject.trim()}`
            : subject.trim();
        setSending(true);
        setResult(null);
        const loadingToast = toast.loading(`Sending to ${recipients.length} recipient${recipients.length === 1 ? "" : "s"}...`);
        try {
            const res = await fetch("/api/admin/mail", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ subject: finalSubject, body, recipients }),
            });
            if (res.status === 401) {
                toast.error("Session expired. Please login again.", { id: loadingToast });
                router.push("/admin/login");
                return;
            }
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to send email");
            setResult(data);
            if (data.failed === 0) toast.success(`Sent to ${data.sent} recipient${data.sent === 1 ? "" : "s"}`, { id: loadingToast });
            else toast.error(`Sent ${data.sent}, failed ${data.failed}`, { id: loadingToast });
        } catch (err) {
            toast.error(err.message, { id: loadingToast });
        } finally {
            setSending(false);
        }
    };

    const modeButton = (value, label) => (
        <button
            key={value}
            onClick={() => setMode(value)}
            className={`px-4 py-2 rounded-xl text-sm font-bold border-2 transition-all ${
                mode === value
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-white text-slate-600 border-slate-200 hover:border-emerald-400"
            }`}
        >
            {label}
        </button>
    );

    return (
        <div className="min-h-screen bg-[#F8FAFC] pb-20 font-sans">
            <Toaster position="top-right" />
            <nav className="bg-white/80 backdrop-blur-md sticky top-0 z-30 border-b border-slate-200">
                <div className="px-4 md:px-10 h-16 flex items-center gap-3">
                    <Link href="/admin/dashboard" className="p-2 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl transition-all">
                        <ArrowLeft className="w-5 h-5" />
                    </Link>
                    <div className="w-9 h-9 bg-emerald-600 rounded-xl shadow-lg shadow-emerald-200 flex items-center justify-center text-white">
                        <Mail className="w-5 h-5" />
                    </div>
                    <h1 className="text-lg font-extrabold text-slate-900 tracking-tight">Mail</h1>
                </div>
            </nav>

            <div className="px-4 md:px-10 py-6 max-w-5xl mx-auto space-y-5">
                {/* Recipients */}
                <section className="bg-white rounded-3xl p-5 shadow-md shadow-slate-200/50 border border-slate-100 space-y-4">
                    <h2 className="text-sm font-black uppercase tracking-widest text-slate-400">Recipients</h2>
                    <div className="flex flex-wrap gap-2">
                        {modeButton("test", "Test to me")}
                        {modeButton("manual", "Manual emails")}
                        {modeButton("applicants", "Applicants")}
                    </div>

                    {mode === "test" && (
                        <p className="text-sm text-slate-600">
                            Sends only to <strong>{TEST_EMAIL}</strong>, subject prefixed with <strong>[TEST]</strong>.
                        </p>
                    )}

                    {mode === "manual" && (
                        <textarea
                            value={manual}
                            onChange={(e) => setManual(e.target.value)}
                            rows={3}
                            placeholder={"one@example.com, two@example.com\nthree@example.com"}
                            className="w-full border-2 border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-500"
                        />
                    )}

                    {mode === "applicants" && (
                        <div className="space-y-3">
                            <div className="flex flex-col sm:flex-row gap-2">
                                <div className="relative flex-1">
                                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                    <input
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                        placeholder="Search name, email, semester..."
                                        className="w-full border-2 border-slate-200 rounded-xl pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-emerald-500"
                                    />
                                </div>
                                <select
                                    value={roleFilter}
                                    onChange={(e) => setRoleFilter(e.target.value)}
                                    className="border-2 border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-700 focus:outline-none focus:border-emerald-500"
                                >
                                    <option value="Batch Ambassador">Batch Ambassador</option>
                                    <option value="Junior Executive">Junior Executive</option>
                                    <option value="All">All roles</option>
                                </select>
                            </div>
                            {applicantsLoading ? (
                                <p className="flex items-center gap-2 text-sm text-slate-500 py-4">
                                    <Loader2 className="w-4 h-4 animate-spin" /> Loading applicants...
                                </p>
                            ) : (
                                <div className="max-h-72 overflow-y-auto border border-slate-100 rounded-2xl divide-y divide-slate-100">
                                    {visibleApplicants.length === 0 && (
                                        <p className="text-sm text-slate-400 p-4">No applicants match.</p>
                                    )}
                                    {visibleApplicants.map((app) => {
                                        const email = (app.email || "").trim().toLowerCase();
                                        const checked = !!selected[email];
                                        return (
                                            <label
                                                key={app._id || email}
                                                className={`flex items-start gap-3 px-3 py-2.5 cursor-pointer hover:bg-emerald-50/60 ${checked ? "bg-emerald-50" : ""}`}
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() => toggleApplicant(app)}
                                                    className="mt-1 w-4 h-4 accent-emerald-600 shrink-0"
                                                />
                                                <span className="min-w-0">
                                                    <span className="block text-sm font-bold text-slate-800 truncate">{app.name || "—"}</span>
                                                    <span className="block text-xs text-slate-500 break-all">
                                                        {app.email} · {app.role || "—"}{app.semester ? ` · ${app.semester}` : ""}{app.status ? ` · ${app.status}` : ""}
                                                    </span>
                                                </span>
                                            </label>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    <div className="text-sm text-slate-600">
                        <strong className="text-slate-900">{recipients.length}</strong> recipient{recipients.length === 1 ? "" : "s"} selected
                        {recipients.length > MAX_RECIPIENTS && (
                            <span className="text-red-600 font-bold"> — over the {MAX_RECIPIENTS} limit</span>
                        )}
                        {recipients.length > 0 && (
                            <span className="block mt-1 text-xs text-slate-500 break-all">
                                {recipients.map((r) => r.email).join(", ")}
                            </span>
                        )}
                    </div>
                </section>

                {/* Compose */}
                <section className="bg-white rounded-3xl p-5 shadow-md shadow-slate-200/50 border border-slate-100 space-y-4">
                    <h2 className="text-sm font-black uppercase tracking-widest text-slate-400">Compose</h2>
                    <input
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="Subject"
                        className="w-full border-2 border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold focus:outline-none focus:border-emerald-500"
                    />
                    <div>
                        <div className="flex items-center gap-2 mb-2">
                            <button
                                onClick={applyBold}
                                title="Wrap selection in **bold**"
                                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-700 transition-all"
                            >
                                <Bold className="w-3.5 h-3.5" /> Bold
                            </button>
                            <span className="text-xs text-slate-400">Select text, then Bold. Or type **text** directly.</span>
                        </div>
                        <textarea
                            ref={bodyRef}
                            value={body}
                            onChange={(e) => setBody(e.target.value)}
                            rows={16}
                            className="w-full border-2 border-slate-200 rounded-xl px-3 py-2.5 text-sm leading-relaxed focus:outline-none focus:border-emerald-500"
                        />
                    </div>
                    <div>
                        <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-2">Preview</h3>
                        <div className="border border-slate-100 rounded-2xl bg-slate-50/60 p-4">
                            <p className="text-sm font-black text-slate-900 mb-3">
                                {mode === "test" && !subject.trim().startsWith("[TEST]") ? `[TEST] ${subject}` : subject}
                            </p>
                            <Preview body={body} />
                        </div>
                    </div>
                    <button
                        onClick={handleSend}
                        disabled={sending || recipients.length === 0}
                        className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 text-white text-sm font-black shadow-lg shadow-emerald-200 hover:bg-emerald-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                        {mode === "test" ? "Send test to me" : `Send to ${recipients.length} recipient${recipients.length === 1 ? "" : "s"}`}
                    </button>
                </section>

                {/* Result */}
                {result && (
                    <section className="bg-white rounded-3xl p-5 shadow-md shadow-slate-200/50 border border-slate-100 space-y-2">
                        <h2 className="text-sm font-black uppercase tracking-widest text-slate-400">
                            Result — sent {result.sent}/{result.total}
                        </h2>
                        {(result.results || []).map((r) => (
                            <p key={r.email} className="flex items-center gap-2 text-sm">
                                {r.ok
                                    ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                    : <XCircle className="w-4 h-4 text-red-500 shrink-0" />}
                                <span className="break-all">{r.email}{r.ok ? "" : ` — ${r.error || "failed"}`}</span>
                            </p>
                        ))}
                    </section>
                )}
            </div>
        </div>
    );
}
