import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter;

  constructor(private config: ConfigService) {
    this.transporter = nodemailer.createTransport({
      host: config.get('MAIL_HOST'),
      port: 465,
      secure: true,
      auth: {
        user: config.get('MAIL_USER'),
        pass: config.get('MAIL_PASS'),
      },
      tls: {
        rejectUnauthorized: false,
      },
    });
  }

  async sendOtpEmail(email: string, otp: string, firstName: string): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: `"FX Trading App" <${this.config.get('MAIL_FROM')}>`,
        to: email,
        subject: 'Verify your email – FX Trading App',
        html: `
          <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;
                      padding:24px;border:1px solid #eee;border-radius:8px">
            <h2 style="color:#1a1a2e">Hello, ${firstName} 👋</h2>
            <p>Your OTP to verify your email. Expires in <strong>10 minutes</strong>.</p>
            <div style="font-size:36px;font-weight:bold;letter-spacing:12px;
                        text-align:center;padding:20px;background:#f4f4f4;
                        border-radius:6px;margin:20px 0">
              ${otp}
            </div>
            <p style="color:#888;font-size:12px">If you didn't request this, ignore this email.</p>
          </div>
        `,
      });
      this.logger.log(`OTP sent to ${email}`);
    } catch (err) {
      this.logger.error(`Failed to send OTP to ${email}`, err.message);
      // Don't throw — let registration succeed even if mail fails
      // OTP is saved in DB and can be retrieved or resent
    }
  }
}