import { useEffect, useState } from "react";
import QRCode from "qrcode";
import Button from "../shared/button";
import { copyText, roomJoinUrl } from "../../lib/share";
import type { Language } from "../../lib/i18n";
import { t } from "../../lib/i18n";

interface SharePanelProps {
  roomCode: string;
  language: Language;
}

export default function SharePanel({ roomCode, language }: SharePanelProps) {
  const [qr, setQr] = useState<string>("");
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const link = roomJoinUrl(roomCode);

  useEffect(() => {
    void QRCode.toDataURL(link, {
      margin: 1,
      width: 220,
      color: { dark: "#1c1220", light: "#eef2ff" },
    })
      .then(setQr)
      .catch((error: unknown) => console.error("QR code error:", error));
  }, [link]);

  const copy = async (value: string, kind: "code" | "link") => {
    if (!(await copyText(value))) return;
    setCopied(kind);
    window.setTimeout(() => setCopied(null), 1500);
  };

  return (
    <section className="panel p-5 text-center">
      <p className="gold-label">{t(language, "joinThisTable")}</p>
      <p className="mt-2 text-4xl font-black tracking-[0.2em] text-[var(--text)]" dir="ltr">
        {roomCode}
      </p>
      {qr ? (
        <img
          src={qr}
          alt={`QR code to join room ${roomCode}`}
          className="mx-auto mt-4 h-[150px] w-[150px] rounded-2xl"
        />
      ) : (
        <div className="mx-auto mt-4 h-[150px] w-[150px] rounded-2xl bg-[var(--bg-elevated)]" />
      )}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={() => void copy(roomCode, "code")}>
          {t(language, copied === "code" ? "copied" : "copyCode")}
        </Button>
        <Button variant="outline" onClick={() => void copy(link, "link")}>
          {t(language, copied === "link" ? "copied" : "copyLink")}
        </Button>
      </div>
    </section>
  );
}
