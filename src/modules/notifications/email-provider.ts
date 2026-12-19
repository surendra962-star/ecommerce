export interface EmailProvider {
  send(input: {
    to: string;
    subject: string;
    text: string;
  }): Promise<{ providerMessageId: string }>;
}

export class NotConfiguredEmailProvider implements EmailProvider {
  async send(): Promise<{ providerMessageId: string }> {
    throw new Error("Transactional email provider is not configured.");
  }
}

export function getEmailProvider(): EmailProvider {
  if (process.env.EMAIL_PROVIDER && process.env.EMAIL_API_KEY && process.env.EMAIL_FROM_ADDRESS) {
    return {
      async send() {
        throw new Error("Email provider adapter credentials are configured, but provider SDK integration is pending.");
      },
    };
  }
  return new NotConfiguredEmailProvider();
}
