// Approval email (change request). Sent from the app through EmailJS, so no server is needed.
// The three keys are public by design in a client app; see README-EMAIL.md for the limits of that.
const e = import.meta.env;
export const emailConfigured = Boolean(e.VITE_EMAILJS_SERVICE_ID && e.VITE_EMAILJS_TEMPLATE_ID && e.VITE_EMAILJS_PUBLIC_KEY);

// Deliberately minimal: no identifying details and no administrator remark are put in the email.
export function buildApprovalEmail({ claim, item, pickupLocation }) {
  const itemSummary = `${item.category} found at ${item.building}, ${item.room}`;
  const subject = `Your claim ${claim.claimId} was approved`;
  const body = [
    `Hello ${claim.claimantName},`,
    '',
    `Your claim ${claim.claimId} for the ${itemSummary} has been approved.`,
    '',
    `Please collect it at: ${pickupLocation || 'the Administrator\u2019s office'}.`,
    'Bring a valid ID that matches the name and student ID number on your claim.',
    '',
    'You can check your claim at any time on the WILDLoCATe front page with your claim ID and student ID number.',
    '',
    'CIT-U Computer Engineering Department',
  ].join('\n');
  return { to: claim.claimantEmail, name: claim.claimantName, claimId: claim.claimId, itemSummary, pickupLocation, subject, body };
}

export const mailtoLink = (m) => `mailto:${m.to}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`;

export async function sendApprovalEmail(m) {
  if (!emailConfigured) throw new Error('Email is not set up.');
  const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      service_id: e.VITE_EMAILJS_SERVICE_ID,
      template_id: e.VITE_EMAILJS_TEMPLATE_ID,
      user_id: e.VITE_EMAILJS_PUBLIC_KEY,
      template_params: { to_email: m.to, to_name: m.name, subject: m.subject, message: m.body, claim_id: m.claimId },
    }),
  });
  if (!res.ok) throw new Error((await res.text()) || `Email service error ${res.status}`);
}
