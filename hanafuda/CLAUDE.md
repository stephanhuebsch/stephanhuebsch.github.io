# Hanafuda

## Tabletts und Karten: bei jedem Spiel prüfen

Wer unter Einstellungen, Design ein Zubehör wählt, sieht auf jedem Hintergrund links und rechts am Bildschirmrand oder
in den Ecken zwei Tabletts mit Matcha (`js/trays.js`). Für **jedes Spiel**, also Koi-Koi und alle, die noch kommen, gilt:

- Keine Karte darf „auf“ einem Tablett abgelegt werden. Die Tabletts stehen immer so weit am Rand, dass sich alle Karten
  und das Deck ausgehen. Im Zweifel weicht das Tablett, nie die Karte.
- Im Steingarten dürfen die Tabletts auch die Steine nicht überlappen.
- Die beiden Tabletts stehen nie auf gleicher Höhe, das sieht nicht gut aus. Ecken und asymmetrische Anordnungen sind erwünscht.
- Nur wenn links und rechts nicht beide Platz haben, stehen beide auf derselben Seite, dann leicht horizontal versetzt.

So wird es umgesetzt:

- Jedes Spiel liefert `boxes()`: die Kästen (`cardBox()` in `js/layout.js`) von **allem**, wo im Lauf des Spiels Karten
  liegen können, auch wenn dort gerade keine liegt. Das sind Feld mit allen möglichen Plätzen, eigene Hand samt Anheben,
  Hand des Gegners, Deck und die gewonnenen Karten beider Seiten.
  Vorbild ist `boxes()` in `js/koikoi-layout.js`.
- Koi-Koi hält im Hochformat die letzte Spalte des Felds frei (`edge`), solange Zubehör gewählt ist. Braucht das Feld sie doch
  (mehr als 11 Plätze, sehr selten), meldet das Spiel das über `onRoom`, und die Tabletts weichen.
- Beim Start ruft das Spiel `showTrays(game.boxes)` auf (s. `startGame()` in `js/app.js`). Den Platz sucht `js/trays.js`;
  reicht er nicht, wird das Tablett kleiner, rückt weiter hinaus oder bleibt ganz weg.

Vor dem Commit eines neuen Spiels oder einer geänderten Tischaufteilung im Browser nachmessen, dass keine Karte, kein Platz
und kein Deck ein Tablett berührt:

- hoch und quer am Handy (z. B. 320 × 568, 375 × 812, 740 × 360), am Tablet (820 × 1180) und am Desktop (1280 × 800, 1920 × 1080)
- auf Spielmatte und Steingarten, mit eckigem (`hell`, `sushi`, `sake`: `square` in `js/designs.js`) und rundem Tablett (`schwarz`) und einer Figur (`maneki`: `whole`)
- mit der größten Zahl an Karten, die auf dem Tisch liegen kann
