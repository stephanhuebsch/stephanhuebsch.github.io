# Hanafuda

Kartenspiel-App als PWA: Koi-Koi und Hachi-Hachi gegen die KI, Kartendesigns, Galerie. Reines HTML, CSS und ES-Module, ohne
Build-Schritt und ohne Abhängigkeiten zur Laufzeit. Nichts verlässt das Gerät. Kommentare und Texte im Code sind deutsch.
Was eine Datei tut, steht in ihrem Kopfkommentar; hier steht nur, wie alles zusammenhängt und woran man denken muss.
Diese Datei bleibt aktuell: Ändert sich etwas, das hier steht, oder kommt etwas dazu, woran man künftig denken muss, wird sie im
selben Commit angepasst.

## Aufbau

- **Start:** `index.html` (alle Dialoge, Spielregeln und Quellenangaben, auf Deutsch), `js/app.js` (Ansichten), `style.css`
- **Spiele:** `js/games.js` (Liste), `js/game-table.js` (Spieltisch für alle), `js/capture.js` (gemeinsame Spielzüge),
  `js/ai.js` (KI), `js/teacher.js` (Lehrmeister), `js/game-rules.js`, `js/dialogs.js`, `js/layout.js`.
  Je Spiel kommen dazu: `game-<id>.js`, `<id>-engine.js` (nur Regeln, ohne Anzeige), `-rules.js`, `-layout.js`, `-ai.js`,
  `-dialogs.js`, `-teacher.js`
- **Gegner:** `js/opponents.js` (Liste für alle Spiele: Stärke, eigene Art, Münzen, Profilbild), gewählt vor jeder neuen Partie in
  `js/opponent-picker.js`: immer den ganzen Bildschirm füllend; hinein und, wenn man nichts wählt, auch hinaus geht es durch Shoji-Türen (`js/doors.js`, gezeichnet
  von `tools/shoji/` mit dem Werkzeug aus `js/prints.js`, in mehreren Seitenverhältnissen, damit nichts verzerrt: `SHAPES` in `js/doors.js`); bei Hachi-Hachi zwei, mit Plätzen. In der Partie und in den Einstellungen stehen ihre ids als `foes`, in der
  Statistik als `won.<id>`: nie ändern. Bis Version 152 gab es nur `level`; das liest `foesIn()` noch. Die Figuren kommen aus den Karten,
  die drei Stärken sind Blumen; jedes Profilbild (`js/portrait.js`) ist ein Ausschnitt aus `vendor/cards-mantia/`, als fertiges Bild in `backgrounds/gegner/`: Als SVG so
  stark vergrößert bliebe Firefox bei jedem Wechsel stehen. **Nach jeder neuen Figur und jeder Änderung an `face` oder `up` in `js/opponents.js` oder an `cut()` in
  `js/portrait.js` `python tools/profilbilder/profilbilder.py` ausführen**, sonst fehlt das Bild oder es bleibt das alte. Neue Figur: Eintrag dort, dieser Lauf, ihre id in der
  Liste für `backgrounds/gegner/` in `sw.js`, dazu `level.<id>`,
  `level.<id>.note` und `say.<id>` in allen Sprachen; die Erfolge `g-figuren` und `g-alle` nennen ihre Zahl im Text, je Spiel kommt von selbst
  ein Erfolg für den Sieg über sie dazu (`versus()` in `js/achievements.js`). Ihre Art werten `habit()`, `mood()` und `fancy()` in `js/ai.js` aus, in beiden
  Spielen. Vorher viele Partien ohne Anzeige gegen „Mittel“ spielen lassen: Ist die Art zu merken, passen die Münzen zur Stärke?
  Figuren heißen am Tisch bei ihrem Namen, die Stärken „Gegner“ oder „Aki“ und „Haru“. Das Lernspiel läuft immer gegen „Leicht“
- **Wer gibt die erste Runde?** Vor jeder Partie ziehen alle eine verdeckte Karte (`drawLots()` in `js/game-table.js`, für alle Spiele gleich; die Regel
  samt Quellen steht bei `firstDealer()` in `js/capture.js`). Die Partie entsteht erst danach und wird erst dann gespeichert. Das Lernspiel lässt es aus
- **Austeilen:** Auf dem Tisch landen die Karten der Reihe nach, nichts wird sortiert (`spread()` in `js/game-table.js`). Liegen drei eines Monats da, trägt sie
  `gather()` danach auf einen Stapel zusammen; in den Regeln liegen sie einfach im Feld
- **Regelvarianten für Koi-Koi** (`js/koikoi-rules.js`): Was eine Runde wert ist, rechnet nur `worth()` in `js/koikoi-engine.js`. Die KI zählt
  Kombinationen aus Tempogründen selbst (`points()` in `js/koikoi-ai.js`); eine neue Regel dort auch eintragen und beide mit
  zufälligen Karten vergleichen. Neue Schalter sind in den Vorgaben aus; fehlt einer in einer alten Partie, gilt er als aus
- **Frühere Spiele** (Einstellungen, Fortschritt; `js/matches.js`): Jede zu Ende gespielte Partie wird aufgehoben, die letzten 200 und alle mit Stern, in
  einer eigenen Datenbank (IndexedDB, `js/archive.js`), nicht im Spielstand. Aufgezeichnet werden je Runde der Stand nach dem Austeilen und die
  Entscheidungen (`js/record.js`); den Rest rechnen die Regeln wieder aus. Darum gilt: Jede Entscheidung am Tisch meldet sich vorher mit `note()`, auch in einem
  neuen Spiel und in neuen Phasen, und die Regeln dürfen nur beim Austeilen und beim Geber würfeln. Ändert sich an ihnen etwas, das alte Züge anders ausgehen ließe, `V` in
  `js/record.js` hochzählen und beim Nachspielen unterscheiden. `kind` sagt, ob gegen die KI oder einen Menschen gespielt wurde; für einen Mehrspielermodus ist der
  Filter schon da, `recordOf()` schreibt bisher immer `"ai"`
- **Partie ansehen** (`js/replay.js`, Adresse `#partie/<id>`): blättern, vom Lehrmeister auswerten lassen (`assess()` in `js/teacher.js`; er weiß nur, was man selbst
  wusste; in der letzten Runde zählt, ob man die Partie gewinnt, sonst die Punkte der Runde), aus Fehlern lernen (ein guter Zug wird mit `take()` wirklich ausgespielt, ein schlechter kommt auf die Hand zurück) und ab jeder Stellung weiterspielen, ohne dass es zählt. Der Tisch ist derselbe (`scene` in `js/game-table.js`); wer dort etwas
  ändert, prüft auch diese Ansicht. Rechnet `judge()` anders, `EDITION` dort hochzählen, sonst bleiben alte Urteile stehen. Ein neues Spiel braucht dafür `ask()`, `call()`, `rules.decide` und, wenn man vorzeitig aufhören kann, `mayHalf` und `askHalf`
- **Karten bewegen:** `js/table.js` (Greifen, Werfen, Federn, Neigung), gemeinsam für Spieltisch, Startseite (`js/home-hand.js`)
  und Spielwiese. Wer hier etwas ändert, prüft alle drei. Karten fangen den Zeiger auch knapp neben ihrem Rand; ist dort eine
  andere Karte zu sehen, gilt die. Welche gemeint ist, sagt `spriteAt()`, nicht `e.target`
- **Passende Karten hervorheben** (Schalter unter Spiel, `hints` im Spielstand) gilt für alle Spiele. Ausgeschaltet darf auch sonst
  nichts verraten, was zusammenpasst: weder Kopfzeile noch freier Platz noch Tastaturfokus. Das regelt `js/game-table.js`
- **Galerie:** `js/viewer.js` geöffnet auf der Startseite („Kartensammlung“), mit vier Ansichten: Raster, Cover-Flow, Quiz (`js/quiz.js`), Spielwiese (`js/playground.js`;
  Reibung zwischen aufeinanderliegenden Karten in `js/carry.js`, nur dort). Quer am Handy liegt im Cover-Flow links eine Tafel
  mit Beschreibung und Knöpfen über den Karten; ihre Breite (`--plate-end` in `style.css`) hängt an der Kartengröße.
  Hoch am Handy und am Tablet hat das Schild nur drei Zeilen, ab 900 px Breite steht alles nebeneinander; `--label` ist seine Höhe, nach ihr richtet sich die Karte. Neue Texte dort dürfen bei 320 px nicht umbrechen.
  Auf dem Schild unter der Karte öffnet „Geschichte“ den Hintergrund zur Karte; das Schild wächst dafür um `--more`, die Karte wird
  kleiner. Welche Karte welchen Text hat, sagt `storyOf()` in `js/cards.js`, die Texte heißen `story.…`. Sie beschreiben das
  klassische Kartenbild (Hinweis `storyNote`) und stützen sich auf die Quellen unter „Über die App“, „Quellen & Lizenzen“, Abschnitt „Texte“. Über
  Hanafuda ist viel Falsches im Umlauf: Neues erst nachlesen, Strittiges (etwa „akayoroshi“) auch so nennen
  Lädt iOS die installierte App neu, während die Quelle eines Kartenbilds offen ist, stellt `leftViewer()` die Ansicht danach
  wieder her (`hanafuda-ansicht` im localStorage, gilt eine Stunde und nur einmal; ein eigenes Deck beim Zusammenstellen nicht)
  Eine Handkarte (Startseite, Spieltisch) öffnet einen Streifen mit der ganzen Hand; `from` nennt je Karte ihren Platz am Tisch, und die zuletzt gezeigte fliegt
  dorthin zurück. Solange sie fliegt, scrollt der Streifen nicht (`loosen()`), sonst schnitte er sie ab
  Am Desktop füllt das Raster die Höhe: `--card` in `style.css` rechnet die Kartengröße so aus, dass alle zwölf Monate ohne Scrollen zu sehen sind
- **Deck wechseln in der Sammlung** (`js/deck-bar.js`): Leiste unten im Raster mit Pfeilen und einer Auswahl aller Decks, die man hat, nur beim Öffnen von der Startseite
  und nur mit mindestens zwei. Es ist dieselbe Einstellung `design` wie unter Design, gilt also auch am Tisch.
  Gewartet wird nur auf die kleinen Bilder, die großen lädt `loadDesign()` danach im Hintergrund; die beiden Decks daneben holt `prepare()` schon vorher. Die Karten im Raster dreht `redeck()` in `js/viewer.js` als
  Welle um; während der Drehung liegt die alte Vorderseite als `.away` auf der Rückseite, und Wellen dürfen sich überholen. Beim Vergleichen eines Motivs in allen Designs
  steht auf dem Schild statt der Veredelung „Damit spielen“. Dialogblätter mit der Klasse `from-below` fahren von unten herein
- **Neigen mit dem Gerät** (Schalter unter Design, `sway` im Spielstand, anfangs aus): `js/sway.js` liest den Bewegungssensor, nur für die Großansicht in
  `js/viewer.js`; der Spieltisch bleibt davon unberührt. iOS fragt um Erlaubnis und nur nach einem Tipp, und zwar erst eine halbe Sekunde danach, sonst
  zoomt es beim Doppeltippen die Seite. Ist die Großansicht trotzdem gezoomt, setzt `unzoom()` in `js/viewer.js` sie zurück; den Schalter gibt es nur an Geräten mit
  Touchscreen, ohne „Bewegung reduzieren“ und über HTTPS (oder `localhost`), im Heimnetz über `http://` also nicht
- **Aussehen:** `js/designs.js` (Kartendesigns, eigene Decks, Kartenhüllen, Hintergründe, Zubehör, Profilbilder, App-Icons, Münzpreise, Veredelung),
  `js/trays.js` und `js/accessory.js` (Zubehör), `js/motion.js`, `js/lights.js`
- **Eigenes Profilbild** (`AVATARS` in `js/designs.js`, im Spielstand `avatar`): Ausschnitt aus `vendor/cards-mantia/` wie bei den Gegnern, aber nie
  dasselbe Motiv wie bei einem von ihnen. `ownPortrait()` in `js/portrait.js` liefert es oder null; wo ein Gegner am Tisch sein Bild zeigt, steht
  auch das eigene. Neues: Eintrag dort, Name in allen Sprachen
- **Hintergründe** sollen aussehen wie von Hand gemacht: `js/prints.js` druckt sie im Browser mit Holzstock, Schablone, Pinsel,
  Nadel und Blattmetall, als Worker ohne `import`, genau in Bildschirmgröße und in zwei Fassungen, für Tag und Nacht.
  `js/backdrop.js` gibt die Aufträge, zeigt das Bild und speichert die letzten zwölf im Cache `hanafuda-bilder`, den `sw.js` bei
  Updates stehen lässt. Bis das Bild fertig ist, steht dort die Vorschau aus `backgrounds/klein/`; schlägt das Zeichnen fehl,
  bleibt sie. Hintergründe bewegen sich nicht, nur im Steingarten kann man selbst Linien rechen (`js/garden.js`), und bei „Mondnacht“ ziehen am Startbildschirm
  langsam die Wolken (`js/clouds.js`: eine Ebene über dem stehenden Bild, die mit ihm anfangs Punkt für Punkt übereinstimmt; am Spieltisch stehen sie). Ändert sich
  etwas an der Zeichnung: `EDITION` in `js/backdrop.js` erhöhen, sonst sehen alle weiter ihr gespeichertes Bild, und die
  Vorschauen mit `tools/vorschauen/` neu zeichnen. Jedes Bild muss quer wie hoch stimmen; am Handy beginnt es bei `--y` unter der
  roten Leiste, und alle Kartenplätze sollen auf Matte und Tatami liegen
- **Zwölf Monate** (`monate`): Die Motive stehen wie die Zahlen einer Uhr am Rand, jedes mit den Wurzeln nach außen; hochkant liegen 1, 5, 7 und 11 in den Ecken, quer
  2, 4, 8 und 10. Die Umrisse der Figuren stehen in `backgrounds/monate.json`, gemacht von `tools/monate/` aus den klassischen Karten (CC BY-SA 4.0).
  Gedruckt werden sie mit `clean`: Farbe und Linien in einem Druck, ohne raue Kante; getrennt gedruckt verrutschen sie, und am Rand bleiben helle Reste stehen
- **Jahreslauf** (`jahreslauf`; `monthly` in `BACKGROUNDS`): ein Hintergrund aus zwölf Bildern, gezeigt wird das des laufenden Monats. Im Spielstand steht nur `jahreslauf`; welches Bild
  dran ist, sagt `pictureOf()` in `js/designs.js`, vor dem ersten Zeichnen auch das Skript in `index.html`. Gezeichnet wird er in `CALENDAR` in `js/prints.js`, mit den Figuren der „Zwölf Monate“.
  Pflanzen und Tiere sind nur ein kleiner Akzent in den Ecken (`SMALL`), alles andere bleibt ruhige Fläche; größer lenken sie vom Spiel ab
  Zum Ansehen anderer Monate die Uhr des Geräts oder in Playwright `page.clock` verstellen
- **Große Welle** (`hokusai`): Die Druckplatten stehen je Farbe als Pfad in `backgrounds/hokusai.json`, gezogen von `tools/hokusai/` aus einem Scan des Originals (CC0). Himmel und Wolken
  kommen aus `js/prints.js`: Hoch steht die Welle unten und der Himmel wächst nach oben, sehr quer fällt unten etwas weg, nie die Krone der Welle
- **Neonwand** (`neonwand`): Die Röhren sind die Figuren des Kartendesigns „Neon“ (`backgrounds/neonwand.json`, gemacht von `tools/neonwand/`). Licht und Schatten auf den Kacheln
  werden aus ihnen gerechnet, eine neue Figur beleuchtet die Wand also von selbst. Bilder mit eigener Datei stehen in `DRAWN` in `js/prints.js`
- **Eingezeichnete Plätze** (Duellmatte; `zones: true` in `BACKGROUNDS`): Das Bild zeigt nur das Motiv, die Plätze für Feld, Stapel und die vier Stöße
  jedes Spielers legt `js/zones.js` am Tisch darüber, genau dort, wo die Aufteilung des Spiels sie hat. Dann hat auch ein leerer Stoß seinen Platz (`zoned` in
  `pileZones()` in `js/layout.js`). Ein neues Spiel braucht dafür `zones()` in seiner `-layout.js`. Fürs Bild im Shop liegt `backgrounds/plaetze.svg` darüber
- **Veredelte Karten** (Goldrand, Milchstraße, Kintsugi; ab wann, sagt `FINISHES` in `js/designs.js`): `js/foil.js` malt sie mit WebGL auf
  eine Leinwand über dem Kartenbild, `js/foil-glsl.js` ist ihr Aussehen. Was Linie, Farbe und Hintergrund ist, liest `study()` aus den
  Farben des Bildes; ein neues Kartendesign darum in allen drei ansehen. Wer wartet, bis Karten fertig sind, nimmt `painted()`, wer
  sie kopiert, `copyFoils()`. Die Milchstraße heißt im Code und im Spielstand `holo`
- **Animiertes Kartendesign** (`animiert`; `alive: true` in `DESIGNS`): zeigt über `from` die Dateien von `vendor/cards-mantia/`, eigene hat es nicht. Was
  sich auf welcher Karte bewegt, steht in `js/alive.js`; der Shader (`live()` in `js/foil-glsl.js`) verbiegt damit das Bild, auch unter jeder Veredelung. In der
  Großansicht bewegt sich die Karte immer, sonst reihum höchstens drei sichtbare (`choose()` in `js/foil.js`), mit „Bewegung reduzieren“ keine. Nach Änderungen alle
  betroffenen Karten in mehreren Augenblicken ansehen: Ist ein Ausschlag größer als der weiche Rand seiner Ellipse, faltet sich das Bild und Linien verschmieren
- **Abgenutzte Karten** (Schalter unter Design): `fray()` in `js/designs.js` gibt jeder Karte einen Umriss und ein halb durchsichtiges Bild mit
  Abrieb, Schmutz, Kratzern und Knicken aus `backgrounds/abgenutzt/`, gerechnet von `tools/abgenutzt/`; aufgelegt werden sie in `style.css` unter `[data-worn]`. Vorbild sind
  echte Karten: gerade Kanten, weicher, feinkörniger Abrieb, keine Flecken mit scharfem Rand. Zwölf Fassungen, jede vierfach gespiegelt, ergeben 48: für jede Karte eine eigene. Die Maske liegt auf `.face`: Was außerhalb der
  Karte zu sehen sein soll, gehört nicht dort hinein. Am Tisch ist der Rand der Rückseite zufällig und wechselt, solange die Karte offen
  liegt, sonst erkennt man verdeckte Karten daran. Nur in der Sammlung hat sie immer dieselben Spuren wie ihre Vorderseite (`frayLike()`)
- **Kartenhüllen** (`SLEEVES` in `js/designs.js`): hinten ein Bild aus `backgrounds/huellen/`, gezeichnet von `tools/huellen/`, vorn nur
  ein feiner Rand. Wer `renderFace(card)` und `renderBack()` ohne Design aufruft, bekommt die Karte in der gewählten Hülle, mit
  Design ohne (Vergleich, eigenes Deck zusammenstellen). Die Hülle liegt als `.sleeve` um die Karte und steht um `--over` über sie
  hinaus. Zu jedem App-Icon gibt es eine. Neue: `SLEEVES`, `huellen.py`, Liste in `sw.js`, Name in allen Sprachen
- **Ton:** `js/sound.js`, `js/music.js` (Musik wird im Browser erzeugt; die Töne dafür rechnet `js/koto.js` als Worker, ohne `import`).
  Ein Stück fürs Menü, eins für die Gegnerwahl, drei fürs Spiel, von denen jede Partie eins bekommt (`PIECES` in `js/music.js`); wo man ist, sagt `musicFor()`.
  Fährt die Maus auf der Startseite über einen Knopf, klingt `ueber.wav`; `tools/klaenge/ueberfahren.py` macht ihn und kennt noch fünf andere Fassungen
- **Spielstand:** `js/store.js`, ein JSON-Objekt `hanafuda` im localStorage; dazu `js/stats.js`, `js/achievements.js`,
  `js/notice.js` (Einblendung, sobald ein Erfolg geschafft ist). `js/backup.js` exportiert und importiert ihn samt den früheren Spielen als verschlüsselte
  Datei; der Import geht durch dieselbe Prüfung wie das Laden (`read()`), alte Sicherungen bleiben so lesbar. `SECRET` und `HEAD`
  dort nie ändern. Ändert sich das Format so, dass eine ältere App damit nicht zurechtkäme, `REV` in `js/store.js` erhöhen
- **Shop:** `js/shop.js`, Dialog `shopDialog`: alles, was man noch kaufen kann; was man hat, verschwindet dort. Geöffnet auf der Startseite oder unter Einstellungen,
  Design, damit er auch mitten im Spiel erreichbar ist. Unter Design selbst stehen die
  echten Einstellungen (Erscheinungsbild, abgenutzte Karten) und je Abschnitt eine Reihe mit allem, was man schon hat, dazu die eigenen Decks (`renderOwned()`). Ein neuer
  Abschnitt im Shop braucht darum auch dort ein `data-owned` in `index.html`
- **Einstellungen und Regeln zum Lesen:** `js/settings.js`, `js/sheet.js` (Dialogblätter), `js/rules.js`
- **Regeln zum Ausdrucken:** `regeln/<spiel>-<sprache>.pdf`, je eine Seite A4, macht `tools/regelblatt/` aus den Regeltexten der App. Ändern sich Regeltexte, Punktwerte oder
  Voreinstellungen, das Skript neu ausführen und die Blätter ansehen. Ein neues Spiel braucht auch eines
- **Tastenkürzel** (`js/keys.js`, am Spieltisch `key()` in `js/game-table.js`): Ein neues kommt auch in die Übersicht, Seite `tasten` in `index.html`, in allen Sprachen.
  Eine Ziffer darf nie eine Frage am Tisch beantworten: Wer schon die nächste Karte wählen will, hätte sonst aufgehört
- **Glossar** (Über die App, Seite `glossar` in `index.html`): deutsch dort, übersetzt in `en.js` und `ja.js` (`g…`, `g…Text`). Auch hier gilt: erst nachlesen, dann schreiben
- **Zurück und Vorwärts** im Browser (`js/back.js`): Jedes modale Fenster und jede Ebene darin hat einen Eintrag im Verlauf. Fenster aus `openSheet()` und Seiten aus `setupPages()`
  melden sich von selbst; wer wie die Kartensammlung eigene Ebenen hat, ruft bei jedem Wechsel `opened(name, ebenen)` und beim Schließen `left(name)` auf. Zurück tut dasselbe wie
  Escape. Gehört ein Fenster zur Ansicht selbst (Ergebnis einer Partie), bekommt es `data-no-back`. Vor eigenem `history.pushState()` oder `replaceState()` auf `settled()` warten
- **Protokoll für die Fehlersuche** (`js/log.js`): die letzten Schritte der App, laufend im localStorage. Stürzt sie ab (iOS lädt sie dann ohne Fehlermeldung neu, man steht auf
  der Startseite), bietet sie beim nächsten Start an, es zu kopieren (`crashDialog`); jederzeit geht das unter Einstellungen, Über die App. Wo etwas Neues viel Speicher oder Zeit
  braucht, mit `note()` vermerken, nie etwas Persönliches. Schickt jemand ein Protokoll: Die Zeiten sind Sekunden seit dem Start, `hing` heißt, dass die Seite so lange stand
- **`tools/`:** Skripte, die Kartendesigns, Kartenhüllen, die Shoji-Türen, die Profilbilder der Gegner, die Vorlagen für „Zwölf Monate“, „Große Welle“ und „Neonwand“ und die Vorschauen der Hintergründe erzeugen; der Aufruf steht jeweils oben in der Datei
  Klar, Scherenschnitt, Origami, Mon, Bauhaus, Neon und Manga zeichnet je ein Skript in `tools/kartendesigns/`. Jedes hat bewusst seine eigene Formensprache und eine echte Technik
  als Vorbild (Faltschnitt, Schablonenfärberei, Leuchtröhren …); eine gemeinsame Bibliothek von Formen gab es früher, damit sahen alle gleich aus.
  Origami besteht aus Papierlagen mit Knicken (`papier.py`): Licht, Schatten und die helle Rückseite an umgeschlagenen Ecken ergeben sich daraus von selbst
  Manga (`manga.py`) kennt nur Tusche und Papier: Grau ist immer Raster. Die Schleifen unterscheiden sich darum durch Muster (rot gerastert, blau schwarz mit Glanz,
  mit Gedicht beschriftet). Lautmalerei steht nur auf wenigen Karten und nur, wo sie nichts vom Motiv verdeckt
  `figuren.py` schneidet die Figuren aus den klassischen Karten aus, `ausgabe.py` schreibt die Dateien. Eine Figur braucht all ihre Linien, auch Umriss, Haare und Fühler:
  nach jeder Änderung neben das Original halten. Aus ihr entstehen Klar, Mon, Neon, Scherenschnitt und die Hintergründe „Zwölf Monate“, „Jahreslauf“ und „Neonwand“, alle dann neu erzeugen
  Ukiyo-e (`ukiyoe.py`, Werkzeug `drucke.py`) zeichnet nichts: Jede Karte ist ein Ausschnitt aus dem Scan eines gemeinfreien Farbholzschnitts, manche mit einer Figur aus einem
  zweiten. So bleibt es auch bei Änderungen: lieber ein anderes Blatt suchen als etwas dazumalen. Die Scans liegen nicht im Repo; welche es sind und wie man sie lädt, steht oben in der Datei.
  Die Museen sperren, wer viele Anfragen zugleich schickt: eins nach dem anderen laden

## Bei jeder Änderung

- **Version:** `VERSION` in `sw.js` und alle `?v=` in `index.html` auf dieselbe neue Zahl setzen, sonst kommt nichts bei den
  Nutzern an. Die Zahl steht auch am Ende der Commit-Nachricht („; version 121“).
  Wird schon vor dem Push am Handy getestet (Server im Heimnetz), nach jeder Runde von Änderungen erhöhen: Safari mischt sonst alte und
  neue Module, und fehlt einem davon ein Export, startet `js/app.js` gar nicht; die Startseite steht da, aber kein Knopf tut etwas
- **Neue Datei in `js/`:** in die Import Map in `index.html` und in `APP_FILES` in `sw.js` eintragen. Neue Klänge und
  Symbole kommen in die Listen in `sw.js`, sonst fehlen sie offline.
- **`vendor/`:** Dateien dort ändern sich nie. Wird doch eine ausgetauscht: neuer Dateiname, oder `VENDOR` in `sw.js` hochzählen.
- **Texte:** Skripte holen sie mit `t("schlüssel")`. Neue Texte immer in allen drei Sprachen: `js/lang/de.js`, `en.js`, `ja.js`.
  Text, der fest auf der Seite steht, steht deutsch in `index.html` (mit `data-t`) und nur übersetzt in `en.js` und `ja.js`.
- **Neues Kartendesign:** `DESIGNS` in `js/designs.js` (`group` ist der Abschnitt im Shop: klassisch, modern oder
  besonders), `DECKS` in `sw.js`, Name in allen Sprachen, Ordner `vendor/cards-<id>/` mit den 48 Karten, `lichter.webp`,
  `tane.webp` und `SOURCES.txt` (Bild-Decks zusätzlich `klein/`), dazu Quelle und Lizenz auf der Seite `quellen` in `index.html`.
  Reine Schriftdecks (`schrift`, `schrift-schwarz`) haben kein `type`, keinen Ordner und keinen Eintrag in `DECKS`; ihr Aussehen
  steht in `style.css` unter `.design-schrift`.
- **Neuer Hintergrund:** eine Funktion in `SCENES` in `js/prints.js`, dazu `BACKGROUNDS` in `js/designs.js` (`color` ist die Farbe am
  oberen Rand, `tools/vorschauen/` nennt sie), Vorschauen, die Liste der `klein`-Bilder in `sw.js` und der Name in allen Sprachen.
- **Dunkle Kartendesigns** bekommen `dark: true` und müssen auch bei „Reines Schwarz“ spielbar sein: Jede Karte braucht vorn und
  hinten einen Rand oder eine Linie, an der man sie auf schwarzem Tisch, im Fächer und im Stapel erkennt.
- **Spielstand:** Er muss Updates überstehen. Neue Felder in `DEFAULTS` und wenn nötig in `CHECKS` in `js/store.js` eintragen.
  Fällt ein Kartendesign weg, stellt `load()` dort Auswahl, Gekauftes und eigene Decks auf ein anderes um.
- **Neuer Erfolg:** Eintrag in `SECTIONS` in `js/achievements.js`, Name und Text in allen Sprachen. Ist er mit einem Mal geschafft,
  reicht dort `once(id, symbol)` und an der richtigen Stelle im Spiel `store.reach(id)`; die Einblendung kommt von selbst.
- **Bewegung:** `prefers-reduced-motion` beachten, wie es `js/table.js` und `js/accessory.js` tun.
- **`TESTING`** in `js/designs.js` ist an, solange die App getestet wird: Dann lässt sich am Ende des Shops alles freischalten.

## Testen

- Server aus dem Hauptordner starten (`.claude/launch.json`, Name `site`) und `/hanafuda/` öffnen. Über `file://` läuft die App nicht.
- Der Service Worker liefert Dateien aus dem Speicher. Ändert sich eine Datei, ohne dass die Version steigt, sieht man weiter die
  alte: vor jedem Test Service Worker abmelden, Caches löschen und die Seite neu laden.
  Strg+Shift+R lädt nur die Seite selbst an ihm vorbei; gleich danach übernimmt er sie wieder (`clients.claim()` in `sw.js`).
- Liefert ein laufender Server den Arbeitsordner aus, während jemand testet: in einer Kopie arbeiten und nur Fertiges übertragen. Sonst lädt
  der Browser halbe Zwischenstände, und etwa der Spieltisch startet nicht mehr.
- Hoch und quer am Handy und am Desktop ansehen, hell und dunkel, bei Texten auch Englisch und Japanisch.

## Tabletts und Karten: bei jedem Spiel prüfen

Wer im Shop ein Zubehör wählt, sieht auf jedem Hintergrund links und rechts am Bildschirmrand oder
in den Ecken zwei Tabletts mit Matcha (`js/trays.js`). Für **jedes Spiel**, also Koi-Koi, Hachi-Hachi und alle, die noch kommen, gilt:

- Keine Karte darf „auf“ einem Tablett abgelegt werden. Die Tabletts stehen immer so weit am Rand, dass sich alle Karten
  und das Deck ausgehen. Im Zweifel weicht das Tablett, nie die Karte.
- Im Steingarten dürfen die Tabletts auch die Steine nicht überlappen.
- Die beiden Tabletts stehen nie auf gleicher Höhe, das sieht nicht gut aus. Ecken und asymmetrische Anordnungen sind erwünscht.
- Nur wenn links und rechts nicht beide Platz haben, stehen beide auf derselben Seite, dann leicht horizontal versetzt.

So wird es umgesetzt:

- Jedes Spiel liefert `boxes()`: die Kästen (`cardBox()` in `js/layout.js`) von **allem**, wo im Lauf des Spiels Karten
  liegen können, auch wenn dort gerade keine liegt. Das sind Feld mit allen möglichen Plätzen, eigene Hand samt Anheben,
  Hände der Gegner, Deck und die gewonnenen Karten aller Seiten.
  Vorbild ist `boxes()` in `js/koikoi-layout.js`.
- Am Handy im Hochformat bleibt die letzte Spalte des Felds frei (`edge` aus `fieldGrid()` in `js/layout.js`), solange Zubehör
  gewählt ist. Braucht das Feld sie doch (sehr selten), meldet der Spieltisch das über `onRoom`, und die Tabletts weichen.
- Beim Start ruft das Spiel `showTrays(game.boxes)` auf (s. `startGame()` in `js/app.js`). Den Platz sucht `js/trays.js`;
  reicht er nicht, wird das Tablett kleiner, rückt weiter hinaus oder bleibt ganz weg.

Vor dem Commit eines neuen Spiels oder einer geänderten Tischaufteilung im Browser nachmessen, dass keine Karte, kein Platz
und kein Deck ein Tablett berührt:

- hoch und quer am Handy (z. B. 320 × 568, 375 × 812, 740 × 360), am Tablet (820 × 1180) und am Desktop (1280 × 800, 1920 × 1080)
- auf Spielmatte und Steingarten, mit eckigem (`hell`, `sushi`, `sake`: `square` in `js/designs.js`) und rundem Tablett (`schwarz`) und einer Figur (`maneki`: `whole`)
- mit der größten Zahl an Karten, die auf dem Tisch liegen kann

## Mögliche Erweiterungen

Ideen, noch nicht beschlossen und nicht umgesetzt. Was fertig ist, hier streichen.

- **Mehr Erfolge:** Hier sind es 138 (Dezember 2026), Hanafuda Legends wirbt mit über 130
