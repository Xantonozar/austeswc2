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

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => {
            const next = { ...prev, [name]: value };

            if (name === 'department' && value !== 'EEE' && ['D-1', 'D-2'].includes(next.section)) {
                next.section = '';
            }
            return next;
        });
    };

    const toggleSkill = (skill) => {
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
            toast.success('Photo uploaded!', { id: 'img-upload' });
        } catch (err) {
            if (uploadTokenRef.current !== token) return;
            setImageUrl(null);
            setImageUploadFailed(true);
            toast.error('Failed to upload photo. Please try again.', { id: 'img-upload' });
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
            toast.error('Please select a valid image file.');
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            toast.error('Image must be smaller than 5MB.');
            return;
        }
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
        toast.dismiss('img-upload');
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const uploadToCloudinary = async (file) => {
        const signRes = await fetch('/api/cloudinary/sign', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ folder: 'eswc_applications' })
        });
        const { timestamp, signature, folder, apiKey, cloudName } = await signRes.json();

        const uploadForm = new FormData();
        uploadForm.append('file', file);
        uploadForm.append('api_key', apiKey);
        uploadForm.append('timestamp', timestamp);
        uploadForm.append('signature', signature);
        uploadForm.append('folder', folder);

        const uploadRes = await fetch(
            `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
            { method: 'POST', body: uploadForm }
        );
        const uploadData = await uploadRes.json();
        if (!uploadData.secure_url) throw new Error('Image upload failed');
        return uploadData.secure_url;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (formData.skills.includes("Other") && !formData.otherSkills.trim()) {
            toast.error("Please write your other skill(s).");
            return;
        }
        if (!formData.agreedToTerms) {
            toast.error("Please accept the declaration to submit.");
            return;
        }
        if (imageUploading) {
            toast.error("Please wait, your photo is still uploading.", { id: "img-upload" });
            return;
        }
        if (!imageUrl) {
            toast.error("Please upload a photo first.", { id: "img-upload" });
            return;
        }

        setLoading(true);
        try {
            const res = await fetch("/api/applications/apply", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...formData, imageUrl }),
            });

            const data = await res.json();

            if (res.ok) {
                setSuccess(true);
                toast.success(data.message || "Application submitted successfully!");
                confetti({
                    particleCount: 150,
                    spread: 70,
                    origin: { y: 0.6 },
                    colors: ['#059669', '#10B981', '#34D399', '#A7F3D0'] // Emerald shades
                });
            } else {
                toast.error(data.message || "Failed to submit application.");
            }
        } catch (error) {
            console.error("Error submitting application:", error);
            toast.error("An unexpected error occurred.");
        } finally {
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
                        <form onSubmit={handleSubmit} className="space-y-4">

                            <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className={labelClass}>Full Name *</label>
                                    <input
                                        type="text" name="name" required
                                        value={formData.name} onChange={handleChange}
                                        className={inputClass}
                                        placeholder="Your full name"
                                    />
                                </div>
                                <div>
                                    <label className={labelClass}>Gmail *</label>
                                    <input
                                        type="email" name="email" required
                                        value={formData.email} onChange={handleChange}
                                        className={inputClass}
                                        placeholder="you@gmail.com"
                                    />
                                </div>
                            </motion.div>

                            <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className={labelClass}>Phone Number *</label>
                                    <input
                                        type="tel" name="phone" required
                                        value={formData.phone} onChange={handleChange}
                                        className={inputClass}
                                        placeholder="01XXXXXXXXX"
                                    />
                                </div>
                                <div>
                                    <label className={labelClass}>Student ID *</label>
                                    <input
                                        type="text" name="studentId" required
                                        value={formData.studentId} onChange={handleChange}
                                        className={inputClass}
                                        placeholder="e.g. 21010XXXX"
                                    />
                                </div>
                            </motion.div>

                            <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className={labelClass}>Department *</label>
                                    <select
                                        name="department" required
                                        value={formData.department} onChange={handleChange}
                                        className={inputClass}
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
                                </div>
                                <div>
                                    <label className={labelClass}>Year-Semester *</label>
                                    <select
                                        name="semester" required
                                        value={formData.semester} onChange={handleChange}
                                        className={inputClass}
                                    >
                                        <option value="">Select Year-Semester</option>
                                        {yearOptions.map(opt => (
                                            <option key={opt} value={opt}>{opt}</option>
                                        ))}
                                    </select>
                                </div>
                            </motion.div>

                            <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {formData.department !== 'BBA' && (
                                    <div>
                                        <label className={labelClass}>Lab Group / Section *</label>
                                        <select
                                            name="section" required
                                            value={formData.section} onChange={handleChange}
                                            className={inputClass}
                                        >
                                            <option value="">Select Lab Group</option>
                                            {labGroups.map(grp => {
                                                const isDisabled = ['D-1', 'D-2'].includes(grp) && formData.department !== 'EEE';
                                                if (isDisabled) return null;
                                                return <option key={grp} value={grp}>{grp}</option>;
                                            })}
                                        </select>
                                    </div>
                                )}
                                <div>
                                    <label className={labelClass}>Blood Group *</label>
                                    <select
                                        name="bloodGroup" required
                                        value={formData.bloodGroup} onChange={handleChange}
                                        className={inputClass}
                                    >
                                        <option value="">Select Blood Group</option>
                                        {BLOOD_GROUPS.map(bg => (
                                            <option key={bg} value={bg}>{bg}</option>
                                        ))}
                                    </select>
                                </div>
                            </motion.div>

                            <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className={labelClass}>Facebook ID Link *</label>
                                    <input
                                        type="url" name="fbLink" required
                                        value={formData.fbLink} onChange={handleChange}
                                        className={inputClass}
                                        placeholder="https://facebook.com/your.profile"
                                    />
                                </div>
                                <div>
                                    <label className={labelClass}>Are you a Batch Ambassador of any other club? *</label>
                                    <select
                                        name="isOtherClubAmbassador" required
                                        value={formData.isOtherClubAmbassador} onChange={handleChange}
                                        className={inputClass}
                                    >
                                        <option value="No">No</option>
                                        <option value="Yes">Yes</option>
                                    </select>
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
                                    name="motivation" required rows="4"
                                    value={formData.motivation} onChange={handleChange}
                                    className={`${inputClass} resize-none`}
                                    placeholder="Tell us why you want to represent your batch for AUSTESWC..."
                                ></textarea>
                            </motion.div>

                            <motion.div variants={itemVariants}>
                                <label className={labelClass}>How will you convince/reach your batchmates to join ESWC events? *</label>
                                <textarea
                                    name="convinceStrategy" required rows="4"
                                    value={formData.convinceStrategy} onChange={handleChange}
                                    className={`${inputClass} resize-none`}
                                    placeholder="How will you spread the word and bring your batchmates to ESWC events?"
                                ></textarea>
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
                                    <textarea
                                        name="otherSkills" required rows="3" maxLength="500"
                                        value={formData.otherSkills} onChange={handleChange}
                                        className={`${inputClass} resize-none mt-3`}
                                        placeholder="Write your other skill(s)..."
                                    ></textarea>
                                )}
                            </motion.div>

                            {/* Photo Upload */}
                            <motion.div variants={itemVariants}>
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
                                <label className="flex items-start gap-3 px-4 py-3 rounded-xl border border-slate-200 cursor-pointer hover:border-emerald-300 transition-all">
                                    <input
                                        type="checkbox"
                                        checked={formData.agreedToTerms}
                                        onChange={(e) => setFormData(prev => ({ ...prev, agreedToTerms: e.target.checked }))}
                                        className="accent-emerald-600 mt-0.5"
                                    />
                                    <span className="text-sm font-semibold text-slate-700">
                                        I agree to share ESWC posts and attend meetings regularly. *
                                    </span>
                                </label>
                            </motion.div>

                            <motion.button
                                variants={itemVariants}
                                type="submit"
                                disabled={loading || imageUploading || !imageUrl}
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
