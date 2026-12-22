"use client";

import { useState, useRef } from "react";
import { motion } from "framer-motion";
import { Loader2, ArrowRight, CheckCircle, Upload, X, ImageIcon } from "lucide-react";
import Link from "next/link";
import toast, { Toaster } from "react-hot-toast";
import confetti from "canvas-confetti";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const SKILL_OPTIONS = ["Poster Design", "Video Editing", "Hosting/Anchoring", "Social Media", "Photography", "Content Writing", "Other"];

export default function BatchAmbassadorApplyPage() {
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(false);
    const [imageFile, setImageFile] = useState(null);
    const [imagePreview, setImagePreview] = useState(null);
    const [imageUrl, setImageUrl] = useState(null);
    const [imageUploading, setImageUploading] = useState(false);
    const [imageUploadFailed, setImageUploadFailed] = useState(false);
    const fileInputRef = useRef(null);
    const uploadTokenRef = useRef(0);
    const submittingRef = useRef(false);
    const [fieldErrors, setFieldErrors] = useState({});
    const [submitError, setSubmitError] = useState("");
    const [formData, setFormData] = useState({
        name: "",
        email: "",
        phone: "",
        studentId: "",
        department: "CSE",
        semester: "1-1",
        section: "",
        bloodGroup: "",
        role: "Batch Ambassador",
        experience: "",
        motivation: "",
        convinceStrategy: "",
        fbLink: "",
        isOtherClubAmbassador: "No",
        skills: [],
        otherSkills: "",
        agreedToTerms: false
    });

    const yearOptions = ["1-1", "1-2", "2-1", "2-2", "3-1", "3-2", "4-1", "4-2", "5-1", "5-2"];
    const labGroups = ["A-1", "A-2", "B-1", "B-2", "C-1", "C-2", "D-1", "D-2"];

    const clearFieldError = (field) => {
        setFieldErrors(prev => {
            if (!prev[field]) return prev;
            const next = { ...prev };
            delete next[field];
            return next;
        });
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        clearFieldError(name);
        if (name === 'department') clearFieldError('section');
        setFormData(prev => {
            const next = { ...prev, [name]: value };

            if (name === 'department' && value !== 'EEE' && ['D-1', 'D-2'].includes(next.section)) {
                next.section = '';
            }
            return next;
        });
    };

    const toggleSkill = (skill) => {
        if (skill === "Other") clearFieldError('otherSkills');
        setFormData(prev => {
            const selected = prev.skills.includes(skill);
            return {
                ...prev,
                skills: selected
                    ? prev.skills.filter(s => s !== skill)
                    : [...prev.skills, skill],
                // Clear the Other text when Other is unchecked
                otherSkills: skill === "Other" && selected ? "" : prev.otherSkills
            };
        });
    };

    const startImageUpload = async (file) => {
        const token = ++uploadTokenRef.current;
        setImageUploading(true);
        setImageUploadFailed(false);
        setImageUrl(null);
        toast.loading('Uploading photo...', { id: 'img-upload' });
        try {
            const url = await uploadToCloudinary(file);
            if (uploadTokenRef.current !== token) return; // a newer selection replaced this one
            setImageUrl(url);
            clearFieldError('imageUrl');
            toast.success('Photo uploaded!', { id: 'img-upload' });
        } catch (err) {
            if (uploadTokenRef.current !== token) return;
            setImageUrl(null);
            setImageUploadFailed(true);
            const message = err?.message || 'Failed to upload photo. Please try again.';
            setFieldErrors(prev => ({ ...prev, imageUrl: message }));
            toast.error(message, { id: 'img-upload' });
        } finally {
            if (uploadTokenRef.current === token) setImageUploading(false);
        }
    };

    const handleImageChange = (e) => {
        const file = e.target.files[0];
        // Reset so selecting the same file again still triggers onChange (retry path)
        e.target.value = '';
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            const message = 'Please select a valid image file (PNG, JPG or WEBP).';
            setFieldErrors(prev => ({ ...prev, imageUrl: message }));
            toast.error(message);
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            const message = 'Image must be smaller than 5MB.';
            setFieldErrors(prev => ({ ...prev, imageUrl: message }));
            toast.error(message);
            return;
        }
        clearFieldError('imageUrl');
        setImageFile(file);
        setImagePreview(URL.createObjectURL(file));
        // Upload immediately on select — submit only sends the stored URL
        startImageUpload(file);
    };

    const removeImage = () => {
        uploadTokenRef.current++; // invalidate any in-flight upload
        setImageFile(null);
        setImagePreview(null);
        setImageUrl(null);
        setImageUploading(false);
        setImageUploadFailed(false);
        clearFieldError('imageUrl');
        toast.dismiss('img-upload');
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const uploadToCloudinary = async (file) => {
        let signRes;
        try {
            signRes = await fetch('/api/cloudinary/sign', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ folder: 'eswc_applications' })
            });
        } catch {
            throw new Error('Could not start photo upload. Check your connection and try again.');
        }
        let signData = null;
        try { signData = await signRes.json(); } catch { signData = null; }
        if (!signRes.ok || !signData?.signature || !signData?.cloudName || !signData?.apiKey) {
            throw new Error('Could not start photo upload. Please try again.');
        }
        const { timestamp, signature, folder, apiKey, cloudName } = signData;

        const uploadForm = new FormData();
        uploadForm.append('file', file);
        uploadForm.append('api_key', apiKey);
        uploadForm.append('timestamp', timestamp);
        uploadForm.append('signature', signature);
        uploadForm.append('folder', folder);

        let uploadRes;
        try {
            uploadRes = await fetch(
                `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
                { method: 'POST', body: uploadForm }
            );
        } catch {
            throw new Error('Photo upload failed. Check your connection and try again.');
        }
        let uploadData = null;
        try { uploadData = await uploadRes.json(); } catch { uploadData = null; }
        if (!uploadRes.ok || !uploadData?.secure_url) {
            throw new Error('Photo upload failed. Please try again with a different photo.');
        }
        return uploadData.secure_url;
    };

    const validateForm = () => {
        const errors = {};
        if (!formData.name.trim()) errors.name = 'Please enter your full name.';
        if (!formData.email.trim()) errors.email = 'Please enter your Gmail address.';
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) errors.email = 'Please enter a valid email address.';
        const phoneDigits = formData.phone.replace(/\D/g, '');
        if (!formData.phone.trim()) errors.phone = 'Please enter your phone number.';
        else if (phoneDigits.length < 11 || phoneDigits.length > 15) errors.phone = 'Please enter a valid phone number.';
        if (!formData.studentId.trim()) errors.studentId = 'Please enter your student ID.';
        if (!formData.department) errors.department = 'Please select your department.';
        if (!formData.semester) errors.semester = 'Please select your year-semester.';
        if (formData.department !== 'BBA' && !formData.section) errors.section = 'Please select your lab group / section.';
        if (!formData.bloodGroup) errors.bloodGroup = 'Please select your blood group.';
        if (!formData.fbLink.trim()) {
            errors.fbLink = 'Please enter your Facebook ID link.';
        } else {
            let hostname = '';
            try { hostname = new URL(formData.fbLink.trim()).hostname.toLowerCase(); } catch { hostname = ''; }
            if (!/(^|\.)facebook\.com$/.test(hostname) && !/(^|\.)fb\.(com|me)$/.test(hostname)) {
                errors.fbLink = 'Please enter a valid Facebook ID link.';
            }
        }
        if (!formData.motivation.trim()) errors.motivation = 'Please tell us why you want to be a Batch Ambassador.';
        if (!formData.convinceStrategy.trim()) errors.convinceStrategy = 'Please tell us how you will reach your batchmates.';
        if (!['Yes', 'No'].includes(formData.isOtherClubAmbassador)) errors.isOtherClubAmbassador = 'Please select Yes or No.';
        if (formData.skills.includes("Other") && !formData.otherSkills.trim()) errors.otherSkills = 'Please write your other skill(s).';
        if (imageUploading) errors.imageUrl = 'Please wait, your photo is still uploading.';
        else if (!imageUrl) errors.imageUrl = 'Please upload a photo first.';
        if (!formData.agreedToTerms) errors.agreedToTerms = 'Please accept the declaration to submit.';
        return errors;
    };

    const showFieldErrors = (errors) => {
        setFieldErrors(errors);
        const order = ['name','email','phone','studentId','department','semester','section','bloodGroup','fbLink','isOtherClubAmbassador','motivation','convinceStrategy','otherSkills','imageUrl','agreedToTerms'];
        const first = order.find(field => errors[field]) || Object.keys(errors)[0];
        if (first) {
            requestAnimationFrame(() => {
                const el = document.getElementById(`field-${first}`);
                if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    if (typeof el.focus === 'function') el.focus({ preventScroll: true });
                }
            });
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submittingRef.current) return;
        setSubmitError("");

        const errors = validateForm();
        if (Object.keys(errors).length > 0) {
            showFieldErrors(errors);
            toast.error("Please fix the highlighted fields and try again.");
            return;
        }
        setFieldErrors({});

        submittingRef.current = true;
        setLoading(true);
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000);
        try {
            const res = await fetch("/api/applications/apply", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...formData, imageUrl }),
                signal: controller.signal,
            });

            let data = null;
            try {
                const text = await res.text();
                data = text ? JSON.parse(text) : null;
            } catch {
                data = null;
            }

            if (res.ok && data?.success !== false) {
                setSuccess(true);
                toast.success(data?.message || "Application submitted successfully!");
                confetti({
                    particleCount: 150,
                    spread: 70,
                    origin: { y: 0.6 },
                    colors: ['#059669', '#10B981', '#34D399', '#A7F3D0'] // Emerald shades
                });
                return;
            }

            const serverErrors = data?.errors && typeof data.errors === 'object' ? data.errors : null;
            if (res.status === 409) {
                const message = data?.message || "You have already applied with this student ID.";
                setSubmitError(message);
                showFieldErrors(serverErrors || { studentId: message });
                toast.error(message);
            } else if (serverErrors && Object.keys(serverErrors).length > 0) {
                showFieldErrors(serverErrors);
                toast.error(data?.message || "Please fix the highlighted fields and try again.");
            } else if (res.status >= 500) {
                const message = data?.message || "The server could not process your application right now. Your form is saved here — please try again in a few minutes.";
                setSubmitError(message);
                toast.error(message);
            } else if (!data) {
                const message = "The server sent an unexpected response. Your form is saved here — please try again.";
                setSubmitError(message);
                toast.error(message);
            } else {
                const message = data.message || "Failed to submit application. Please check the form and try again.";
                setSubmitError(message);
                toast.error(message);
            }
        } catch (error) {
            console.error("Error submitting application:", error);
            const message = error?.name === 'AbortError'
                ? "The request timed out. Check your connection and try again — your form is saved here."
                : "Could not reach the server. Check your connection and try again — your form is saved here.";
            setSubmitError(message);
            toast.error(message);
        } finally {
            clearTimeout(timeoutId);
            submittingRef.current = false;
            setLoading(false);
        }
    };

    if (success) {
        return (
            <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-6">
                <motion.div
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="bg-white p-10 rounded-[2rem] shadow-xl max-w-lg w-full text-center"
                >
                    <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-6">
                        <CheckCircle className="w-10 h-10 text-emerald-600" />
                    </div>
                    <h2 className="text-3xl font-black text-slate-900 mb-4">Application Received!</h2>
                    <p className="text-slate-600 mb-8">
                        Thank you for applying to be a Batch Ambassador of AUSTESWC. Our team will review your application and get back to you soon.
                    </p>
                    <Link href="/">
                        <button className="bg-emerald-600 text-white font-bold py-3 px-8 rounded-full hover:bg-emerald-700 transition-colors inline-flex items-center gap-2">
                            Return Home <ArrowRight className="w-5 h-5" />
                        </button>
                    </Link>
                </motion.div>
            </div>
        );
    }

    const inputClass = "w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all";
    const labelClass = "block text-sm font-bold text-slate-700 mb-2";
    const fieldClass = (field, extra = "") => `${inputClass} ${extra} ${fieldErrors[field] ? 'border-red-500 focus:ring-red-500 focus:border-red-500' : ''}`.trim();
    const renderFieldError = (field) => fieldErrors[field] ? (
        <p className="mt-1.5 text-sm font-semibold text-red-600">{fieldErrors[field]}</p>
    ) : null;
    const itemVariants = { hidden: { opacity: 0, y: 15 }, visible: { opacity: 1, y: 0 } };

    return (
        <div className="min-h-screen bg-[#F8FAFC] py-8 px-4 sm:px-6 lg:px-8 font-sans">
            <Toaster position="top-center" />
            <div className="max-w-3xl mx-auto">
                <div className="text-center mb-6">
                    <h1 className="text-3xl font-black text-emerald-700 tracking-tight mb-1">Batch Ambassador Application</h1>
                    <p className="text-sm text-slate-500">Apply to be a Batch Ambassador of AUST Environmental &amp; Social Welfare Club (AUSTESWC).</p>
                </div>

                <motion.div
                    initial="hidden"
                    animate="visible"
                    variants={{
                        hidden: { opacity: 0, y: 20 },
                        visible: {
                            opacity: 1,
                            y: 0,
                            transition: {
                                staggerChildren: 0.1
                            }
                        }
                    }}
                    className="bg-white rounded-[2rem] shadow-xl overflow-hidden"
                >
                    <div className="p-6 md:p-8">
                        <form onSubmit={handleSubmit} noValidate className="space-y-4">

                            <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className={labelClass}>Full Name *</label>
                                    <input
                                        type="text" id="field-name" name="name" required
                                        value={formData.name} onChange={handleChange}
                                        className={fieldClass('name')}
                                        placeholder="Your full name"
                                    />
                                    {renderFieldError('name')}
                                </div>
                                <div>
                                    <label className={labelClass}>Gmail *</label>
                                    <input
                                        type="email" id="field-email" name="email" required
                                        value={formData.email} onChange={handleChange}
                                        className={fieldClass('email')}
                                        placeholder="you@gmail.com"
                                    />
                                    {renderFieldError('email')}
                                </div>
                            </motion.div>

                            <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className={labelClass}>Phone Number *</label>
                                    <input
                                        type="tel" id="field-phone" name="phone" required
                                        value={formData.phone} onChange={handleChange}
                                        className={fieldClass('phone')}
                                        placeholder="01XXXXXXXXX"
                                    />
                                    {renderFieldError('phone')}
                                </div>
                                <div>
                                    <label className={labelClass}>Student ID *</label>
                                    <input
                                        type="text" id="field-studentId" name="studentId" required
                                        value={formData.studentId} onChange={handleChange}
                                        className={fieldClass('studentId')}
                                        placeholder="e.g. 21010XXXX"
                                    />
                                    {renderFieldError('studentId')}
                                </div>
                            </motion.div>

                            <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className={labelClass}>Department *</label>
                                    <select
                                        id="field-department" name="department" required
                                        value={formData.department} onChange={handleChange}
                                        className={fieldClass('department')}
                                    >
                                        <option value="CSE">CSE</option>
                                        <option value="EEE">EEE</option>
                                        <option value="CE">CE</option>
                                        <option value="ME">ME</option>
                                        <option value="IPE">IPE</option>
                                        <option value="TE">TE</option>
                                        <option value="Architecture">Architecture</option>
                                        <option value="BBA">BBA</option>
                                    </select>
                                    {renderFieldError('department')}
                                </div>
                                <div>
                                    <label className={labelClass}>Year-Semester *</label>
                                    <select
                                        id="field-semester" name="semester" required
                                        value={formData.semester} onChange={handleChange}
                                        className={fieldClass('semester')}
                                    >
                                        <option value="">Select Year-Semester</option>
                                        {yearOptions.map(opt => (
                                            <option key={opt} value={opt}>{opt}</option>
                                        ))}
                                    </select>
                                    {renderFieldError('semester')}
                                </div>
                            </motion.div>

                            <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {formData.department !== 'BBA' && (
                                    <div>
                                        <label className={labelClass}>Lab Group / Section *</label>
                                        <select
                                            id="field-section" name="section" required
                                            value={formData.section} onChange={handleChange}
                                            className={fieldClass('section')}
                                        >
                                            <option value="">Select Lab Group</option>
                                            {labGroups.map(grp => {
                                                const isDisabled = ['D-1', 'D-2'].includes(grp) && formData.department !== 'EEE';
                                                if (isDisabled) return null;
                                                return <option key={grp} value={grp}>{grp}</option>;
                                            })}
                                        </select>
                                        {renderFieldError('section')}
                                    </div>
                                )}
                                <div>
                                    <label className={labelClass}>Blood Group *</label>
                                    <select
                                        id="field-bloodGroup" name="bloodGroup" required
                                        value={formData.bloodGroup} onChange={handleChange}
                                        className={fieldClass('bloodGroup')}
                                    >
                                        <option value="">Select Blood Group</option>
                                        {BLOOD_GROUPS.map(bg => (
                                            <option key={bg} value={bg}>{bg}</option>
                                        ))}
                                    </select>
                                        {renderFieldError('bloodGroup')}
                                </div>
                            </motion.div>

                            <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className={labelClass}>Facebook ID Link *</label>
                                    <input
                                        type="url" id="field-fbLink" name="fbLink" required
                                        value={formData.fbLink} onChange={handleChange}
                                        className={fieldClass('fbLink')}
                                        placeholder="https://facebook.com/your.profile"
                                    />
                                    {renderFieldError('fbLink')}
                                </div>
                                <div>
                                    <label className={labelClass}>Are you a Batch Ambassador of any other club? *</label>
                                    <select
                                        id="field-isOtherClubAmbassador" name="isOtherClubAmbassador" required
                                        value={formData.isOtherClubAmbassador} onChange={handleChange}
                                        className={fieldClass('isOtherClubAmbassador')}
                                    >
                                        <option value="No">No</option>
                                        <option value="Yes">Yes</option>
                                    </select>
                                    {renderFieldError('isOtherClubAmbassador')}
                                </div>
                            </motion.div>

                            <motion.div variants={itemVariants}>
                                <label className={labelClass}>Past Experiences (Optional)</label>
                                <textarea
                                    name="experience" rows="2"
                                    value={formData.experience} onChange={handleChange}
                                    className={`${inputClass} resize-none`}
                                    placeholder="Any previous experience in volunteering, clubs, etc. (optional)"
                                ></textarea>
                            </motion.div>

                            <motion.div variants={itemVariants}>
                                <label className={labelClass}>Why do you want to be a Batch Ambassador of AUSTESWC? *</label>
                                <textarea
                                    id="field-motivation" name="motivation" required rows="4"
                                    value={formData.motivation} onChange={handleChange}
                                    className={fieldClass('motivation', 'resize-none')}
                                    placeholder="Tell us why you want to represent your batch for AUSTESWC..."
                                ></textarea>
                                {renderFieldError('motivation')}
                            </motion.div>

                            <motion.div variants={itemVariants}>
                                <label className={labelClass}>How will you convince/reach your batchmates to join ESWC events? *</label>
                                <textarea
                                    id="field-convinceStrategy" name="convinceStrategy" required rows="4"
                                    value={formData.convinceStrategy} onChange={handleChange}
                                    className={fieldClass('convinceStrategy', 'resize-none')}
                                    placeholder="How will you spread the word and bring your batchmates to ESWC events?"
                                ></textarea>
                                {renderFieldError('convinceStrategy')}
                            </motion.div>

                            <motion.div variants={itemVariants}>
                                <label className={labelClass}>Skills (Optional)</label>
                                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                                    {SKILL_OPTIONS.map(skill => (
                                        <label
                                            key={skill}
                                            className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border cursor-pointer transition-all text-sm font-semibold ${formData.skills.includes(skill) ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-slate-200 text-slate-600 hover:border-emerald-300'}`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={formData.skills.includes(skill)}
                                                onChange={() => toggleSkill(skill)}
                                                className="accent-emerald-600"
                                            />
                                            {skill}
                                        </label>
                                    ))}
                                </div>
                                {formData.skills.includes("Other") && (
                                    <>
                                        <textarea
                                            id="field-otherSkills" name="otherSkills" required rows="3" maxLength="500"
                                            value={formData.otherSkills} onChange={handleChange}
                                            className={fieldClass('otherSkills', 'resize-none mt-3')}
                                            placeholder="Write your other skill(s)..."
                                        ></textarea>
                                        {renderFieldError('otherSkills')}
                                    </>
                                )}
                            </motion.div>

                            {/* Photo Upload */}
                            <motion.div variants={itemVariants} id="field-imageUrl">
                                <label className={labelClass}>Your Photo *</label>
                                <p className="text-xs text-slate-500 mb-2">Please upload a clear, formal photo with your face visible — it may be used in the Batch Ambassador reveal post.</p>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/*"
                                    onChange={handleImageChange}
                                    className="hidden"
                                />
                                {!imagePreview ? (
                                    <button
                                        type="button"
                                        onClick={() => fileInputRef.current?.click()}
                                        className="w-full border-2 border-dashed border-slate-200 hover:border-emerald-400 rounded-xl py-8 flex flex-col items-center justify-center gap-3 text-slate-400 hover:text-emerald-600 transition-all group"
                                    >
                                        <div className="w-12 h-12 rounded-full bg-slate-50 group-hover:bg-emerald-50 flex items-center justify-center transition-colors">
                                            <ImageIcon className="w-6 h-6" />
                                        </div>
                                        <div className="text-center">
                                            <p className="text-sm font-bold">Click to upload a photo</p>
                                            <p className="text-xs">PNG, JPG, WEBP — max 5MB</p>
                                        </div>
                                    </button>
                                ) : (
                                    <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                                        <img src={imagePreview} alt="Preview" className="w-full max-h-56 object-cover" />
                                        <button
                                            type="button"
                                            onClick={removeImage}
                                            className="absolute top-2 right-2 bg-white/90 hover:bg-red-50 text-slate-500 hover:text-red-600 p-1.5 rounded-full shadow transition-colors"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/40 to-transparent px-4 py-3">
                                            <p className="text-white text-xs font-bold truncate flex items-center gap-1.5">
                                                <Upload className="w-3 h-3" /> {imageFile?.name}
                                            </p>
                                        </div>
                                        {imageUploading && (
                                            <div className="absolute inset-0 bg-black/40 flex flex-col items-center justify-center gap-2">
                                                <Loader2 className="w-8 h-8 text-white animate-spin" />
                                                <p className="text-white text-sm font-bold">Uploading photo...</p>
                                            </div>
                                        )}
                                    </div>
                                )}
                                {imagePreview && !imageUploading && imageUrl && (
                                    <p className="mt-2 text-sm font-bold text-emerald-600 flex items-center gap-1.5">
                                        <CheckCircle className="w-4 h-4" /> Photo uploaded
                                    </p>
                                )}
                                {renderFieldError('imageUrl')}
                                {imagePreview && !imageUploading && imageUploadFailed && (
                                    <div className="mt-2 flex items-center gap-3">
                                        <p className="text-sm font-bold text-red-600">Photo upload failed.</p>
                                        <button
                                            type="button"
                                            onClick={() => imageFile && startImageUpload(imageFile)}
                                            className="text-sm font-bold text-emerald-700 underline hover:text-emerald-800"
                                        >
                                            Retry upload
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => fileInputRef.current?.click()}
                                            className="text-sm font-bold text-slate-600 underline hover:text-slate-800"
                                        >
                                            Choose another photo
                                        </button>
                                    </div>
                                )}
                            </motion.div>

                            <motion.div variants={itemVariants}>
                                <label id="field-agreedToTerms" className={`flex items-start gap-3 px-4 py-3 rounded-xl border cursor-pointer transition-all ${fieldErrors.agreedToTerms ? 'border-red-500' : 'border-slate-200 hover:border-emerald-300'}`}>
                                    <input
                                        type="checkbox"
                                        checked={formData.agreedToTerms}
                                        onChange={(e) => { clearFieldError('agreedToTerms'); setFormData(prev => ({ ...prev, agreedToTerms: e.target.checked })); }}
                                        className="accent-emerald-600 mt-0.5"
                                    />
                                    <span className="text-sm font-semibold text-slate-700">
                                        I agree to share ESWC posts and attend meetings regularly. *
                                    </span>
                                </label>
                                {renderFieldError('agreedToTerms')}
                            </motion.div>

                            {submitError && (
                                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                                    {submitError}
                                </div>
                            )}

                            <motion.button
                                variants={itemVariants}
                                type="submit"
                                disabled={loading || imageUploading}
                                className="w-full bg-slate-900 text-white font-bold py-4 rounded-xl hover:bg-slate-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {loading ? <Loader2 className="w-6 h-6 animate-spin" /> : imageUploading ? <><Loader2 className="w-6 h-6 animate-spin" /> Uploading photo...</> : "Submit Application"}
                            </motion.button>
                            {!imageUrl && !imageUploading && (
                                <p className="text-center text-xs text-slate-500">Upload your photo above to enable submit.</p>
                            )}

                        </form>
                    </div>
                </motion.div>
            </div>
        </div>
    );
}
