// Dialogblatt: öffnet per Knopf, schließt per X oder Klick daneben. render() füllt es beim Öffnen.
export function setupSheet(dialog, openers, render) {
  for (const button of openers) {
    button.addEventListener("click", () => {
      render();
      dialog.showModal();
      dialog.querySelector(".sheet-body").scrollTop = 0;
    });
  }
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog || e.target.closest("[data-close]")) dialog.close();
  });
}
