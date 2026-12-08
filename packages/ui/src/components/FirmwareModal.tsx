import { useLayoutEffect, useState } from "preact/hooks";
import type { ComputedDiagram, FirmwareLanguage } from "@jumperbench/core";
import { generateFirmwarePinMap } from "@jumperbench/core";
import { IconCheck, IconDownload, IconFileCode, IconX } from "./Icons.js";

interface FirmwareModalProps {
  computed: ComputedDiagram;
  onClose: () => void;
  onCopied?: (msg: string) => void;
}

const LANGUAGES: Array<{ id: FirmwareLanguage; label: string; ext: string }> = [
  { id: "arduino", label: "Arduino / C++", ext: "h" },
  { id: "micropython", label: "MicroPython", ext: "py" },
  { id: "circuitpython", label: "CircuitPython", ext: "py" },
];

export function FirmwareModal({ computed, onClose, onCopied }: FirmwareModalProps) {
  const [lang, setLang] = useState<FirmwareLanguage>("arduino");
  const [copied, setCopied] = useState(false);

  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const result = generateFirmwarePinMap(computed.diagram, lang);
  const langMeta = LANGUAGES.find((l) => l.id === lang) ?? LANGUAGES[0]!;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(result.code);
      setCopied(true);
      onCopied?.(`Copied ${langMeta.label} pin map (${result.entries.length} pins)`);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onCopied?.("Could not access clipboard — select & copy manually");
    }
  };

  const handleDownload = () => {
    const slug =
      computed.diagram.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_|_$/g, "") || "jumperbench_pins";
    const blob = new Blob([result.code + "\n"], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}_pins.${langMeta.ext}`;
    a.click();
    URL.revokeObjectURL(url);
    onCopied?.(`Downloaded ${slug}_pins.${langMeta.ext}`);
  };

  return (
    <div
      class="jb-popover-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        class="jb-modal jb-modal-lg"
        role="dialog"
        aria-label="Export Firmware Pin Map"
        style={{ maxWidth: "620px" }}
      >
        <div class="jb-modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: "9px" }}>
            <div class="jb-part-icon-box" style={{ width: "28px", height: "28px" }}>
              <IconFileCode size={14} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: "13.5px" }}>Firmware Pin Map</div>
              <div style={{ fontSize: "11px", color: "var(--jb-text-subtle)" }}>
                Ready-to-paste pin constants matching your exact wiring ({result.entries.length}{" "}
                {result.entries.length === 1 ? "signal" : "signals"})
              </div>
            </div>
          </div>
          <button
            type="button"
            class="jb-btn jb-btn-ghost jb-btn-icon-sm"
            onClick={onClose}
            aria-label="Close"
          >
            <IconX size={15} />
          </button>
        </div>

        <div class="jb-modal-tabbar">
          {LANGUAGES.map((item) => (
            <button
              key={item.id}
              type="button"
              class={`jb-tab ${lang === item.id ? "jb-tab-active" : ""}`}
              onClick={() => {
                setLang(item.id);
                setCopied(false);
              }}
            >
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <div class="jb-modal-body" style={{ padding: "14px 16px" }}>
          <pre
            style={{
              margin: 0,
              padding: "12px 14px",
              borderRadius: "8px",
              border: "1px solid var(--jb-border)",
              background: "var(--jb-surface-alt)",
              color: "var(--jb-text)",
              fontFamily: "var(--jb-mono)",
              fontSize: "11.5px",
              lineHeight: 1.55,
              overflowX: "auto",
              maxHeight: "340px",
              userSelect: "text",
            }}
          >
            <code>{result.code}</code>
          </pre>
        </div>

        <div class="jb-modal-footer">
          <button
            type="button"
            class="jb-btn jb-btn-sm"
            onClick={handleDownload}
          >
            <IconDownload size={13} />
            <span>Download .{langMeta.ext}</span>
          </button>
          <button
            type="button"
            class="jb-btn jb-btn-primary jb-btn-sm"
            onClick={() => void handleCopy()}
          >
            {copied ? <IconCheck size={13} /> : <IconFileCode size={13} />}
            <span>{copied ? "Copied!" : "Copy Code"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
