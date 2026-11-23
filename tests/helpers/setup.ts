// Deterministic, credential-free environment for every test.
process.env.DATABASE_URL ??= "pglite://memory";
process.env.APP_URL = "http://localhost:3000";
process.env.ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
delete process.env.ANTHROPIC_API_KEY;
delete process.env.GITHUB_CLIENT_ID;
delete process.env.GITHUB_CLIENT_SECRET;
delete process.env.INNGEST_EVENT_KEY;
delete process.env.INNGEST_DEV;
