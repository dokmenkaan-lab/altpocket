let initialized = false;
let announcer: HTMLDivElement | null = null;
let announceTimer: number | undefined;
let announcedField: Element | null = null;
const flagged = new WeakSet<Element>();
const announced = new WeakSet<Element>();

function linkError(el: HTMLElement, shown: boolean) {
  const errorId = el.dataset.error;
  if (!errorId) return;
  const ids = (el.getAttribute('aria-describedby') || '')
    .split(/\s+/)
    .filter((id) => id && id !== errorId);
  if (shown) ids.push(errorId);
  if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
  else el.removeAttribute('aria-describedby');
}

function spokenText(node: HTMLElement): string {
  const copy = node.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
  copy.querySelectorAll('[role="img"][aria-label]').forEach((n) => {
    n.replaceWith(`${n.getAttribute('aria-label')}: `);
  });
  return (copy.textContent || '').replace(/\s+/g, ' ').trim();
}

function announceError(el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) {
  const errorId = el.dataset.error;
  if (!errorId || !announcer) return;
  const errorEl = document.getElementById(errorId);
  if (!errorEl) return;
  const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : '';
  window.clearTimeout(announceTimer);
  announcer.textContent = '';
  announcedField = el;
  announceTimer = window.setTimeout(() => {
    if (announcer) announcer.textContent = label + spokenText(errorEl);
  }, 500);
}

function syncAria(target: EventTarget | null, announce = false) {
  if (!(target instanceof HTMLElement)) return;
  if (!target.matches('input, select, textarea')) return;
  const field = target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

  const supportsUserInvalid = CSS.supports('selector(:user-invalid)');
  const invalid = supportsUserInvalid
    ? field.matches(':user-invalid')
    : field.classList.contains('user-invalid-fallback');

  if (invalid) {
    if (announce && !announced.has(field)) {
      announceError(field);
      announced.add(field);
    }
    field.setAttribute('aria-invalid', 'true');
    linkError(field, true);
    flagged.add(field);
  } else if (flagged.has(field) || field.getAttribute('aria-invalid') !== 'true') {
    field.setAttribute('aria-invalid', 'false');
    linkError(field, false);
    flagged.delete(field);
    announced.delete(field);
    if (announcedField === field && announcer) {
      window.clearTimeout(announceTimer);
      announcer.textContent = '';
    }
  }
}

export function initFormValidationAria() {
  if (initialized) return;
  initialized = true;

  announcer = document.createElement('div');
  announcer.setAttribute('aria-live', 'polite');
  announcer.classList.add('visually-hidden');
  document.body.append(announcer);

  const dirtyFallback = new WeakMap<Element, { interacted: boolean; blurred: boolean }>();
  const needsFallback = !CSS.supports('selector(:user-invalid)');

  const updateFallback = (el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) => {
    const valid = el.validity.valid;
    el.classList.toggle('user-invalid-fallback', !valid);
    el.classList.toggle('user-valid-fallback', valid);
  };

  document.addEventListener(
    'blur',
    (e) => {
      const target = e.target;
      if (needsFallback && target instanceof HTMLElement && target.matches('input, select, textarea')) {
        const field = target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
        const st = dirtyFallback.get(field) || { interacted: false, blurred: false };
        st.blurred = true;
        dirtyFallback.set(field, st);
        if (st.interacted) updateFallback(field);
      }
      syncAria(target, true);
    },
    true
  );

  document.addEventListener('input', (e) => {
    const target = e.target;
    if (needsFallback && target instanceof HTMLElement && target.matches('input, select, textarea')) {
      const field = target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
      const st = dirtyFallback.get(field) || { interacted: false, blurred: false };
      st.interacted = true;
      dirtyFallback.set(field, st);
      if (st.blurred) updateFallback(field);
    }
    if (target instanceof HTMLElement && target.hasAttribute('aria-invalid')) {
      syncAria(target);
    }
  });

  document.addEventListener(
    'change',
    (e) => {
      const target = e.target;
      if (needsFallback && target instanceof HTMLElement && target.matches('input, select, textarea')) {
        const field = target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
        dirtyFallback.set(field, { interacted: true, blurred: true });
        updateFallback(field);
      }
      syncAria(target, true);
    },
    true
  );

  document.addEventListener(
    'invalid',
    (e) => {
      const target = e.target;
      if (target instanceof HTMLElement) {
        if (needsFallback && target.matches('input, select, textarea')) {
          const field = target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
          dirtyFallback.set(field, { interacted: true, blurred: true });
          updateFallback(field);
        }
        announced.add(target);
        syncAria(target);
      }
    },
    true
  );

  document.addEventListener(
    'reset',
    (e) => {
      const form = e.target;
      if (form instanceof HTMLFormElement) {
        window.setTimeout(() => {
          Array.from(form.elements).forEach((el) => {
            el.classList.remove('user-invalid-fallback', 'user-valid-fallback');
            dirtyFallback.delete(el);
            syncAria(el);
          });
        });
      }
    },
    true
  );
}
