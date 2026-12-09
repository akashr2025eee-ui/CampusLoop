import nodemailer from "nodemailer";

export async function sendPasswordReset(email, token) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM, CLIENT_URL } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    if (process.env.NODE_ENV === "production") {
      const error = new Error("Password reset email is not configured");
      error.status = 503;
      throw error;
    }
    return false;
  }
  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT) || 587,
    secure: Number(SMTP_PORT) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS }
  });
  const resetUrl = `${CLIENT_URL || "http://localhost:5173"}/reset-password?token=${encodeURIComponent(token)}`;
  await transporter.sendMail({
    from: MAIL_FROM || SMTP_USER,
    to: email,
    subject: "Reset your CampusLoop password",
    text: `Use this link to reset your CampusLoop password. It expires in 30 minutes: ${resetUrl}`,
    html: `<p>Use the link below to reset your CampusLoop password. It expires in 30 minutes.</p><p><a href="${resetUrl}">Reset password</a></p>`
  });
  return true;
}
