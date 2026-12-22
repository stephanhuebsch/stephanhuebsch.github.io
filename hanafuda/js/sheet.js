// Zurücksetzen mit Rückfrage: ask ist der Knopf, box die Rückfrage mit [data-yes] und [data-no]
export function setupConfirm(ask, box, onYes) {
  const show = (asking) => { ask.hidden = asking; box.hidden = !asking; };
  ask.addEventListener("click", () => { show(true); box.querySelector("[data-no]").focus(); });
  box.querySelector("[data-no]").addEventListener("click", () => { show(false); ask.focus(); });
  box.querySelector("[data-yes]").addEventListener("click", () => {
    show(false);
    onYes(); // zeichnet neu und blendet ask aus, wenn es nichts mehr zurückzusetzen gibt
    ask.closest("dialog").querySelector("[data-close]").focus();
  });
}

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
