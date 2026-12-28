import nodemailer, { type Transporter } from 'nodemailer';

export type SmtpSettings = {
  host: string;
  port: number;
  /** true: TLS from the start (465); false: STARTTLS if offered (587). */
  secure: boolean;
  user: string;
  password: string;
  /** Sender, e.g. 'Hochwasserdienst <noreply@example.org>'. */
  from: string;
  /** Connection URL (smtp://user:pass@host:587); replaces host, port, secure, user and password when set. */
  url?: string;
  /** false accepts self-signed server certificates. Default true. */
  tlsRejectUnauthorized?: boolean;
};

/** Whether the settings are enough to send: a server (host or url) and a sender. */
export function smtpConfigured(s: SmtpSettings | null | undefined): s is SmtpSettings {
  return Boolean(s && (s.url || s.host) && s.from);
}

/** A nodemailer transport for the settings. */
export function createSmtpTransport(s: SmtpSettings): Transporter {
  if (s.url) return nodemailer.createTransport(s.url);
  return nodemailer.createTransport({
    host: s.host,
    port: s.port,
    secure: s.secure,
    auth: s.user ? { user: s.user, pass: s.password } : undefined,
    tls: s.tlsRejectUnauthorized === false ? { rejectUnauthorized: false } : undefined,
  });
}

export type SmtpMessage = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  /** Default: the sender of the settings. */
  from?: string;
  replyTo?: string;
};

export type SmtpSender = {
  /** Sends one mail; throws 'SMTP is not configured' when settings() gives nothing usable. */
  send(message: SmtpMessage): Promise<void>;
  /** Whether settings() currently gives something usable. */
  configured(): Promise<boolean>;
};

/**
 * Sends the app's mails (invitations, notifications).
 * settings() is read for every mail; the transport is reused while the settings stay the same.
 */
export function createSmtpSender(settings: () => Promise<SmtpSettings | null>): SmtpSender {
  let cached: { fingerprint: string; transport: Transporter } | null = null;
  return {
    async send(message) {
      const s = await settings();
      if (!smtpConfigured(s)) throw new Error('SMTP is not configured');
      const fingerprint = JSON.stringify(s);
      if (cached?.fingerprint !== fingerprint) {
        cached?.transport.close();
        cached = { fingerprint, transport: createSmtpTransport(s) };
      }
      await cached.transport.sendMail({
        from: message.from ?? s.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
        replyTo: message.replyTo,
      });
    },
    async configured() {
      return smtpConfigured(await settings());
    },
  };
}
