import { getPartPowerSupport } from "@jumperbench/core";
import type { BoardSpec, NormalizedBoard } from "@jumperbench/core";

type SupportPart = Pick<BoardSpec, "kind" | "template" | "catalogId" | "powerProfile"> | NormalizedBoard;

/** Describes implemented power coverage. It never implies a hardware measurement. */
export function PowerSupportBadge({ part, expanded = false }: { part: SupportPart; expanded?: boolean }) {
  const support = getPartPowerSupport(part);
  const badge = <span class={`jb-power-support jb-power-support-${support.status}`} data-power-support={support.status}
    title={support.detail} aria-label={`Power support: ${support.label}`}>{support.label}</span>;
  if (!expanded) return badge;
  return <details class="jb-power-support-details"><summary>{badge}<span>Power model coverage</span></summary>
    <p class="jb-field-hint">{support.detail}</p>
    {support.basis && <p class="jb-field-hint">Data basis: {support.basis}. A configured or estimated model is not a measured hardware result.</p>}
    {support.sources.length > 0 && <div class="jb-power-support-sources"><span class="jb-label">Model sources</span>
      {support.sources.map(source => <p class="jb-field-hint" key={source}>{source}</p>)}</div>}
  </details>;
}
