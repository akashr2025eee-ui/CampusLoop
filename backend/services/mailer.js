import nodemailer from "nodemailer";

export async function sendPasswordReset(email, token) {
  const { SMTP_USER, SMTP_PASS, MAIL_FROM, CLIENT_URL } = process.env;
  const SMTP_HOST = process.env.SMTP_HOST || "smtp.gmail.com";
  const SMTP_PORT = Number(process.env.SMTP_PORT) || 587;
  if (!SMTP_USER || !SMTP_PASS) {
    if (process.env.NODE_ENV === "production") {
      const error = new Error("Password reset email is not configured");
      error.status = 503;
      throw error;
    }
    return false;
  }
  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_PORT === 465,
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

export async function sendEmailVerificationCode(email, code) {
  const { SMTP_USER, SMTP_PASS, MAIL_FROM } = process.env;
  const SMTP_HOST = process.env.SMTP_HOST || "smtp.gmail.com";
  const SMTP_PORT = Number(process.env.SMTP_PORT) || 587;
  if (!SMTP_USER || !SMTP_PASS) {
    const error = new Error("Add your Gmail address to SMTP_USER and a Google app password to SMTP_PASS in backend/.env");
    error.status = 503;
    throw error;
  }
  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_PORT === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS }
  });
  await transporter.sendMail({
    from: MAIL_FROM || SMTP_USER,
    to: email,
    subject: "Your CampusLoop verification code",
    text: `Your CampusLoop verification code is ${code}. It expires in 10 minutes. If you did not request this code, you can ignore this email.`,
    html: `<p>Your CampusLoop verification code is:</p><p style="font-size:24px;font-weight:bold;letter-spacing:5px">${code}</p><p>It expires in 10 minutes. If you did not request this code, you can ignore this email.</p>`
  });
}
