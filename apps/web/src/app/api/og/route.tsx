import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";

export const runtime = "edge";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const title = (
    searchParams.get("title") || "Ask me anything anonymously on Que.fm"
  ).slice(0, 120);
  const username = (searchParams.get("username") || "quefm")
    .replace(/^@/, "")
    .slice(0, 32);
  const subtitle = (
    searchParams.get("subtitle") ||
    "Anonymous questions, 15-second voice replies, and live polls."
  ).slice(0, 140);
  const verified = searchParams.get("verified") === "1";

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background:
            "linear-gradient(135deg, #090d16 0%, #171c2b 55%, #2d141c 100%)",
          padding: "56px 64px",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                width: "52px",
                height: "52px",
                borderRadius: "16px",
                background: "linear-gradient(135deg, #FF3B5C 0%, #FF5A36 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "28px",
                fontWeight: 800,
              }}
            >
              Q
            </div>
            <div style={{ display: "flex", fontSize: "34px", fontWeight: 800 }}>
              <span>que</span>
              <span style={{ color: "#FF5A36" }}>.fm</span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              borderRadius: "999px",
              border: "1px solid rgba(255,255,255,0.16)",
              background: "rgba(255,255,255,0.06)",
              padding: "10px 22px",
              fontSize: "22px",
              fontWeight: 700,
              color: "#f8fafc",
            }}
          >
            <span>@{username}</span>
            {verified && (
              <span
                style={{
                  color: "#FF5A36",
                  fontSize: "22px",
                  fontWeight: 900,
                }}
              >
                ✓
              </span>
            )}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "18px",
            marginTop: "24px",
          }}
        >
          <div
            style={{
              fontSize: "52px",
              fontWeight: 800,
              lineHeight: 1.15,
              letterSpacing: "-0.02em",
              color: "#ffffff",
            }}
          >
            {title}
          </div>
          <div
            style={{
              fontSize: "26px",
              fontWeight: 500,
              lineHeight: 1.4,
              color: "#cbd5e1",
            }}
          >
            {subtitle}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(255,255,255,0.12)",
            paddingTop: "24px",
            fontSize: "20px",
            color: "#94a3b8",
          }}
        >
          <span>ASK · VOICE · REPEAT · ANONYMOUSLY</span>
          <span style={{ color: "#FF5A36", fontWeight: 700 }}>
            que-fm.vercel.app/@{username}
          </span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    }
  );
}
