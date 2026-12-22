import mongoose from 'mongoose';

const ApplicationSchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, required: true },
    studentId: { type: String, required: true },
    department: { type: String, required: true },
    semester: { type: String, required: true },
    section: { type: String },
    role: {
        type: String,
        required: true,
        enum: ['Batch Ambassador', 'Junior Executive', 'Sub Executive']
    },
    experience: { type: String }, // Optional
    fbLink: { type: String, required: true },
    isOtherClubExecutive: { type: String, enum: ['Yes', 'No'], default: 'No' },
    // Batch Ambassador fields
    bloodGroup: {
        type: String,
        enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']
    },
    motivation: { type: String }, // Why they want to be a Batch Ambassador
    convinceStrategy: { type: String }, // How they will reach their batchmates
    isOtherClubAmbassador: { type: String, enum: ['Yes', 'No'], default: 'No' },
    skills: { type: [String], default: [] }, // Optional skill checkboxes
    otherSkills: { type: String, default: '' }, // Free-text when 'Other' skill is selected
    agreedToTerms: { type: Boolean, default: false },
    teamPreferences: {
        type: [String],
        default: [],
        // Empty/absent is fine (Batch Ambassador); if given, must be 3-7.
        // Junior/Sub Executive minimum is enforced in the API route.
        validate: [v => !v || v.length === 0 || (v.length >= 3 && v.length <= 7), 'Must select at least 3 teams']
    },
    skillHelp: { type: String }, // Required for Junior/Sub Executive (enforced in API route)
    imageUrl: { type: String, required: true }, // Mandatory uploaded photo URL
    status: {
        type: String,
        enum: ['Pending', 'Accepted', 'Rejected'],
        default: 'Pending'
    },
    createdAt: {
        type: Date,
        default: Date.now,
    },
});

// Force recompilation of model in development to ensure schema changes are picked up
if (process.env.NODE_ENV === 'development') {
    delete mongoose.models.Application;
}

const Application = mongoose.models.Application || mongoose.model('Application', ApplicationSchema);
export default Application;
