import type { SafetyIssue } from "@jumperbench/core";
import { IconAlertTriangle, IconInfo, IconSparkles, IconX } from "./Icons.js";

interface SafetyBannerProps {
  issues: SafetyIssue[];
  expanded: boolean;
  floating?: boolean;
  canSendMessage: boolean;
  onSelectWire: (wireId: string) => void;
  onAskAi: (issue: SafetyIssue) => void;
  onClose: () => void;
}

export function SafetyBanner({
  issues,
  expanded,
  floating = false,
  canSendMessage,
  onSelectWire,
  onAskAi,
  onClose,
}: SafetyBannerProps) {
  if (!expanded || issues.length === 0) return null;
  const hasError = issues.some((i) => i.severity === "error");
  const hasWarning = issues.some((i) => i.severity === "warning");
  const toneClass = hasError
    ? "jb-safety-error"
    : hasWarning
      ? ""
      : "jb-safety-info";

  return (
    <section
      class={`jb-safety ${toneClass} ${floating ? "jb-safety-floating" : ""}`}
      aria-label="Power and safety guardrails"
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: "10px" }}>
        <div class="jb-safety-list" style={{ flex: 1, minWidth: 0 }}>
          {issues.map((issue) => {
            const badgeClass =
              issue.severity === "error"
                ? "jb-safety-badge-error"
                : issue.severity === "warning"
                  ? "jb-safety-badge-warning"
                  : "jb-safety-badge-info";
            return (
              <div key={issue.id} class="jb-safety-item">
                <div class="jb-safety-item-text">
                  {issue.severity === "info" ? (
                    <IconInfo size={14} style={{ flexShrink: 0, color: "#2563EB" }} />
                  ) : (
                    <IconAlertTriangle size={14} style={{ flexShrink: 0 }} />
                  )}
                  <span class={`jb-safety-badge ${badgeClass}`}>
                    {issue.severity}
                  </span>
                  <strong>{issue.title}:</strong>
                  <span>{issue.message}</span>
                </div>

                <div style={{ display: "flex", gap: "6px", flexShrink: 0 }}>
                  {issue.wireIds[0] && (
                    <button
                      type="button"
                      class="jb-btn jb-btn-sm"
                      onClick={() => onSelectWire(issue.wireIds[0]!)}
                    >
                      Inspect
                    </button>
                  )}
                  {canSendMessage && (
                    <button
                      type="button"
                      class="jb-btn jb-btn-sm jb-btn-primary"
                      onClick={() => onAskAi(issue)}
                    >
                      <IconSparkles size={12} />
                      <span>Ask AI</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          class="jb-btn jb-btn-ghost jb-btn-icon-sm"
          onClick={onClose}
          title="Hide safety banner"
          aria-label="Hide safety banner"
          style={{ flexShrink: 0 }}
        >
          <IconX size={14} />
        </button>
      </div>
    </section>
  );
}
