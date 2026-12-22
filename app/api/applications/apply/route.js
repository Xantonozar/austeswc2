import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import Application from '@/models/Application';

const MONGODB_URI = process.env.MONGODB_URI;

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const BA_SKILLS = ['Poster Design', 'Video Editing', 'Hosting/Anchoring', 'Social Media', 'Photography', 'Content Writing', 'Other'];
const DEPARTMENTS = ['CSE', 'EEE', 'CE', 'ME', 'IPE', 'TE', 'Architecture', 'BBA'];
const SEMESTERS = ['1-1', '1-2', '2-1', '2-2', '3-1', '3-2', '4-1', '4-2', '5-1', '5-2'];
const LAB_GROUPS = ['A-1', 'A-2', 'B-1', 'B-2', 'C-1', 'C-2', 'D-1', 'D-2'];
const VALID_ROLES = ['Batch Ambassador', 'Junior Executive', 'Sub Executive'];

function errorResponse(status, message, errors) {
    const body = { success: false, message };
    if (errors && Object.keys(errors).length > 0) body.errors = errors;
    return NextResponse.json(body, { status });
}

function badRequest(message, errors) {
    return errorResponse(400, message, errors);
}

function isNonEmptyString(value) {
    return typeof value === 'string' && value.trim().length > 0;
}

function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function validateSharedFields(body, errors) {
    const { name, email, phone, studentId, department, semester, fbLink, imageUrl } = body;

    if (!isNonEmptyString(name)) errors.name = 'Please enter your full name.';

    if (!isNonEmptyString(email)) {
        errors.email = 'Please enter your email address.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        errors.email = 'Please enter a valid email address.';
    }

    if (!isNonEmptyString(phone) && typeof phone !== 'number') {
        errors.phone = 'Please enter your phone number.';
    } else {
        const phoneDigits = String(phone).replace(/\D/g, '');
        if (phoneDigits.length < 11 || phoneDigits.length > 15) {
            errors.phone = 'Please enter a valid phone number.';
        }
    }

    if (!isNonEmptyString(studentId) && typeof studentId !== 'number') {
        errors.studentId = 'Please enter your student ID.';
    }

    if (!isNonEmptyString(department)) errors.department = 'Please select your department.';
    if (!isNonEmptyString(semester)) errors.semester = 'Please select your year-semester.';

    if (!isNonEmptyString(fbLink)) {
        errors.fbLink = 'Please enter your Facebook ID link.';
    } else {
        let fbHostname = '';
        try {
            fbHostname = new URL(fbLink.trim()).hostname.toLowerCase();
        } catch {
            fbHostname = '';
        }
        if (!/(^|\.)facebook\.com$/.test(fbHostname) && !/(^|\.)fb\.(com|me)$/.test(fbHostname)) {
            errors.fbLink = 'Please enter a valid Facebook ID link.';
        }
    }

    if (!isNonEmptyString(imageUrl)) {
        errors.imageUrl = 'Please upload a photo.';
    } else {
        try {
            const url = new URL(imageUrl.trim());
            if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Invalid protocol');
        } catch {
            errors.imageUrl = 'Photo upload did not complete. Please upload your photo again.';
        }
    }
}

function validateBatchAmbassador(body, errors) {
    const {
        department, semester, section, bloodGroup, motivation,
        convinceStrategy, isOtherClubAmbassador, skills, otherSkills, agreedToTerms
    } = body;

    if (isNonEmptyString(department) && !DEPARTMENTS.includes(department)) {
        errors.department = 'Please select a valid department.';
    }
    if (isNonEmptyString(semester) && !SEMESTERS.includes(semester)) {
        errors.semester = 'Please select a valid year-semester.';
    }

    if (department !== 'BBA') {
        if (!isNonEmptyString(section)) {
            errors.section = 'Please select your lab group / section.';
        } else if (!LAB_GROUPS.includes(section)) {
            errors.section = 'Please select a valid lab group / section.';
        } else if (['D-1', 'D-2'].includes(section) && department !== 'EEE') {
            errors.section = 'D lab groups are only for EEE students.';
        }
    }

    if (!isNonEmptyString(bloodGroup)) {
        errors.bloodGroup = 'Please select your blood group.';
    } else if (!BLOOD_GROUPS.includes(bloodGroup)) {
        errors.bloodGroup = 'Please select a valid blood group.';
    }

    if (!isNonEmptyString(motivation)) {
        errors.motivation = 'Please tell us why you want to be a Batch Ambassador.';
    }
    if (!isNonEmptyString(convinceStrategy)) {
        errors.convinceStrategy = 'Please tell us how you will reach your batchmates.';
    }
    if (!['Yes', 'No'].includes(isOtherClubAmbassador)) {
        errors.isOtherClubAmbassador = 'Please select Yes or No.';
    }

    const baSkills = Array.isArray(skills) ? skills.filter(s => BA_SKILLS.includes(s)) : [];
    const otherSkillsText = typeof otherSkills === 'string' ? otherSkills.trim() : '';
    if (baSkills.includes('Other') && !otherSkillsText) {
        errors.otherSkills = 'Please write your other skill(s).';
    }

    if (agreedToTerms !== true) {
        errors.agreedToTerms = 'Please accept the declaration to submit.';
    }
}

function validateExecutive(body, errors) {
    const { teamPreferences, skillHelp } = body;

    if (!Array.isArray(teamPreferences) || teamPreferences.length < 3) {
        errors.teamPreferences = 'Please select at least 3 teams.';
    }
    if (!isNonEmptyString(skillHelp)) {
        errors.skillHelp = 'Please tell us how your skills can help.';
    }
}

export async function POST(request) {
    let body;
    try {
        body = await request.json();
    } catch {
        return badRequest('Invalid request. Please check the form and try again.');
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return badRequest('Invalid request. Please check the form and try again.');
    }

    try {
        const {
            name,
            email,
            phone,
            studentId,
            department,
            semester,
            role,
            section,
            experience,
            fbLink,
            isOtherClubExecutive,
            teamPreferences,
            skillHelp,
            imageUrl,
            // Batch Ambassador fields
            bloodGroup,
            motivation,
            convinceStrategy,
            isOtherClubAmbassador,
            skills,
            otherSkills,
            agreedToTerms
        } = body;

        const errors = {};
        if (!VALID_ROLES.includes(role)) {
            errors.role = 'Please select a valid role.';
            return badRequest('Invalid role selected.', errors);
        }

        const isBatchAmbassador = role === 'Batch Ambassador';
        validateSharedFields(body, errors);
        if (isBatchAmbassador) {
            validateBatchAmbassador(body, errors);
        } else {
            validateExecutive(body, errors);
        }

        if (Object.keys(errors).length > 0) {
            return badRequest('Please fix the highlighted fields and try again.', errors);
        }

        if (!MONGODB_URI) {
            console.error('Application Submission Error: MONGODB_URI is not configured.');
            return errorResponse(503, 'Applications are temporarily unavailable. Please try again later.');
        }

        try {
            if (mongoose.connections[0].readyState !== 1) {
                await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
            }
        } catch (dbError) {
            console.error('Application Submission DB Error:', dbError);
            return errorResponse(503, 'Applications are temporarily unavailable. Please try again later.');
        }

        const normalizedStudentId = String(studentId).trim();
        const existing = await Application.findOne({
            role,
            studentId: { $regex: `^${escapeRegExp(normalizedStudentId)}$`, $options: 'i' },
            status: { $in: ['Pending', 'Accepted'] }
        }).select('_id status').lean();

        if (existing) {
            const message = `You have already applied as ${role} with this student ID. Please wait for the team to review your application.`;
            return errorResponse(409, message, { studentId: message });
        }

        const baSkills = Array.isArray(skills) ? skills.filter(s => BA_SKILLS.includes(s)) : [];

        const application = new Application({
            name: name.trim(),
            email: email.trim(),
            phone: String(phone).trim(),
            studentId: normalizedStudentId,
            department,
            semester,
            role,
            section,
            experience,
            fbLink: fbLink.trim(),
            isOtherClubExecutive,
            teamPreferences: isBatchAmbassador ? [] : teamPreferences,
            skillHelp,
            imageUrl: imageUrl.trim(),
            ...(isBatchAmbassador ? {
                bloodGroup,
                motivation: motivation.trim(),
                convinceStrategy: convinceStrategy.trim(),
                isOtherClubAmbassador,
                skills: baSkills,
                otherSkills: baSkills.includes('Other') && typeof otherSkills === 'string'
                    ? otherSkills.trim().slice(0, 500)
                    : '',
                agreedToTerms: true
            } : {})
        });

        await application.save();

        return NextResponse.json({
            success: true,
            message: 'Application submitted successfully!',
            applicationId: application._id
        });

    } catch (error) {
        console.error('Application Submission Error:', error);

        if (error?.name === 'ValidationError' && error.errors) {
            const errors = {};
            for (const [field, fieldError] of Object.entries(error.errors)) {
                errors[field] = fieldError?.kind === 'required'
                    ? 'This field is required.'
                    : 'Please enter a valid value.';
            }
            return badRequest('Please fix the highlighted fields and try again.', errors);
        }

        if (error?.name === 'CastError') {
            return badRequest('Please check the form values and try again.');
        }

        if (
            error?.name === 'MongoServerSelectionError'
            || error?.name === 'MongooseServerSelectionError'
            || error?.name === 'MongoNetworkError'
        ) {
            return errorResponse(503, 'Applications are temporarily unavailable. Please try again later.');
        }

        return errorResponse(500, 'Something went wrong while submitting your application. Please try again later.');
    }
}
