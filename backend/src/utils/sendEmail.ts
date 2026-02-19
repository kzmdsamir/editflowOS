import nodemailer from 'nodemailer';

export const sendInviteEmail = async (to: string, token: string) => {
    // Note: For development, use ethereal.email or a test Gmail account
    // For Gmail, you'd need an "App Password"
    const transporter = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 587,
        secure: false, // TLS; true for 465, false for other ports
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS,
        },
    });

    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const inviteLink = `${frontendUrl}/invite/${token}`;

    const mailOptions = {
        from: `"EditFlow OS" <${process.env.EMAIL_USER}>`,
        to,
        subject: "You've been invited to join a Studio on EditFlow OS",
        html: `
            <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; rounded: 12px;">
                <h2 style="color: #0891b2;">You're Invited!</h2>
                <p>Hello,</p>
                <p>You have been invited to join a Studio on <strong>EditFlow OS</strong>. Click the button below to accept your invitation and get started.</p>
                <div style="text-align: center; margin: 30px 0;">
                    <a href="${inviteLink}" style="background-color: #0891b2; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold;">Join Studio</a>
                </div>
                <p style="font-size: 12px; color: #64748b;">If you didn't expect this invitation, you can safely ignore this email.</p>
                <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
                <p style="font-size: 10px; color: #94a3b8; text-align: center;">EditFlow OS &copy; 2026</p>
            </div>
        `,
    };

    await transporter.sendMail(mailOptions);
};
