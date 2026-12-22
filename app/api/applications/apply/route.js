import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import Application from '@/models/Application';

const MONGODB_URI = process.env.MONGODB_URI;

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const BA_SKILLS = ['Poster Design', 'Video Editing', 'Hosting/Anchoring', 'Social Media', 'Photography', 'Content Writing', 'Other'];

function badRequest(message) {
    return NextResponse.json({ success: false, message }, { status: 400 });
}

export async function POST(request) {
    try {
        const body = await request.json();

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

        const validRoles = ['Batch Ambassador', 'Junior Executive', 'Sub Executive'];
        if (!validRoles.includes(role)) {
            return badRequest('Invalid role selected.');
        }

        const isBatchAmbassador = role === 'Batch Ambassador';

        if (isBatchAmbassador) {
            const sectionRequired = department !== 'BBA';
            if (!name || !email || !phone || !studentId || !department || !semester
                || (sectionRequired && !section) || !bloodGroup || !fbLink
                || !motivation?.trim() || !convinceStrategy?.trim()
                || !['Yes', 'No'].includes(isOtherClubAmbassador)
                || agreedToTerms !== true || !imageUrl) {
                return badRequest('All required fields must be filled, a photo is mandatory, and the declaration must be accepted.');
            }
            if (!BLOOD_GROUPS.includes(bloodGroup)) {
                return badRequest('Please select a valid blood group.');
            }
            const baSkills = Array.isArray(skills) ? skills.filter(s => BA_SKILLS.includes(s)) : [];
            const otherSkillsText = typeof otherSkills === 'string' ? otherSkills.trim().slice(0, 500) : '';
            if (baSkills.includes('Other') && !otherSkillsText) {
                return badRequest('Please write your other skill(s).');
            }
        } else {
            // Basic validation (Junior / Sub Executive — unchanged)
            if (!name || !email || !phone || !studentId || !department || !semester || !role || !fbLink || !teamPreferences || teamPreferences.length < 3 || !skillHelp || !imageUrl) {
                return badRequest('All fields are required, at least 3 teams must be selected, and a photo is mandatory.');
            }
        }

        // Sanity checks shared by all roles
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
            return badRequest('Please enter a valid email address.');
        }
        const phoneDigits = String(phone).replace(/\D/g, '');
        if (phoneDigits.length < 11 || phoneDigits.length > 15) {
            return badRequest('Please enter a valid phone number.');
        }
        let fbHostname = '';
        try {
            fbHostname = new URL(fbLink).hostname.toLowerCase();
        } catch {
            return badRequest('Please enter a valid Facebook ID link.');
        }
        if (!/(^|\.)facebook\.com$/.test(fbHostname) && !/(^|\.)fb\.(com|me)$/.test(fbHostname)) {
            return badRequest('Please enter a valid Facebook ID link.');
        }

        if (!mongoose.connections[0].readyState) {
            await mongoose.connect(MONGODB_URI);
        }

        const application = new Application({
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
            teamPreferences: isBatchAmbassador ? [] : teamPreferences,
            skillHelp,
            imageUrl,
            ...(isBatchAmbassador ? {
                bloodGroup,
                motivation: motivation.trim(),
                convinceStrategy: convinceStrategy.trim(),
                isOtherClubAmbassador,
                skills: Array.isArray(skills) ? skills.filter(s => BA_SKILLS.includes(s)) : [],
                otherSkills: Array.isArray(skills) && skills.includes('Other') && typeof otherSkills === 'string'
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
        return NextResponse.json(
            { success: false, message: 'Server error during submission.', error: error.message },
            { status: 500 }
        );
    }
}
