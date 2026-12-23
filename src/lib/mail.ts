import nodemailer from "nodemailer";

/** Recovery needs mail. Without SMTP_URL it is only available outside production, where links are logged. */
export function mailEnabled(): boolean {
  return Boolean(process.env.SMTP_URL) || process.env.NODE_ENV !== "production";
}

export async function sendMail(to: string, subject: string, text: string): Promise<void> {
  if (!process.env.SMTP_URL) {
    if (process.env.NODE_ENV === "production") throw new Error("SMTP_URL is not configured");
    console.info(`[mail:dev] to=${to} subject=${subject}\n${text}`);
    return;
  }
  await nodemailer
    .createTransport(process.env.SMTP_URL)
    .sendMail({ from: process.env.MAIL_FROM || "Quizza <no-reply@localhost>", to, subject, text });
}
