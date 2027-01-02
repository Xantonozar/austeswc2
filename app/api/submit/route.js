import connectDB from '@/lib/mongodb';
import Member from '@/models/Member';

export async function POST(req) {
  try {
    await connectDB();

    const body = await req.json();

    const paymentMethod = body.paymentMethod || 'Online';
    if (paymentMethod === 'Online') {
      if (!body.bkashId || !String(body.bkashId).trim()) {
        return new Response(JSON.stringify({ error: 'validation_error', message: 'bKash Transaction ID is required' }), {
          status: 422,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (!body.paymentScreenshot || !String(body.paymentScreenshot).trim()) {
        return new Response(JSON.stringify({ error: 'validation_error', message: 'Payment screenshot is required for bKash' }), {
          status: 422,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    const existingMember = await Member.findOne({
      $or: [{ studentId: body.studentId }, { email: body.email }],
    });

    if (existingMember) {
      return new Response(JSON.stringify({ error: 'already_exists', message: 'Student ID or Email already registered' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Auto-detect recruitment semester from server time.
    // Same rule as the admin dashboard (components/dashboard/SemesterTabs.js
    // getSemesterFromDate): Jun-Nov -> Fall of previous year,
    // Dec -> Spring of that year, Jan-May -> Spring of previous year.
    const now = new Date();
    const month = now.getMonth(); // 0-indexed
    const year = now.getFullYear();
    let recruitmentSemester;
    if (month >= 5 && month <= 10) recruitmentSemester = `Fall ${year - 1}`;
    else if (month >= 11) recruitmentSemester = `Spring ${year}`;
    else recruitmentSemester = `Spring ${year - 1}`;

    const memberData = {
      name: body.name,
      email: body.email,
      phone: body.phone,
      department: body.department,
      yearSemester: body.yearSemester,
      labGroup: body.labGroup,
      studentId: body.studentId,
      bkashId: body.bkashId || '',
      paymentMethod,
      paymentScreenshot: paymentMethod === 'Online' ? body.paymentScreenshot : '',
      paymentScreenshotPublicId: paymentMethod === 'Online' ? (body.paymentScreenshotPublicId || '') : '',
      paymentScreenshotName: paymentMethod === 'Online' ? (body.paymentScreenshotName || '') : '',
      paymentScreenshotType: paymentMethod === 'Online' ? (body.paymentScreenshotType || '') : '',
      reference: body.reference || '',
      imageUrl: body.imageUrl || '',
      publicId: body.publicId || '',
      agreeToTerms: true,
      recruitmentSemester
    };

    const member = await Member.create(memberData);

    return new Response(JSON.stringify({ result: 'success', member }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('Submit API Error:', err);
    if (err.name === 'ValidationError') {
      const messages = Object.values(err.errors).map(val => val.message);
      return new Response(JSON.stringify({ error: 'validation_error', message: messages.join(', ') }), {
        status: 422,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
