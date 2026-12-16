/* Connector catalog: profiles, honest availability, and guided setup.
 * This file is data only. Credential validation and storage live in
 * connectors.ts; Google OAuth lives in googleConnector.ts. */

export type ConnectorKind =
  | "google"
  | "gmail"
  | "gcalendar"
  | "drive"
  | "youtube"
  | "github"
  | "linear"
  | "slack"
  | "discord"
  | "notion"
  | "airtable"
  | "email"
  | "stripe"
  | "hubspot"
  | "salesforce"
  | "shopify"
  | "woocommerce"
  | "wordpress"
  | "x"
  | "linkedin"
  | "facebook"
  | "instagram"
  | "tiktok"
  | "zoom"
  | "calendly"
  | "quickbooks"
  | "telnyx"
  | "n8n"
  | "zapier"
  | "make"
  | "webhook"
  | "rest-api"
  | "vercel"
  | "neon"
  | "groq"
  | "openai"
  | "anthropic"
  | "github-oauth";

export type ConnectorAuthType = "api_key" | "oauth" | "webhook" | "mailbox";
export type ConnectorAvailability = "available" | "setup_needed" | "coming_soon";
export type GoogleServiceId = "gmail" | "gcalendar" | "drive" | "youtube";

export interface ConnectorField {
  name: string;
  label: string;
  type: "text" | "password" | "url";
  placeholder: string;
  help: string;
  required?: boolean;
}

export interface ConnectorCatalogEntry {
  id: ConnectorKind;
  name: string;
  category: string;
  desc: string;
  enables: string[];
  permissions: string[];
  authType: ConnectorAuthType;
  availability: ConnectorAvailability;
  brandColor: string;
  keyConnectable: boolean;
  oauthOnly: boolean;
  keyHint?: string;
  keyUrl?: string;
  docsUrl?: string;
  setupSteps: string[];
  fields?: ConnectorField[];
  googleService?: GoogleServiceId;
  scopes?: string[];
  optionalScopes?: { id: string; label: string; scope: string; permission: string }[];
}

const keyField = (label: string, placeholder: string, help: string): ConnectorField[] => [
  { name: "apiKey", label, type: "password", placeholder, help, required: true },
];

function keyConnector(
  entry: Omit<
    ConnectorCatalogEntry,
    "authType" | "availability" | "keyConnectable" | "oauthOnly" | "fields"
  > & { fields?: ConnectorField[] },
): ConnectorCatalogEntry {
  return {
    ...entry,
    authType: "api_key",
    availability: "available",
    keyConnectable: true,
    oauthOnly: false,
    fields:
      entry.fields ??
      keyField("API key", "Paste your key", entry.keyHint ?? "Paste the key from the provider."),
  };
}

function oauthSoon(
  entry: Omit<
    ConnectorCatalogEntry,
    "authType" | "availability" | "keyConnectable" | "oauthOnly"
  >,
): ConnectorCatalogEntry {
  return {
    ...entry,
    authType: "oauth",
    availability: "coming_soon",
    keyConnectable: false,
    oauthOnly: true,
  };
}

export const GOOGLE_SERVICES: Record<
  GoogleServiceId,
  { name: string; scopes: string[]; optionalScopes: ConnectorCatalogEntry["optionalScopes"] }
> = {
  gmail: {
    name: "Gmail",
    scopes: ["https://www.googleapis.com/auth/gmail.readonly"],
    optionalScopes: [
      {
        id: "gmail-send",
        label: "Send email as me",
        scope: "https://www.googleapis.com/auth/gmail.send",
        permission: "Send Gmail messages after you approve the action.",
      },
    ],
  },
  gcalendar: {
    name: "Google Calendar",
    scopes: ["https://www.googleapis.com/auth/calendar.readonly"],
    optionalScopes: [
      {
        id: "calendar-manage",
        label: "Create and edit events",
        scope: "https://www.googleapis.com/auth/calendar.events",
        permission: "Create, change, and delete calendar events after approval.",
      },
    ],
  },
  drive: {
    name: "Google Drive",
    scopes: ["https://www.googleapis.com/auth/drive.file"],
    optionalScopes: [],
  },
  youtube: {
    name: "YouTube",
    scopes: ["https://www.googleapis.com/auth/youtube.readonly"],
    optionalScopes: [
      {
        id: "youtube-upload",
        label: "Upload and manage my videos",
        scope: "https://www.googleapis.com/auth/youtube.upload",
        permission: "Upload and manage videos on your channel after approval.",
      },
    ],
  },
};

function googleService(
  id: GoogleServiceId,
  data: Pick<
    ConnectorCatalogEntry,
    "name" | "desc" | "enables" | "permissions" | "brandColor" | "docsUrl"
  >,
): ConnectorCatalogEntry {
  return {
    id,
    category: "Google",
    authType: "oauth",
    availability: "setup_needed",
    keyConnectable: false,
    oauthOnly: true,
    googleService: id,
    scopes: GOOGLE_SERVICES[id].scopes,
    optionalScopes: GOOGLE_SERVICES[id].optionalScopes,
    setupSteps: [
      "Choose this Google service in the Google connection.",
      "Approve only the permissions shown on Google's consent screen.",
      "Add more Google services later without reconnecting the ones already approved.",
    ],
    ...data,
  };
}

export const CONNECTOR_CATALOG: ConnectorCatalogEntry[] = [
  {
    id: "google",
    name: "Google",
    category: "Google",
    desc: "One Google approval for Gmail, Calendar, Drive, and YouTube",
    enables: [
      "Connect Google services one at a time",
      "Add permissions later without starting over",
      "Disconnect and revoke the whole Google grant",
    ],
    permissions: [
      "Starts with your Google name and email only",
      "Each service asks for its own narrow permission",
      "YouTube is part of this same Google approval — it is not a separate login",
    ],
    authType: "oauth",
    availability: "setup_needed",
    brandColor: "#4285f4",
    keyConnectable: false,
    oauthOnly: true,
    docsUrl: "https://developers.google.com/identity/protocols/oauth2/web-server",
    setupSteps: [
      "Pick the Google services you want now. You can add the rest later.",
      "Continue to Google and approve the exact permissions shown there.",
      "Oretha stores the Google tokens encrypted and refreshes access in the background.",
    ],
  },
  googleService("gmail", {
    name: "Gmail",
    desc: "Read and triage Gmail; sending is a separate approval",
    enables: ["Inbox triage", "Find messages and threads", "Optional sending after approval"],
    permissions: ["Read Gmail messages and labels", "Sending is off unless you turn it on"],
    brandColor: "#ea4335",
    docsUrl: "https://developers.google.com/gmail/api/guides",
  }),
  googleService("gcalendar", {
    name: "Google Calendar",
    desc: "See your schedule; event editing is a separate approval",
    enables: ["Schedule briefings", "Find free time", "Optional event creation after approval"],
    permissions: ["Read calendars and events", "Editing is off unless you turn it on"],
    brandColor: "#4285f4",
    docsUrl: "https://developers.google.com/calendar/api/guides/overview",
  }),
  googleService("drive", {
    name: "Google Drive",
    desc: "Work with files you open with Oretha or Oretha creates",
    enables: ["Open selected Drive files", "Create and update Oretha files", "Keep the rest of Drive private"],
    permissions: ["Only files opened with Oretha or created by Oretha", "No blanket access to every Drive file"],
    brandColor: "#34a853",
    docsUrl: "https://developers.google.com/drive/api/guides/about-sdk",
  }),
  googleService("youtube", {
    name: "YouTube",
    desc: "Channel and video details; uploads are a separate approval",
    enables: ["Channel details", "Video and playlist review", "Optional uploads after approval"],
    permissions: ["View your YouTube account and channel", "Uploading is off unless you turn it on"],
    brandColor: "#ff0033",
    docsUrl: "https://developers.google.com/youtube/data/guides/authentication",
  }),

  keyConnector({
    id: "github",
    name: "GitHub",
    category: "Work & code",
    desc: "Assigned issues + PRs awaiting your review → task board",
    enables: ["Assigned issues on the task board", "Review-requested pull requests", "Live key health check"],
    permissions: ["Read your profile", "Read repositories the token can access"],
    brandColor: "#f5f5f5",
    keyHint: "ghp_… token with repo + reads",
    keyUrl: "https://github.com/settings/tokens/new?scopes=repo,read:user",
    setupSteps: ["Create a GitHub token with the smallest repository access you need.", "Paste it here; Oretha verifies it with GitHub before saving."],
  }),
  keyConnector({
    id: "linear",
    name: "Linear",
    category: "Work & code",
    desc: "Assigned issues → task board",
    enables: ["Assigned Linear issues", "Priority and state on the task board"],
    permissions: ["Read your Linear profile and assigned issues"],
    brandColor: "#5e6ad2",
    keyHint: "lin_api_… key",
    keyUrl: "https://linear.app/settings/api",
    setupSteps: ["Create a personal API key in Linear settings.", "Paste it here; Oretha verifies it before saving."],
  }),
  keyConnector({
    id: "slack",
    name: "Slack",
    category: "Communication",
    desc: "Bot identity, channels, and workspace alerts",
    enables: ["Verify a Slack bot", "Prepare channel alerts and summaries", "Workspace-aware automations"],
    permissions: ["Uses the bot token's Slack scopes", "Oretha checks the bot identity before saving"],
    brandColor: "#e01e5a",
    keyHint: "xoxb-… bot token",
    keyUrl: "https://api.slack.com/apps",
    setupSteps: ["Create or open a Slack app, add the bot scopes you need, and install it to the workspace.", "Copy the Bot User OAuth Token and paste it here."],
  }),
  keyConnector({
    id: "discord",
    name: "Discord",
    category: "Communication",
    desc: "Bot alerts + server updates",
    enables: ["Verify your Discord bot", "Prepare server alerts", "Bot identity for automations"],
    permissions: ["Uses the bot's Discord permissions", "Oretha checks the bot identity before saving"],
    brandColor: "#5865f2",
    keyHint: "Discord bot token (Bot page in the Developer Portal)",
    keyUrl: "https://discord.com/developers/applications",
    setupSteps: ["Open your Discord application and reset/copy the bot token.", "Paste it here; Oretha verifies it before saving."],
  }),
  keyConnector({
    id: "notion",
    name: "Notion",
    category: "Work & code",
    desc: "Pages and databases shared with your integration",
    enables: ["Read shared pages", "Query shared databases", "Knowledge-base automations"],
    permissions: ["Only pages and databases you share with the integration"],
    brandColor: "#f5f5f5",
    keyHint: "ntn_… or secret_… integration token",
    keyUrl: "https://www.notion.so/my-integrations",
    setupSteps: ["Create an internal Notion integration.", "Share the pages or databases Oretha may use, then paste the token."],
  }),
  keyConnector({
    id: "airtable",
    name: "Airtable",
    category: "Work & code",
    desc: "Bases, tables, and records through a personal access token",
    enables: ["Read bases you grant", "Record lookups", "Table-driven automations"],
    permissions: ["Only the bases and scopes on the token"],
    brandColor: "#fc636b",
    keyHint: "pat… personal access token",
    keyUrl: "https://airtable.com/create/tokens",
    setupSteps: ["Create a personal access token with the smallest scopes and bases needed.", "Paste it here; Oretha verifies the token owner before saving."],
  }),
  {
    id: "email",
    name: "AgentMail",
    category: "Communication",
    desc: "Inbox triage + task intake (agent mailroom)",
    enables: ["Agent-owned inbox", "Email triage", "Task intake from mail"],
    permissions: ["Uses your AgentMail key only for your mailroom"],
    authType: "mailbox",
    availability: "available",
    brandColor: "#d4a017",
    keyConnectable: false,
    oauthOnly: false,
    setupSteps: ["Open the mailroom and paste your AgentMail key there.", "Oretha verifies it and creates or links your inbox."],
  },
  keyConnector({
    id: "stripe",
    name: "Stripe",
    category: "Finance",
    desc: "Payments, invoices + payouts",
    enables: ["Account checks", "Payment and invoice lookups", "Payout awareness"],
    permissions: ["Use a restricted key when possible", "Oretha verifies the account before saving"],
    brandColor: "#635bff",
    keyHint: "sk_live_… secret key (or rk_live_… restricted key)",
    keyUrl: "https://dashboard.stripe.com/apikeys",
    setupSteps: ["Create a restricted key with only the reads you want Oretha to use.", "Paste it here; Oretha verifies the Stripe account before saving."],
  }),
  keyConnector({
    id: "hubspot",
    name: "HubSpot",
    category: "CRM & sales",
    desc: "Contacts, companies + deals",
    enables: ["Contact lookups", "Company and deal context", "CRM automations"],
    permissions: ["Only the private-app scopes you grant", "Contact read is required for the health check"],
    brandColor: "#ff7a59",
    keyHint: "pat-na1-… private app token (needs crm.objects.contacts.read)",
    keyUrl: "https://developers.hubspot.com/docs/guides/apps/private-apps/overview",
    setupSteps: ["Create a HubSpot private app with the smallest CRM scopes needed.", "Paste its token; Oretha verifies contact access before saving."],
  }),
  keyConnector({
    id: "salesforce",
    name: "Salesforce",
    category: "CRM & sales",
    desc: "Accounts, contacts, and opportunities through your org API",
    enables: ["Record lookups", "Pipeline context", "CRM automations"],
    permissions: ["Uses the access token's Salesforce permissions", "Access tokens expire; reconnect when health fails"],
    brandColor: "#00a1e0",
    keyHint: "Salesforce instance URL + access token",
    docsUrl: "https://developer.salesforce.com/docs/atlas.en-us.api_rest.meta/api_rest/intro_rest.htm",
    fields: [
      { name: "instanceUrl", label: "Salesforce instance URL", type: "url", placeholder: "https://your-org.my.salesforce.com", help: "Your org's My Domain URL.", required: true },
      { name: "accessToken", label: "Access token", type: "password", placeholder: "Paste the access token", help: "Oretha verifies it with a one-record query before saving.", required: true },
    ],
    setupSteps: ["Get an access token for your Salesforce org through your connected app or admin flow.", "Paste the instance URL and token; Oretha verifies both before saving."],
  }),
  keyConnector({
    id: "shopify",
    name: "Shopify",
    category: "Commerce",
    desc: "Store, products, and orders through a custom app token",
    enables: ["Store details", "Product and order lookups", "Commerce automations"],
    permissions: ["Only the Admin API scopes on the custom app"],
    brandColor: "#95bf47",
    keyHint: "Shop domain + Admin API access token",
    docsUrl: "https://shopify.dev/docs/api/admin-rest",
    fields: [
      { name: "shopDomain", label: "Shop domain", type: "text", placeholder: "your-store.myshopify.com", help: "Use the permanent myshopify.com domain.", required: true },
      { name: "accessToken", label: "Admin API access token", type: "password", placeholder: "shpat_…", help: "From your custom app in Shopify admin.", required: true },
    ],
    setupSteps: ["Create a custom app in Shopify admin with the smallest Admin API scopes needed.", "Install it, copy the Admin API access token, and paste it with your shop domain."],
  }),
  keyConnector({
    id: "woocommerce",
    name: "WooCommerce",
    category: "Commerce",
    desc: "Products and orders from your WooCommerce store",
    enables: ["Store checks", "Product and order lookups", "Commerce automations"],
    permissions: ["Only the REST API key permissions you choose"],
    brandColor: "#96588a",
    keyHint: "Store URL + consumer key + consumer secret",
    docsUrl: "https://woocommerce.com/document/woocommerce-rest-api/",
    fields: [
      { name: "siteUrl", label: "Store URL", type: "url", placeholder: "https://store.example.com", help: "Public HTTPS store address.", required: true },
      { name: "consumerKey", label: "Consumer key", type: "password", placeholder: "ck_…", help: "WooCommerce → Settings → Advanced → REST API.", required: true },
      { name: "consumerSecret", label: "Consumer secret", type: "password", placeholder: "cs_…", help: "Shown once when the key is created.", required: true },
    ],
    setupSteps: ["In WooCommerce, add a REST API key with Read permission to start.", "Paste the store URL, consumer key, and consumer secret."],
  }),
  keyConnector({
    id: "wordpress",
    name: "WordPress",
    category: "Commerce",
    desc: "Posts, pages, and media through the WordPress REST API",
    enables: ["Site checks", "Content lookups", "Publishing preparation"],
    permissions: ["Uses the WordPress user's role", "Application passwords can be revoked separately"],
    brandColor: "#21759b",
    keyHint: "Site URL + username + application password",
    docsUrl: "https://developer.wordpress.org/application-passwords/",
    fields: [
      { name: "siteUrl", label: "Site URL", type: "url", placeholder: "https://example.com", help: "Public HTTPS WordPress address.", required: true },
      { name: "username", label: "WordPress username", type: "text", placeholder: "your-username", help: "The user Oretha should act as.", required: true },
      { name: "appPassword", label: "Application password", type: "password", placeholder: "xxxx xxxx xxxx xxxx", help: "Users → Profile → Application Passwords.", required: true },
    ],
    setupSteps: ["Create an application password for a WordPress user with the smallest role needed.", "Paste the site URL, username, and application password."],
  }),
  keyConnector({
    id: "x",
    name: "X (Twitter)",
    category: "Social & video",
    desc: "Read-only X API access with a bearer token",
    enables: ["Verify your X app access", "Public post and profile lookups", "Posting requires a later user OAuth flow"],
    permissions: ["Bearer token is read-only app access", "It cannot post as you"],
    brandColor: "#f5f5f5",
    keyHint: "X API bearer token",
    keyUrl: "https://developer.x.com/en/portal/dashboard",
    setupSteps: ["Create an X developer app and copy its bearer token.", "Paste it here; Oretha verifies it before saving."],
  }),
  oauthSoon({
    id: "linkedin",
    name: "LinkedIn",
    category: "Social & video",
    desc: "Profile and company presence through LinkedIn OAuth",
    enables: ["Profile context", "Company page workflows after approval"],
    permissions: ["LinkedIn app review controls the available permissions"],
    brandColor: "#0a66c2",
    docsUrl: "https://learn.microsoft.com/en-us/linkedin/",
    setupSteps: ["Oretha needs a LinkedIn developer app and product approval first.", "This stays Coming soon until that approval is real."],
  }),
  oauthSoon({
    id: "facebook",
    name: "Facebook (Meta)",
    category: "Social & video",
    desc: "Pages and Meta assets through Meta app review",
    enables: ["Page context", "Meta asset workflows after approval"],
    permissions: ["Meta app review controls Page and asset permissions"],
    brandColor: "#1877f2",
    docsUrl: "https://developers.facebook.com/docs/facebook-login/",
    setupSteps: ["Oretha needs a Meta app and app review for the requested permissions.", "This stays Coming soon until Meta approves the use case."],
  }),
  oauthSoon({
    id: "instagram",
    name: "Instagram",
    category: "Social & video",
    desc: "Posts + stories through Meta app review",
    enables: ["Account context", "Content workflows after approval"],
    permissions: ["Meta app review controls Instagram permissions"],
    brandColor: "#e1306c",
    docsUrl: "https://developers.facebook.com/docs/instagram-platform/",
    setupSteps: ["Oretha needs a Meta app and Instagram permissions approved first.", "This stays Coming soon until that approval is real."],
  }),
  oauthSoon({
    id: "tiktok",
    name: "TikTok",
    category: "Social & video",
    desc: "Posting + drafts through TikTok app review",
    enables: ["Account context", "Draft and posting workflows after approval"],
    permissions: ["TikTok app review controls posting permissions"],
    brandColor: "#25f4ee",
    docsUrl: "https://developers.tiktok.com/doc/overview",
    setupSteps: ["Oretha needs a TikTok developer app and scope approval first.", "This stays Coming soon until TikTok approves the use case."],
  }),
  keyConnector({
    id: "zoom",
    name: "Zoom",
    category: "Meetings & scheduling",
    desc: "Meetings and recordings through Server-to-Server OAuth",
    enables: ["Verify your Zoom account app", "Meeting lookups", "Recording workflows"],
    permissions: ["Only the Zoom app scopes you grant"],
    brandColor: "#2d8cff",
    keyHint: "Zoom account ID + client ID + client secret",
    docsUrl: "https://developers.zoom.us/docs/internal-apps/s2s-oauth/",
    fields: [
      { name: "accountId", label: "Zoom account ID", type: "text", placeholder: "Account ID", help: "From your Server-to-Server OAuth app.", required: true },
      { name: "clientId", label: "Client ID", type: "text", placeholder: "Client ID", help: "From the same Zoom app.", required: true },
      { name: "clientSecret", label: "Client secret", type: "password", placeholder: "Client secret", help: "Stored encrypted; used to mint short-lived Zoom tokens.", required: true },
    ],
    setupSteps: ["Create a Zoom Server-to-Server OAuth app with the smallest meeting scopes needed.", "Paste the account ID, client ID, and client secret; Oretha verifies the account before saving."],
  }),
  keyConnector({
    id: "calendly",
    name: "Calendly",
    category: "Meetings & scheduling",
    desc: "Event types, bookings, and scheduling links",
    enables: ["Verify your Calendly account", "Booking context", "Scheduling automations"],
    permissions: ["Uses your Calendly personal access token"],
    brandColor: "#006bff",
    keyHint: "Calendly personal access token",
    keyUrl: "https://calendly.com/integrations/api-webhooks",
    setupSteps: ["Create a personal access token in Calendly integrations.", "Paste it here; Oretha verifies your Calendly user before saving."],
  }),
  oauthSoon({
    id: "quickbooks",
    name: "QuickBooks",
    category: "Finance",
    desc: "Company, invoices, and accounting through Intuit OAuth",
    enables: ["Company context", "Invoice lookups after approval"],
    permissions: ["Intuit app registration controls company access"],
    brandColor: "#2ca01c",
    docsUrl: "https://developer.intuit.com/app/developer/qbo/docs/get-started",
    setupSteps: ["Oretha needs an Intuit developer app and production keys first.", "This stays Coming soon until that registration is complete."],
  }),
  keyConnector({
    id: "telnyx",
    name: "Telnyx",
    category: "Communication",
    desc: "Calls, SMS + numbers (voice & messaging)",
    enables: ["Balance checks", "Number and messaging workflows", "Voice automations"],
    permissions: ["Uses your Telnyx API key permissions"],
    brandColor: "#00c08b",
    keyHint: "Telnyx API key from Mission Control Portal",
    keyUrl: "https://developers.telnyx.com/docs/development/api-fundamentals/first-api-request",
    setupSteps: ["Create a Telnyx API key with the smallest permissions needed.", "Paste it here; Oretha verifies the account balance endpoint before saving."],
  }),
  keyConnector({
    id: "n8n",
    name: "n8n",
    category: "Automation",
    desc: "Workflow runs + automations",
    enables: ["Workflow lookups", "Automation health", "Run context"],
    permissions: ["Only the n8n API key scopes you grant"],
    brandColor: "#ea4b71",
    keyHint: "https://your-name.app.n8n.cloud|n8n_api_… (instance URL + API key)",
    keyUrl: "https://docs.n8n.io/api/authentication/",
    fields: [
      { name: "instanceUrl", label: "n8n instance URL", type: "url", placeholder: "https://your-name.app.n8n.cloud", help: "Your n8n Cloud or public self-hosted address.", required: true },
      { name: "apiKey", label: "n8n API key", type: "password", placeholder: "n8n_api_…", help: "Settings → n8n API.", required: true },
    ],
    setupSteps: ["Create an n8n API key with workflow read access to start.", "Paste the instance URL and key; Oretha verifies workflows before saving."],
  }),
  {
    id: "zapier",
    name: "Zapier",
    category: "Automation",
    desc: "Send Oretha events into a Zapier Catch Hook",
    enables: ["Trigger Zaps from Oretha", "Send a verified test event", "Automation handoffs"],
    permissions: ["Oretha sends only events you configure", "The hook URL is stored encrypted"],
    authType: "webhook",
    availability: "available",
    brandColor: "#ff4f00",
    keyConnectable: true,
    oauthOnly: false,
    docsUrl: "https://zapier.com/apps/webhook/integrations",
    fields: [
      { name: "webhookUrl", label: "Zapier Catch Hook URL", type: "url", placeholder: "https://hooks.zapier.com/hooks/catch/…", help: "Create a Zap with Webhooks by Zapier → Catch Hook, then paste its URL.", required: true },
    ],
    setupSteps: ["Create a Zap that starts with Webhooks by Zapier → Catch Hook.", "Paste the hook URL; Oretha sends one clearly labelled test event before saving."],
  },
  {
    id: "make",
    name: "Make",
    category: "Automation",
    desc: "Send Oretha events into a Make custom webhook",
    enables: ["Trigger Make scenarios", "Send a verified test event", "Automation handoffs"],
    permissions: ["Oretha sends only events you configure", "The webhook URL is stored encrypted"],
    authType: "webhook",
    availability: "available",
    brandColor: "#6d00cc",
    keyConnectable: true,
    oauthOnly: false,
    docsUrl: "https://www.make.com/en/integrations/webhooks",
    fields: [
      { name: "webhookUrl", label: "Make webhook URL", type: "url", placeholder: "https://hook…make.com/…", help: "Add a Custom webhook module in Make and paste its address.", required: true },
    ],
    setupSteps: ["Create a Make scenario starting with a Custom webhook.", "Paste the webhook URL; Oretha sends one clearly labelled test event before saving."],
  },
  {
    id: "webhook",
    name: "Webhook",
    category: "Automation",
    desc: "Receive signed events from any system into Oretha",
    enables: ["Generated Oretha endpoint", "Secret-checked event intake", "Test ping and last-event health"],
    permissions: ["Senders must include your webhook secret header", "Events are recorded as connector health, not executed blindly"],
    authType: "webhook",
    availability: "available",
    brandColor: "#d4a017",
    keyConnectable: true,
    oauthOnly: false,
    fields: [],
    setupSteps: ["Create the webhook to generate your Oretha URL and secret.", "Send POST events with the x-oretha-webhook-secret header shown once."],
  },
  keyConnector({
    id: "rest-api",
    name: "REST API",
    category: "Automation",
    desc: "Connect a public HTTPS API with a key header",
    enables: ["Verified API base URL", "Reusable key-header pattern", "Health checks before automations use it"],
    permissions: ["Only the API key permissions you grant", "Private-network addresses are blocked"],
    brandColor: "#7c5cff",
    keyHint: "Base URL + API key + header name",
    fields: [
      { name: "baseUrl", label: "API base URL", type: "url", placeholder: "https://api.example.com/v1", help: "Public HTTPS API address.", required: true },
      { name: "apiKey", label: "API key", type: "password", placeholder: "Paste your key", help: "Stored encrypted and sent only to this API.", required: true },
      { name: "headerName", label: "Key header name", type: "text", placeholder: "Authorization", help: "Use Authorization for Bearer keys, or the provider's header such as X-API-Key.", required: true },
      { name: "healthPath", label: "Health-check path", type: "text", placeholder: "/me", help: "A safe read-only path Oretha can call to verify the key.", required: true },
    ],
    setupSteps: ["Enter the API base URL and a safe read-only health-check path.", "Paste the key and header name; Oretha verifies the call before saving."],
  }),
  keyConnector({
    id: "vercel",
    name: "Vercel",
    category: "Data & infrastructure",
    desc: "Deployments + projects",
    enables: ["Project lookups", "Deployment awareness", "Release checks"],
    permissions: ["Uses your Vercel token scope"],
    brandColor: "#f5f5f5",
    keyHint: "Vercel personal access token",
    keyUrl: "https://vercel.com/account/tokens",
    setupSteps: ["Create a Vercel token scoped as narrowly as possible.", "Paste it here; Oretha verifies your Vercel user before saving."],
  }),
  keyConnector({
    id: "neon",
    name: "Neon",
    category: "Data & infrastructure",
    desc: "Postgres projects + branches",
    enables: ["Project lookups", "Branch awareness", "Database operations context"],
    permissions: ["Uses your Neon API key permissions"],
    brandColor: "#00e599",
    keyHint: "Neon API key (Account settings → API keys)",
    keyUrl: "https://console.neon.tech",
    setupSteps: ["Create a Neon API key in account settings.", "Paste it here; Oretha verifies project access before saving."],
  }),
  keyConnector({
    id: "groq",
    name: "Groq",
    category: "AI models",
    desc: "Fast hosted models with your Groq key",
    enables: ["Model availability checks", "Bring-your-own-model routing", "Usage through your Groq account"],
    permissions: ["Uses your Groq API key", "Oretha verifies the model list before saving"],
    brandColor: "#f55036",
    keyHint: "gsk_… Groq API key",
    keyUrl: "https://console.groq.com/keys",
    setupSteps: ["Create a Groq API key.", "Paste it here; Oretha verifies the model list before saving."],
  }),
  keyConnector({
    id: "openai",
    name: "OpenAI",
    category: "AI models",
    desc: "OpenAI models with your own API key",
    enables: ["Model availability checks", "Bring-your-own-model routing", "Usage through your OpenAI account"],
    permissions: ["Uses your OpenAI API key", "Oretha verifies the model list before saving"],
    brandColor: "#10a37f",
    keyHint: "sk-… OpenAI API key",
    keyUrl: "https://platform.openai.com/api-keys",
    setupSteps: ["Create an OpenAI API key with project limits you control.", "Paste it here; Oretha verifies the model list before saving."],
  }),
  keyConnector({
    id: "anthropic",
    name: "Anthropic",
    category: "AI models",
    desc: "Claude models with your own API key",
    enables: ["Model availability checks", "Bring-your-own-model routing", "Usage through your Anthropic account"],
    permissions: ["Uses your Anthropic API key", "Oretha verifies the model list before saving"],
    brandColor: "#d97757",
    keyHint: "sk-ant-… Anthropic API key",
    keyUrl: "https://console.anthropic.com/settings/keys",
    setupSteps: ["Create an Anthropic API key.", "Paste it here; Oretha verifies the model list before saving."],
  }),
  oauthSoon({
    id: "github-oauth",
    name: "GitHub (OAuth)",
    category: "Work & code",
    desc: "GitHub via OAuth sign-in, no token paste",
    enables: ["Browser approval instead of a pasted token", "Repository access after Oretha app registration"],
    permissions: ["GitHub OAuth app scopes control access", "The token connector above works today"],
    brandColor: "#f5f5f5",
    docsUrl: "https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps",
    setupSteps: ["Oretha needs its GitHub OAuth app registered first.", "Use the GitHub token connector above until OAuth is real."],
  }),
];

export const CONNECTOR_CATEGORIES = [
  ...new Set(CONNECTOR_CATALOG.map((connector) => connector.category)),
];

/* Which part of Oretha each connection feeds ("used by"). Some feed a
 * surface today (GitHub/Linear → task board, AgentMail → mailroom,
 * model keys → chat); the rest are verified and ready for workflows
 * and briefings as those roll out. The Programs tab says exactly
 * that — this map never claims a live feed that does not exist. */
export const ORETHA_PROGRAMS = [
  { id: "task-board", label: "Task board", detail: "Assigned work lands on your board" },
  { id: "mailroom", label: "Mailroom & inbox", detail: "Email triage and task intake" },
  { id: "dashboard", label: "Dashboard & briefings", detail: "Schedule, money, and today at a glance" },
  { id: "office", label: "Office & agents", detail: "Your crew works with these tools" },
  { id: "media", label: "Media & audience", detail: "Video, social, and publishing" },
  { id: "workflows", label: "Workflows & automations", detail: "Events and actions between tools" },
  { id: "chat-models", label: "Chat (your model keys)", detail: "Bring your own model to chat" },
] as const;

export type OrethaProgramId = (typeof ORETHA_PROGRAMS)[number]["id"];

export const CONNECTOR_USED_BY: Record<ConnectorKind, OrethaProgramId[]> = {
  google: ["dashboard", "workflows"],
  gmail: ["mailroom", "dashboard"],
  gcalendar: ["dashboard", "office"],
  drive: ["office", "workflows"],
  youtube: ["media"],
  github: ["task-board", "workflows"],
  linear: ["task-board"],
  slack: ["office", "workflows"],
  discord: ["office", "media"],
  notion: ["office", "dashboard"],
  airtable: ["workflows", "dashboard"],
  email: ["mailroom"],
  stripe: ["dashboard", "workflows"],
  hubspot: ["office", "workflows"],
  salesforce: ["office", "workflows"],
  shopify: ["dashboard", "workflows"],
  woocommerce: ["dashboard", "workflows"],
  wordpress: ["media", "workflows"],
  x: ["media"],
  linkedin: ["media"],
  facebook: ["media"],
  instagram: ["media"],
  tiktok: ["media"],
  zoom: ["office", "dashboard"],
  calendly: ["office", "dashboard"],
  quickbooks: ["dashboard", "workflows"],
  telnyx: ["office", "workflows"],
  n8n: ["workflows"],
  zapier: ["workflows"],
  make: ["workflows"],
  webhook: ["workflows"],
  "rest-api": ["workflows"],
  vercel: ["workflows", "dashboard"],
  neon: ["workflows", "dashboard"],
  groq: ["chat-models"],
  openai: ["chat-models"],
  anthropic: ["chat-models"],
  "github-oauth": ["task-board"],
};

export function connectorUsedBy(kind: string): { id: string; label: string }[] {
  const ids = CONNECTOR_USED_BY[kind as ConnectorKind] ?? [];
  return ids
    .map((id) => ORETHA_PROGRAMS.find((program) => program.id === id))
    .filter((program): program is (typeof ORETHA_PROGRAMS)[number] => Boolean(program))
    .map((program) => ({ id: program.id, label: program.label }));
}

export function connectorEntry(kind: string): ConnectorCatalogEntry | undefined {
  return CONNECTOR_CATALOG.find((connector) => connector.id === kind);
}

export function isGoogleService(kind: string): kind is GoogleServiceId {
  return kind in GOOGLE_SERVICES;
}
