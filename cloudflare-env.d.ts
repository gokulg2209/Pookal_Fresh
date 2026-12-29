declare namespace Cloudflare {
  interface Env {
    // Cloudflare D1
    DB: D1Database;

    // Cloudflare R2
    BUCKET: R2Bucket;

    // Authentication
    OWNER_EMAIL?: string;
    ACCESS_ISSUER?: string;
    ACCESS_AUD?: string;

    // Payment configuration
    PAYMENTS?: string;

    // Zoho Payments
    ZOHO_CLIENT_ID?: string;
    ZOHO_CLIENT_SECRET?: string;
    ZOHO_REFRESH_TOKEN?: string;
    ZOHO_ACCOUNT_ID?: string;
    ZOHO_WEBHOOK_SECRET?: string;
  }
}