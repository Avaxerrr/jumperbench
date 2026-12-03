import type { SafetyIssue } from "@jumperbench/core";
import { IconAlertTriangle, IconSparkles, IconX } from "./Icons.js";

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

  return (
    <section
      class={`jb-safety ${hasError ? "jb-safety-error" : ""} ${floating ? "jb-safety-floating" : ""}`}
      aria-label="Power and safety guardrails"
    >
      <div class="jb-safety-list">
        {issues.map((issue) => (
          <div key={issue.id} class="jb-safety-item">
            <div class="jb-safety-item-text">
              <IconAlertTriangle size={14} style={{ flexShrink: 0 }} />
              <span
                class={`jb-safety-badge ${issue.severity === "error" ? "jb-safety-badge-error" : "jb-safety-badge-warning"}`}
              >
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
              <button
                type="button"
                class="jb-btn jb-btn-ghost jb-btn-icon-sm"
                onClick={onClose}
                title="Hide safety banner"
                aria-label="Hide safety banner"
              >
                <IconX size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
