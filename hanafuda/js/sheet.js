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

// Seiten in einem Dialogblatt: Knöpfe mit data-goto öffnen .page[data-page], data-back führt zurück zur
// Übersicht (data-page="") oder zu der Seite, die in data-parent steht. Der Titel kommt aus data-title. onShow(id) füllt die Seite.
export function setupPages(dialog, onShow) {
  const pages = [...dialog.querySelectorAll(".page")];
  const back = dialog.querySelector("[data-back]");
  let current = "";
  function go(id) {
    current = id;
    for (const p of pages) p.hidden = p.dataset.page !== id;
    dialog.querySelector("h2").textContent = pages.find((p) => !p.hidden).dataset.title;
    back.hidden = !id;
    onShow(id);
    dialog.querySelector(".sheet-body").scrollTop = 0;
  }
  dialog.addEventListener("click", (e) => {
    const link = e.target.closest("[data-goto]");
    if (link) { go(link.dataset.goto); back.focus(); }
    else if (e.target.closest("[data-back]")) {
      const from = current;
      go(pages.find((p) => p.dataset.page === from).dataset.parent || "");
      dialog.querySelector(`[data-goto="${from}"]`).focus();
    }
  });
  return go;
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
