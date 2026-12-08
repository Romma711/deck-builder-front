/**
 * Lleva el foco al primer campo inválido del formulario después de que React
 * pinte los errores (WCAG 3.3.1: el usuario de teclado o lector de pantalla
 * llega directo a lo que tiene que corregir). Si ningún campo quedó marcado
 * (p. ej. un error general), enfoca el aviso del formulario si lo hay.
 */
export function focusFirstInvalid(form: HTMLFormElement | null): void {
  if (!form) return;
  requestAnimationFrame(() => {
    const target =
      form.querySelector<HTMLElement>('[aria-invalid="true"]') ?? form.querySelector<HTMLElement>('[role="alert"]');
    if (target && !target.matches('input, select, textarea, button, a[href]') && !target.hasAttribute('tabindex')) {
      target.setAttribute('tabindex', '-1');
    }
    target?.focus();
  });
}
