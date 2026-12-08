/** Local app actions must work in hosts whose iframe sandbox blocks native forms. */
export function submitLocalForm(form: HTMLFormElement | null) {
  if (!form?.reportValidity()) return;
  const EventClass = form.ownerDocument.defaultView?.Event ?? Event;
  form.dispatchEvent(new EventClass("submit", { bubbles: true, cancelable: true }));
}

export function handleLocalFormKeyDown(event: KeyboardEvent) {
  if (event.key !== "Enter" || event.defaultPrevented || event.isComposing || event.repeat) return;
  const target = event.target;
  if (!(target instanceof HTMLInputElement) || ["checkbox", "radio", "button", "submit", "reset"].includes(target.type)) return;
  const form = target.form;
  if (!form) return;
  event.preventDefault();
  const button = [...form.ownerDocument.querySelectorAll<HTMLButtonElement>("button[data-local-submit]")]
    .find(candidate => candidate.form === form && !candidate.disabled);
  button?.click();
}
