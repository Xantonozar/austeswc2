'use client';

import { useRef, useState } from 'react';
import toast, { Toaster } from 'react-hot-toast';
import {
    User, Building2, Calendar, Users, Upload, Loader2,
    X, CheckCircle, AlertCircle, ChevronDown, Image as ImageIcon
} from 'lucide-react';

const DEPARTMENTS = ['CSE', 'EEE', 'CE', 'ME', 'IPE', 'TE', 'Architecture', 'BBA'];
const YEAR_SEMESTERS = ['1-1', '1-2', '2-1', '2-2', '3-1', '3-2', '4-1', '4-2', '5-1', '5-2'];
const SECTIONS = ['A-1', 'A-2', 'B-1', 'B-2', 'C-1', 'C-2', 'D-1', 'D-2'];

export default function CollectRoutinePage() {
    const [form, setForm] = useState({ name: '', department: '', yearSemester: '', section: '' });
    const [routineImageUrl, setRoutineImageUrl] = useState('');
    const [routinePublicId, setRoutinePublicId] = useState('');
    const [isUploading, setIsUploading] = useState(false);
    const [errors, setErrors] = useState({});
    const [formError, setFormError] = useState('');
    const [loading, setLoading] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const fileInputRef = useRef(null);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm(prev => {
            const next = { ...prev, [name]: value };
            if (name === 'department' && value !== 'Architecture' && next.yearSemester.startsWith('5')) {
                next.yearSemester = '';
            }
            // BBA has no section / lab group.
            if (name === 'department' && value === 'BBA') {
                next.section = '';
            }
            return next;
        });
        if (errors[name]) setErrors(prev => ({ ...prev, [name]: '' }));
        if (name === 'department' && value === 'BBA' && errors.section) {
            setErrors(prev => ({ ...prev, section: '' }));
        }
        setFormError('');
    };

    const handleRoutineChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            setErrors(prev => ({ ...prev, routine: 'Please select an image file' }));
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            setErrors(prev => ({ ...prev, routine: 'Image must be under 5MB' }));
            return;
        }

        setIsUploading(true);
        setErrors(prev => ({ ...prev, routine: '' }));

        try {
            const signRes = await fetch('/api/cloudinary/sign', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ folder: 'eswc_routine_collect' })
            });
            if (!signRes.ok) throw new Error('sign failed');
            const signData = await signRes.json();

            // Upload the original file — no downscaling, the routine must stay
            // readable for extraction.
            const uploadForm = new FormData();
            uploadForm.append('file', file);
            uploadForm.append('folder', signData.folder);
            uploadForm.append('timestamp', signData.timestamp);
            uploadForm.append('api_key', signData.apiKey);
            uploadForm.append('signature', signData.signature);

            const uploadRes = await fetch(
                `https://api.cloudinary.com/v1_1/${signData.cloudName}/image/upload`,
                { method: 'POST', body: uploadForm }
            );
            if (!uploadRes.ok) throw new Error('upload failed');

            const result = await uploadRes.json();
            setRoutineImageUrl(result.secure_url);
            setRoutinePublicId(result.public_id);
            toast.success('Routine uploaded!');
        } catch {
            setRoutineImageUrl('');
            setRoutinePublicId('');
            setErrors(prev => ({ ...prev, routine: 'Failed to upload routine. Please try again' }));
            toast.error('Upload failed');
        } finally {
            setIsUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const removeRoutine = () => {
        setRoutineImageUrl('');
        setRoutinePublicId('');
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const validate = () => {
        const next = {};
        if (!form.name.trim()) next.name = 'Name is required';
        if (!form.department) next.department = 'Select your department';
        if (!form.yearSemester) next.yearSemester = 'Select your year-semester';
        if (form.department !== 'BBA' && !form.section) next.section = 'Select your section / lab group';
        if (!routineImageUrl) next.routine = 'Upload your routine image';
        setErrors(next);
        return Object.keys(next).length === 0;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setFormError('');
        if (!validate()) return;

        setLoading(true);
        try {
            const res = await fetch('/api/collect-routine', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...form,
                    name: form.name.trim(),
                    section: form.department === 'BBA' ? '' : form.section,
                    routineImageUrl,
                    routinePublicId,
                })
            });
            const data = await res.json().catch(() => ({}));

            if (!res.ok) {
                if (data.fieldErrors) setErrors(prev => ({ ...prev, ...data.fieldErrors }));
                setFormError(data.error || 'Failed to submit. Please try again');
                return;
            }
            setSubmitted(true);
        } catch {
            setFormError('Network error. Please check your connection and try again');
        } finally {
            setLoading(false);
        }
    };

    const resetForm = () => {
        setForm({ name: '', department: '', yearSemester: '', section: '' });
        removeRoutine();
        setErrors({});
        setFormError('');
        setSubmitted(false);
    };

    const inputClass = 'w-full px-4 py-3 rounded-xl border border-slate-200 bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all';
    const fieldClass = (field, extra = '') =>
        `${inputClass} ${extra} ${errors[field] ? 'border-red-500 focus:ring-red-500 focus:border-red-500' : ''}`.trim();
    const labelClass = 'block text-xs font-semibold mb-1.5 ml-1 text-slate-600';
    const errorText = (field) => errors[field] ? (
        <p className="flex items-center gap-1 text-xs font-semibold text-red-600 mt-1.5 ml-1">
            <AlertCircle className="w-3 h-3" /> {errors[field]}
        </p>
    ) : null;

    if (submitted) {
        return (
            <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-6 font-sans">
                <Toaster position="top-center" />
                <div className="bg-white p-10 rounded-[2rem] shadow-xl max-w-lg w-full text-center">
                    <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-6">
                        <CheckCircle className="w-10 h-10 text-emerald-600" />
                    </div>
                    <h1 className="text-2xl font-bold text-slate-900 mb-2">Routine Received!</h1>
                    <p className="text-slate-500 mb-8">
                        Thank you, {form.name.trim()}. Your Spring 2026 routine has been submitted.
                    </p>
                    <button
                        onClick={resetForm}
                        className="bg-emerald-600 text-white font-bold py-3 px-8 rounded-full hover:bg-emerald-700 transition-colors"
                    >
                        Submit another routine
                    </button>
                </div>
            </div>
        );
    }

    const yearOptions = YEAR_SEMESTERS.filter(y => form.department === 'Architecture' || !y.startsWith('5'));
    const isBBA = form.department === 'BBA';

    return (
        <div className="min-h-screen bg-[#F8FAFC] py-8 px-4 sm:px-6 font-sans">
            <Toaster position="top-center" />
            <div className="max-w-xl mx-auto">
                <div className="text-center mb-6">
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 mb-1">AUSTESWC</p>
                    <h1 className="text-3xl font-bold text-slate-900">Class Routine Collection</h1>
                    <p className="text-slate-500 mt-2">Spring 2026 — share your class routine with us.</p>
                </div>

                <form onSubmit={handleSubmit} noValidate className="bg-white rounded-[2rem] shadow-xl p-6 sm:p-8 space-y-5">
                    <div>
                        <label htmlFor="name" className={labelClass}>Full Name *</label>
                        <div className="relative">
                            <User className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                            <input
                                id="name" name="name" type="text" autoComplete="name"
                                value={form.name} onChange={handleChange}
                                placeholder="Your full name"
                                className={fieldClass('name', 'pl-11')}
                            />
                        </div>
                        {errorText('name')}
                    </div>

                    <div>
                        <label htmlFor="department" className={labelClass}>Department *</label>
                        <div className="relative">
                            <Building2 className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                            <select
                                id="department" name="department"
                                value={form.department} onChange={handleChange}
                                className={fieldClass('department', 'pl-11 appearance-none pr-10')}
                            >
                                <option value="">Select department</option>
                                {DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
                            </select>
                            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                        {errorText('department')}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                        <div>
                            <label htmlFor="yearSemester" className={labelClass}>Year-Semester *</label>
                            <div className="relative">
                                <Calendar className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                                <select
                                    id="yearSemester" name="yearSemester"
                                    value={form.yearSemester} onChange={handleChange}
                                    className={fieldClass('yearSemester', 'pl-11 appearance-none pr-10')}
                                >
                                    <option value="">Select</option>
                                    {yearOptions.map(y => (
                                        <option key={y} value={y}>Year {y.split('-')[0]}, Semester {y.split('-')[1]}</option>
                                    ))}
                                </select>
                                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                            </div>
                            {errorText('yearSemester')}
                        </div>

                        <div>
                            <label htmlFor="section" className={labelClass}>Section / Lab Group{isBBA ? '' : ' *'}</label>
                            <div className="relative">
                                <Users className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                                <select
                                    id="section" name="section"
                                    value={isBBA ? '' : form.section} onChange={handleChange}
                                    disabled={isBBA}
                                    className={`${fieldClass('section', 'pl-11 appearance-none pr-10')} ${isBBA ? 'bg-slate-50 text-slate-400 cursor-not-allowed' : ''}`}
                                >
                                    <option value="">{isBBA ? 'Not applicable' : 'Select'}</option>
                                    {SECTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                                </select>
                                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                            </div>
                            {isBBA ? (
                                <p className="text-xs font-semibold text-slate-400 mt-1.5 ml-1">BBA — no section needed</p>
                            ) : errorText('section')}
                        </div>
                    </div>

                    <div>
                        <label className={labelClass}>Class Routine *</label>
                        <p className="text-xs text-slate-500 mb-2 ml-1">
                            Upload your full IUMS routine as a clear screenshot — no cropping, no overlay on top.
                        </p>
                        {routineImageUrl ? (
                            <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={routineImageUrl} alt="Your routine" className="w-full max-h-72 object-contain" />
                                <button
                                    type="button" onClick={removeRoutine} aria-label="Remove routine"
                                    className="absolute top-2 right-2 bg-white/90 hover:bg-red-50 text-slate-500 hover:text-red-600 p-1.5 rounded-full shadow transition-colors"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                                <div className="px-4 py-2.5 bg-emerald-50 text-emerald-700 text-sm font-semibold flex items-center gap-2">
                                    <CheckCircle className="w-4 h-4" /> Routine uploaded
                                </div>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                disabled={isUploading}
                                className={`w-full border-2 border-dashed rounded-xl py-8 flex flex-col items-center justify-center gap-3 transition-all disabled:opacity-60 ${errors.routine ? 'border-red-400 text-red-500' : 'border-slate-200 hover:border-emerald-400 text-slate-400 hover:text-emerald-600'}`}
                            >
                                {isUploading ? (
                                    <>
                                        <Loader2 className="w-8 h-8 animate-spin" />
                                        <span className="text-sm font-semibold">Uploading routine...</span>
                                    </>
                                ) : (
                                    <>
                                        <span className="w-12 h-12 rounded-full bg-slate-50 flex items-center justify-center">
                                            <Upload className="w-5 h-5" />
                                        </span>
                                        <span className="text-sm font-semibold flex items-center gap-2">
                                            <ImageIcon className="w-4 h-4" /> Upload routine image
                                        </span>
                                        <span className="text-xs">JPG / PNG, under 5MB</span>
                                    </>
                                )}
                            </button>
                        )}
                        <input
                            ref={fileInputRef} type="file" accept="image/*" className="hidden"
                            onChange={handleRoutineChange} disabled={isUploading}
                        />
                        {errorText('routine')}
                    </div>

                    {formError && (
                        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                            {formError}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={loading || isUploading || !routineImageUrl}
                        className="w-full bg-slate-900 text-white font-bold py-4 rounded-xl hover:bg-slate-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
                        {loading ? 'Submitting...' : 'Submit Routine'}
                    </button>
                    {!routineImageUrl && !isUploading && (
                        <p className="text-center text-xs text-slate-400">Upload your routine above to enable submit.</p>
                    )}
                </form>
            </div>
        </div>
    );
}
