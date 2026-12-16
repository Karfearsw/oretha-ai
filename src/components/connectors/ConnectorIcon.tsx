"use client";

/* Inline connector brand marks. Simplified, recognizable glyphs drawn
 * locally — no hotlinked logos that can expire or track the user.
 *
 * Tile backgrounds are chosen per brand so the glyph stays unmistakable
 * at card size in both themes (owner audit, Dec 16 2026): multi-colour
 * marks (Google, Gmail, Drive, Slack, Airtable) sit on white like the
 * real logos instead of muddying into a brand-colour tile, white glyphs
 * never sit on a pale tile (TikTok cyan, Shopify green, AgentMail
 * gold), and every tile carries a mid-grey edge so it reads on light
 * cards as well as dark glass. */

const TILE_BG: Record<string, string> = {
  // Multi-colour marks on white, like the real logos.
  google: "linear-gradient(145deg,#ffffff,#eef1f6)",
  gmail: "linear-gradient(145deg,#ffffff,#eef1f6)",
  gcalendar: "linear-gradient(145deg,#ffffff,#eef1f6)",
  drive: "linear-gradient(145deg,#ffffff,#eef1f6)",
  slack: "linear-gradient(145deg,#ffffff,#eef1f6)",
  airtable: "linear-gradient(145deg,#ffffff,#eef1f6)",
  linear: "linear-gradient(145deg,#ffffff,#e8eaf6)",
  // Dark tiles for white / neon glyphs.
  github: "linear-gradient(145deg,#2a2a2e,#0a0a0c)",
  "github-oauth": "linear-gradient(145deg,#2a2a2e,#0a0a0c)",
  notion: "linear-gradient(145deg,#2a2a2e,#0a0a0c)",
  x: "linear-gradient(145deg,#2a2a2e,#0a0a0c)",
  vercel: "linear-gradient(145deg,#2a2a2e,#0a0a0c)",
  webhook: "linear-gradient(145deg,#2a2a2e,#0a0a0c)",
  "rest-api": "linear-gradient(145deg,#2a2a2e,#14101f)",
  tiktok: "linear-gradient(145deg,#1c1c22,#0a0a0c)",
  email: "linear-gradient(145deg,#2a2110,#141007)",
  // Deepened brand tiles where the catalog colour is too pale for a
  // white glyph (contrast checked against #fff).
  shopify: "linear-gradient(145deg,#55883a,#466f2e)",
  hubspot: "linear-gradient(145deg,#d94f30,#c2431f)",
  neon: "linear-gradient(145deg,#00e599,#00c47f)",
  telnyx: "linear-gradient(145deg,#008a63,#006e4e)",
  salesforce: "linear-gradient(145deg,#0077b6,#005f92)",
  zoom: "linear-gradient(145deg,#1a6fd4,#145aa8)",
  zapier: "linear-gradient(145deg,#e04400,#bf3a00)",
  quickbooks: "linear-gradient(145deg,#1f7a14,#17600f)",
  groq: "linear-gradient(145deg,#d93a1e,#b92e14)",
  anthropic: "linear-gradient(145deg,#c05f3c,#a34e2f)",
  openai: "linear-gradient(145deg,#0b7a5f,#08634d)",
  n8n: "linear-gradient(145deg,#d63a5f,#b92c4d)",
  // MCP server marks.
  "mcp-filesystem": "linear-gradient(145deg,#d4a017,#b8860b)",
  "mcp-postgres": "linear-gradient(145deg,#336791,#274e6e)",
  "mcp-browser": "linear-gradient(145deg,#7c5cff,#5f3fe0)",
  "mcp-memory": "linear-gradient(145deg,#e1306c,#b81f52)",
  "mcp-fetch": "linear-gradient(145deg,#0a8a7a,#06685c)",
  "mcp-custom": "linear-gradient(145deg,#2a2a2e,#14101f)",
};

function Glyph({ id }: { id: string }) {
  switch (id) {
    case "google":
      return (
        <>
          <path fill="#4285f4" d="M39.6 24.5c0-1.5-.1-2.9-.4-4.3H24v8.1h8.8a7.5 7.5 0 0 1-3.3 4.9v4h5.3c3.1-2.9 4.8-7.1 4.8-12.7Z" />
          <path fill="#34a853" d="M24 40c4.4 0 8.1-1.5 10.8-4l-5.3-4c-1.5 1-3.4 1.6-5.5 1.6-4.2 0-7.8-2.8-9.1-6.7H9.4v4.2A16 16 0 0 0 24 40Z" />
          <path fill="#fbbc05" d="M14.9 26.9a9.6 9.6 0 0 1 0-6.2v-4.2H9.4a16 16 0 0 0 0 14.6l5.5-4.2Z" />
          <path fill="#ea4335" d="M24 14.4c2.4 0 4.5.8 6.2 2.4l4.6-4.6A16 16 0 0 0 9.4 16.5l5.5 4.2c1.3-3.8 4.9-6.3 9.1-6.3Z" />
        </>
      );
    case "gmail":
      return (
        <>
          <path fill="#4285f4" d="M8 14v20h6V22L8 16Z" />
          <path fill="#34a853" d="M34 22v12h6V14l-6 8Z" />
          <path fill="#fbbc05" d="M34 14v8l-10 7-10-7v-8l10 7Z" />
          <path fill="#ea4335" d="M8 14l6 2 10 5 10-5 6-2-3-4H11Z" />
        </>
      );
    case "gcalendar":
      return (
        <>
          <rect x="9" y="10" width="30" height="30" rx="4" fill="#fff" />
          <path fill="#4285f4" d="M9 14a4 4 0 0 1 4-4h22a4 4 0 0 1 4 4v6H9Z" />
          <text x="24" y="35" textAnchor="middle" fontSize="15" fontWeight="700" fill="#4285f4">31</text>
        </>
      );
    case "drive":
      return (
        <>
          <path fill="#34a853" d="m18 10 7 12-7 12H8L18 10Z" />
          <path fill="#fbbc05" d="m30 10 10 18-6 10L25 22Z" />
          <path fill="#4285f4" d="M11 34h26l-3 6H14Z" transform="translate(0 -6)" />
        </>
      );
    case "youtube":
      return (
        <>
          <rect x="7" y="13" width="34" height="22" rx="6" fill="#ff0033" />
          <path fill="#fff" d="m21 18 11 6-11 6Z" />
        </>
      );
    case "github":
    case "github-oauth":
      return <path fill="#fff" d="M24 8a16 16 0 0 0-5 31.2c.8.1 1.1-.3 1.1-.8v-2.8c-4.5 1-5.4-2.2-5.4-2.2-.7-1.9-1.8-2.4-1.8-2.4-1.5-1 .1-1 .1-1 1.6.1 2.5 1.7 2.5 1.7 1.4 2.5 3.8 1.8 4.7 1.4.1-1.1.6-1.8 1-2.2-3.6-.4-7.3-1.8-7.3-8 0-1.8.6-3.2 1.7-4.4-.2-.4-.7-2.1.2-4.4 0 0 1.4-.4 4.5 1.7a15.7 15.7 0 0 1 8.2 0c3.1-2.1 4.5-1.7 4.5-1.7.9 2.3.4 4 .2 4.4 1.1 1.2 1.7 2.6 1.7 4.4 0 6.2-3.8 7.6-7.4 8 .6.5 1.1 1.5 1.1 3v4.4c0 .5.3.9 1.1.8A16 16 0 0 0 24 8Z" />;
    case "linear":
      return (
        <>
          <circle cx="24" cy="24" r="15" fill="#5e6ad2" />
          <path stroke="#fff" strokeWidth="3" d="M13 29 29 13M17 34 34 17M25 36l11-11" />
        </>
      );
    case "slack":
      return (
        <>
          <rect x="13" y="8" width="7" height="18" rx="3.5" fill="#36c5f0" />
          <rect x="28" y="22" width="7" height="18" rx="3.5" fill="#2eb67d" />
          <rect x="8" y="28" width="18" height="7" rx="3.5" fill="#ecb22e" />
          <rect x="22" y="13" width="18" height="7" rx="3.5" fill="#e01e5a" />
        </>
      );
    case "discord":
      return <path fill="#fff" d="M35 13c-2.2-1-4.5-1.7-6.8-2l-.3.6a24 24 0 0 1 5.8 2.9 19 19 0 0 0-20.4 0A24 24 0 0 1 19.1 11l-.3-.6c-2.3.3-4.6 1-6.8 2C7.7 18.8 6.5 25 7 31.2c2.9 2.1 5.7 3.4 8.5 4.2l1.4-2.3c-1.5-.6-3-1.3-4.3-2.2l1-1c5.7 2.6 11.9 2.6 17.5 0l1 1c-1.3.9-2.8 1.6-4.3 2.2l1.4 2.3c2.8-.8 5.6-2.1 8.5-4.2.6-7.1-1.1-13.3-4.7-18.2ZM18.5 28c-1.4 0-2.5-1.3-2.5-2.8s1.1-2.8 2.5-2.8 2.6 1.3 2.5 2.8c0 1.5-1.1 2.8-2.5 2.8Zm10 0c-1.4 0-2.5-1.3-2.5-2.8s1.1-2.8 2.5-2.8 2.6 1.3 2.5 2.8c0 1.5-1.1 2.8-2.5 2.8Z" transform="translate(1 1)" />;
    case "notion":
      return <path fill="#fff" d="M13 10h19l4 5v23H16l-4-4V13Zm4 5v18h4V21l8 12h4V15h-4v11l-7-11Z" />;
    case "airtable":
      return (
        <>
          <path fill="#f82b60" d="M8 15 24 8l16 7-16 7Z" />
          <path fill="#fc636b" d="m8 15 16 7v18L8 33Z" />
          <path fill="#ffb400" d="m40 15-16 7v18l16-7Z" />
        </>
      );
    case "email":
      return (
        <>
          <rect x="8" y="13" width="32" height="22" rx="4" fill="#fff" />
          <path fill="none" stroke="#d4a017" strokeWidth="3" d="m10 16 14 11 14-11" />
        </>
      );
    case "stripe":
      return <path fill="#fff" d="M33 15.5c-2-1.2-5-1.8-8.2-1.8-6 0-10 3-10 7.6 0 9.4 18.2 5.1 18.2 11.2 0 1.7-1.8 2.7-4.8 2.7-3.5 0-7-1-9.7-2.8l-1.6 6.2c2.8 1.8 7 2.9 11.2 2.9 6.6 0 11-3.1 11-8 0-9.8-18.3-5.5-18.3-11 0-1.6 1.6-2.5 4.4-2.5 2.9 0 5.8.8 8.3 2.3Z" transform="translate(-1 -4)" />;
    case "hubspot":
      return (
        <>
          <circle cx="24" cy="24" r="7" fill="none" stroke="#fff" strokeWidth="4" />
          <circle cx="24" cy="9" r="4" fill="#fff" />
          <circle cx="38" cy="33" r="4" fill="#fff" />
          <circle cx="10" cy="33" r="4" fill="#fff" />
          <path stroke="#fff" strokeWidth="3" d="M24 13v4m6 12 4 2m-20 0 4-2" />
        </>
      );
    case "salesforce":
      return <path fill="#fff" d="M34.5 18.5A11 11 0 0 0 14 21a9 9 0 0 0 1.8 17.8h20.4A8.7 8.7 0 0 0 39 31a8.5 8.5 0 0 0-4.5-12.5Z" />;
    case "shopify":
      return (
        <>
          <path fill="#fff" d="M31 12h-5l-2 5h-9l-2 24h24L34 17h-5Zm-7 0a4 4 0 0 1 4 4h-6l2-4Z" />
          <path fill="#95bf47" d="M24 25c-3 1-4 3-4 5 2 0 3-1 4-2 1 1 2 2 4 2 0-2-1-4-4-5Z" />
        </>
      );
    case "woocommerce":
      return (
        <>
          <rect x="7" y="12" width="34" height="22" rx="6" fill="#fff" />
          <path fill="#96588a" d="m17 36 3 6 4-6Z" />
          <text x="24" y="28" textAnchor="middle" fontSize="13" fontWeight="800" fill="#96588a">Woo</text>
        </>
      );
    case "wordpress":
      return (
        <>
          <circle cx="24" cy="24" r="16" fill="none" stroke="#fff" strokeWidth="3" />
          <path fill="#fff" d="m11 15 5 18 4-12 4 12 5-18h-5l-2.5 10L19 15h-3l-2.5 10L11 15Z" />
        </>
      );
    case "x":
      return <path fill="#fff" d="M29 20 39 8h-4l-8 10L20 8H8l11 15L8 38h4l9-11 7 11h12Zm-3 13L15 11h4l11 22Z" transform="translate(0 1)" />;
    case "linkedin":
      return (
        <>
          <rect x="9" y="9" width="30" height="30" rx="4" fill="#fff" />
          <path fill="#0a66c2" d="M15 20h5v13h-5Zm2.5-8a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6ZM23 20h4.8v2h.1c.7-1.3 2.3-2.6 4.8-2.6 5.1 0 6 3.4 6 7.8V33h-5v-5.2c0-1.2 0-2.8-1.7-2.8s-2 1.3-2 2.7V33h-5Z" transform="translate(-3 -1)" />
        </>
      );
    case "facebook":
      return <path fill="#fff" d="M31 40V27h5l1-6h-6v-4c0-2 1-3 3-3h3V8h-5c-5 0-8 3-8 8v5h-5v6h5v13Z" />;
    case "instagram":
      return (
        <>
          <rect x="10" y="10" width="28" height="28" rx="8" fill="none" stroke="#fff" strokeWidth="3.5" />
          <circle cx="24" cy="24" r="7" fill="none" stroke="#fff" strokeWidth="3.5" />
          <circle cx="33" cy="15" r="2" fill="#fff" />
        </>
      );
    case "tiktok":
      return (
        <>
          <path fill="#25f4ee" d="M30 8v19.5a7 7 0 1 1-5-6.7v-5.2a12 12 0 1 0 10 11.9V18c2.4 2 5.2 3.1 8 3.4V15c-3.8-.4-7-2.5-8.7-6Z" transform="translate(-4 1)" />
          <path fill="#fe2c55" d="M32 8v19.5a7 7 0 1 1-5-6.7v-5.2a12 12 0 1 0 10 11.9V18c2.4 2 5.2 3.1 8 3.4V15c-3.8-.4-7-2.5-8.7-6Z" transform="translate(-3 1)" opacity=".85" />
          <path fill="#fff" d="M31 8v19.5a7 7 0 1 1-5-6.7v-5.2a12 12 0 1 0 10 11.9V18c2.4 2 5.2 3.1 8 3.4V15c-3.8-.4-7-2.5-8.7-6Z" transform="translate(-4 1)" />
        </>
      );
    case "zoom":
      return (
        <>
          <rect x="8" y="15" width="22" height="18" rx="5" fill="#fff" />
          <path fill="#fff" d="m31 22 9-5v14l-9-5Z" />
        </>
      );
    case "calendly":
      return <path fill="#fff" d="M35 15a14 14 0 1 0 0 18l-5-5a7 7 0 1 1 0-8Z" />;
    case "quickbooks":
      return (
        <>
          <circle cx="24" cy="24" r="16" fill="#fff" />
          <text x="24" y="30" textAnchor="middle" fontSize="15" fontWeight="800" fill="#2ca01c">qb</text>
        </>
      );
    case "telnyx":
      return (
        <>
          <path fill="#fff" d="M12 10h7l3 9-5 4a24 24 0 0 0 8 8l4-5 9 3v7c0 1-1 2-2 2C20 38 10 28 10 12c0-1 1-2 2-2Z" />
          <path fill="none" stroke="#fff" strokeWidth="3" d="M29 10a9 9 0 0 1 9 9m-9-15a15 15 0 0 1 15 15" transform="translate(-5 0)" />
        </>
      );
    case "n8n":
      return (
        <>
          <circle cx="12" cy="24" r="5" fill="#fff" />
          <circle cx="27" cy="14" r="5" fill="#fff" />
          <circle cx="27" cy="34" r="5" fill="#fff" />
          <circle cx="39" cy="24" r="4" fill="#fff" />
          <path stroke="#fff" strokeWidth="3" d="m16 21 6-4m-6 10 6 4m10-13 3 3m-3 7 3-3" />
        </>
      );
    case "zapier":
      return <path fill="#fff" d="M27 5 10 28h11l-3 15L36 18H24Z" />;
    case "make":
      return (
        <>
          <circle cx="14" cy="14" r="6" fill="#fff" />
          <circle cx="34" cy="14" r="6" fill="#fff" opacity=".75" />
          <circle cx="24" cy="34" r="6" fill="#fff" opacity=".55" />
          <path stroke="#fff" strokeWidth="3" d="M20 14h8m-12 5 4 9m12-9-4 9" />
        </>
      );
    case "webhook":
      return (
        <>
          <path fill="none" stroke="#d4a017" strokeWidth="4" strokeLinecap="round" d="M20 8v18a8 8 0 0 0 16 0v-4" />
          <circle cx="36" cy="17" r="5" fill="#d4a017" />
          <circle cx="20" cy="8" r="4" fill="#fff" />
        </>
      );
    case "rest-api":
      return (
        <text x="24" y="32" textAnchor="middle" fontSize="24" fontWeight="700" fill="#c4b5fd">
          {"{ }"}
        </text>
      );
    case "vercel":
      return <path fill="#fff" d="M24 10 42 38H6Z" />;
    case "neon":
      return <path fill="#06231b" d="M14 38V10l20 20V10h6v28L20 18v20Z" transform="translate(-2 0)" />;
    case "groq":
      return <path fill="#fff" d="M28 5 11 27h10l-3 16L36 19H25Z" />;
    case "openai":
      return (
        <>
          <circle cx="24" cy="15" r="8" fill="none" stroke="#fff" strokeWidth="4" />
          <circle cx="15" cy="29" r="8" fill="none" stroke="#fff" strokeWidth="4" opacity=".8" />
          <circle cx="33" cy="29" r="8" fill="none" stroke="#fff" strokeWidth="4" opacity=".65" />
        </>
      );
    case "anthropic":
      return <path fill="#fff" d="m24 8 13 32h-7l-2-6H20l-2 6h-7Zm0 13-2.5 7h5Z" />;
    /* MCP server marks (catalog in src/lib/mcpCatalog.ts). Servers that
     * wrap a known brand reuse that brand's glyph id instead. */
    case "mcp-filesystem":
      return (
        <>
          <path fill="#241a02" d="M8 14a4 4 0 0 1 4-4h8l4 5h12a4 4 0 0 1 4 4v3H8Z" opacity=".55" />
          <path fill="#241a02" d="m6 24 3-4h33l-4 16a4 4 0 0 1-4 3H11a4 4 0 0 1-4-5Z" />
        </>
      );
    case "mcp-postgres":
      return (
        <>
          <ellipse cx="24" cy="15" rx="13" ry="6" fill="#fff" />
          <path fill="#fff" d="M11 15v18c0 3.3 5.8 6 13 6s13-2.7 13-6V15c0 3.3-5.8 6-13 6s-13-2.7-13-6Z" opacity=".8" />
          <path fill="#336791" d="M11 24c0 3.3 5.8 6 13 6s13-2.7 13-6v3c0 3.3-5.8 6-13 6s-13-2.7-13-6Z" />
        </>
      );
    case "mcp-browser":
      return (
        <>
          <circle cx="24" cy="24" r="16" fill="none" stroke="#fff" strokeWidth="3.5" />
          <ellipse cx="24" cy="24" rx="7" ry="16" fill="none" stroke="#fff" strokeWidth="3" />
          <path stroke="#fff" strokeWidth="3" d="M9 19h30M9 29h30" />
        </>
      );
    case "mcp-memory":
      return (
        <>
          <path fill="#fff" d="M24 13c-3-3-8-4-13-4v30c5 0 10 1 13 4 3-3 8-4 13-4V9c-5 0-10 1-13 4Z" />
          <path stroke="#e1306c" strokeWidth="3" d="M24 13v30" />
        </>
      );
    case "mcp-fetch":
      return (
        <>
          <path fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" d="M24 8v22m0 0 9-9m-9 9-9-9" />
          <path fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" d="M10 38h28" />
        </>
      );
    case "mcp-custom":
      return (
        <text x="24" y="33" textAnchor="middle" fontSize="22" fontWeight="700" fill="#d4a017">
          {"</>"}
        </text>
      );
    default:
      return null;
  }
}

export function ConnectorIcon({
  id,
  name,
  brandColor,
  size = 48,
}: {
  id: string;
  name: string;
  brandColor: string;
  size?: number;
}) {
  const glyph = Glyph({ id });
  const known = glyph !== null;
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[14px]"
      style={{
        width: size,
        height: size,
        background:
          TILE_BG[id] ??
          `linear-gradient(145deg, ${brandColor}, ${brandColor}cc)`,
        /* Mid-grey edge + soft shadow: the tile reads on light cards
         * and dark glass alike. */
        border: "1px solid rgba(128,128,140,.45)",
        boxShadow:
          "inset 0 1px 0 rgba(255,255,255,.25), 0 2px 8px rgba(0,0,0,.28)",
      }}
      title={name}
    >
      {known ? (
        <svg
          viewBox="0 0 48 48"
          width={Math.round(size * 0.88)}
          height={Math.round(size * 0.88)}
          role="img"
          aria-label={`${name} logo`}
        >
          {glyph}
        </svg>
      ) : (
        /* Unknown id: a bold initial letter, never a blank circle. */
        <span
          className="font-display font-bold text-white"
          style={{ fontSize: Math.round(size * 0.44), lineHeight: 1 }}
        >
          {(name.trim().charAt(0) || "?").toUpperCase()}
        </span>
      )}
    </span>
  );
}
