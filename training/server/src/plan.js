// Startplan. Er gilt nur beim allerersten Start, danach liegt der Plan auf dem Server
// und wird von Claude über den Connector angepasst.
// art: wdh = Wiederholungen, sek = Sekunden halten, min = Minuten
const U = (id, name, gruppe, geraet, art, tipp, mehr = {}) => ({ id, name, gruppe, geraet, art, tipp, ...mehr });

export const STARTPLAN = {
  version: 1,
  stand: "2026-12-22",
  planStart: "2026-12-28",
  blockWochen: 4,
  ziele: ["Dips deutlich nach vorn bringen", "Klimmzüge halten und steigern", "Besser bouldern"],
  startwerte: { klimmzug: "11–12 saubere", dips: "3–4 saubere", bouldern: "etwa Stufe 7 (Skala der Halle)" },
  geraete: ["Dipbarren", "Stange draußen", "Kabelzugturm mit zwei Griffen und langer Stange"],
  // In diesen Zeiten kommt nie eine Erinnerung (0 = Sonntag … 6 = Samstag)
  ruhe: [
    { tag: 3, von: "17:00", bis: "23:59" },
    { tag: 0, von: "00:00", bis: "12:00" },
  ],
  einheiten: [
    {
      id: "zug", titel: "Zug und Dips", optional: true, tag: 4, zeit: "16:45", dauer: 55, typ: "kraft",
      aufwaermen: "5 Minuten: Schultern kreisen, 10 Schulterblatt-Klimmzüge, 10 lockere Liegestütze, ein leichter Satz Latzug.",
      slots: [
        { id: "z1", muskel: "Rücken, Bizeps", haupt: true, saetze: 4, pause: 150, varianten: [{ u: "klimmzug", ziel: [6, 8] }] },
        { id: "z2", muskel: "Brust, Trizeps", haupt: true, saetze: 4, pause: 150, varianten: [{ u: "dips", ziel: [2, 3] }] },
        { id: "z3", muskel: "Oberer Rücken", saetze: 3, pause: 90, varianten: [{ u: "rudern-kabel", ziel: [8, 12] }, { u: "rudern-einarmig", ziel: [8, 12] }, { u: "rudern-barren", ziel: [6, 10] }] },
        { id: "z4", muskel: "Hintere Schulter", saetze: 2, pause: 60, varianten: [{ u: "facepull", ziel: [12, 15] }, { u: "aussenrotation", ziel: [12, 15] }] },
        { id: "z5", muskel: "Bauch", saetze: 3, pause: 60, varianten: [{ u: "knieheben", ziel: [8, 12] }, { u: "hollow", ziel: [20, 40] }, { u: "l-sit", ziel: [8, 15] }] },
      ],
    },
    {
      id: "druck", titel: "Druck und Beine", tag: 1, zeit: "16:45", dauer: 60, typ: "kraft",
      aufwaermen: "5 Minuten: Schultern und Handgelenke kreisen, 10 Kniebeugen, 10 lockere Liegestütze, 15 Sekunden Stütz am Barren.",
      slots: [
        { id: "d1", muskel: "Brust, Trizeps", haupt: true, saetze: 3, pause: 150, varianten: [{ u: "dips-negativ", ziel: [3, 5] }] },
        { id: "d2", muskel: "Brust, Schulter", saetze: 3, pause: 90, varianten: [{ u: "liegestuetz", ziel: [8, 15] }, { u: "pike", ziel: [5, 10] }, { u: "diamant", ziel: [6, 12] }] },
        { id: "d3", muskel: "Rücken, Bizeps", saetze: 3, pause: 90, varianten: [{ u: "latzug", ziel: [8, 12] }, { u: "chinup", ziel: [4, 6] }, { u: "latzug-griffe", ziel: [8, 12] }] },
        { id: "d4", muskel: "Beine vorn", saetze: 3, pause: 90, varianten: [{ u: "split-squat", ziel: [8, 12] }, { u: "stuhl-pistol", ziel: [5, 8] }, { u: "tempo-kniebeuge", ziel: [10, 15] }] },
        { id: "d5", muskel: "Beine hinten, Po", saetze: 2, pause: 60, varianten: [{ u: "bruecke", ziel: [8, 12] }, { u: "hueftbeuge", ziel: [8, 12] }] },
        { id: "d6", muskel: "Seitlicher Bauch", saetze: 2, pause: 45, varianten: [{ u: "seitstuetz", ziel: [20, 40] }, { u: "pallof", ziel: [10, 12] }] },
      ],
    },
    {
      id: "boulder-projekt", titel: "Bouldern: Projekte", tag: 2, zeit: "16:45", dauer: 90, typ: "bouldern",
      aufwaermen: "Handgelenke, Schultern und Finger locker machen. An der Wand ganz leicht anfangen.",
      slots: [
        { id: "p1", muskel: "Einklettern", saetze: 1, pause: 60, varianten: [{ u: "einklettern", ziel: [15, 15] }] },
        { id: "p2", muskel: "Maximalkraft", haupt: true, saetze: 1, pause: 180, varianten: [{ u: "projekt", ziel: [40, 40] }] },
        { id: "p3", muskel: "Technik zum Ausklang", saetze: 1, pause: 60, varianten: [{ u: "leise-fuesse", ziel: [15, 15] }, { u: "huefte-wand", ziel: [15, 15] }, { u: "langsam-greifen", ziel: [15, 15] }] },
      ],
    },
    {
      id: "boulder-technik", titel: "Bouldern: Technik und Ausdauer", tag: 6, zeit: "10:00", dauer: 90, typ: "bouldern",
      aufwaermen: "Handgelenke, Schultern und Finger locker machen. An der Wand ganz leicht anfangen.",
      slots: [
        { id: "t1", muskel: "Einklettern", saetze: 1, pause: 60, varianten: [{ u: "einklettern", ziel: [15, 15] }] },
        { id: "t2", muskel: "Technik", saetze: 1, pause: 120, varianten: [{ u: "huefte-wand", ziel: [20, 20] }, { u: "langsam-greifen", ziel: [20, 20] }, { u: "leise-fuesse", ziel: [20, 20] }] },
        { id: "t3", muskel: "Ausdauer", saetze: 1, pause: 180, varianten: [{ u: "pyramide", ziel: [30, 30] }, { u: "viermal-vier", ziel: [30, 30] }] },
        { id: "t4", muskel: "Ausgleich Druck", saetze: 2, pause: 75, varianten: [{ u: "liegestuetz", ziel: [8, 12] }, { u: "pike", ziel: [5, 8] }] },
      ],
    },
  ],
  uebungen: [
    U("klimmzug", "Klimmzüge", "zug", "Stange draußen", "wdh", "Aus dem gestreckten Hang starten, Schultern zuerst runterziehen, Kinn über die Stange. Zwei bis drei Wiederholungen im Tank lassen.", { ersatz: ["latzug", "chinup"], steigern: "Rucksack mit 2,5 kg dazu" }),
    U("chinup", "Klimmzüge im Untergriff", "zug", "Stange draußen", "wdh", "Handflächen zeigen zu dir. Langsam ablassen, unten ganz strecken.", { ersatz: ["latzug", "klimmzug"], steigern: "oben 2 Sekunden halten" }),
    U("latzug", "Latzug mit langer Stange", "zug", "Kabelzugturm", "wdh", "Brust raus, Stange zum Schlüsselbein ziehen, nicht nach hinten schaukeln.", { kg: true, ersatz: ["klimmzug", "latzug-griffe"] }),
    U("latzug-griffe", "Latzug mit zwei Griffen", "zug", "Kabelzugturm", "wdh", "Ellbogen nah am Körper nach unten ziehen, oben ganz strecken.", { kg: true, ersatz: ["latzug", "chinup"] }),
    U("rudern-kabel", "Rudern am Kabel", "zug", "Kabelzugturm", "wdh", "Aufrecht bleiben, Griffe zum Bauch ziehen, Schulterblätter kurz zusammen.", { kg: true, ersatz: ["rudern-einarmig", "rudern-barren"] }),
    U("rudern-einarmig", "Rudern einarmig", "zug", "Kabelzugturm", "wdh", "Rumpf gerade halten, nicht mitdrehen. Zahl gilt pro Seite.", { kg: true, seite: true, ersatz: ["rudern-kabel", "rudern-barren"] }),
    U("rudern-barren", "Rudern unter dem Dipbarren", "zug", "Dipbarren", "wdh", "Unter den Barren legen, Körper steif wie ein Brett, Brust zu den Griffen. Nur wenn der Barren fest steht.", { ersatz: ["rudern-kabel"], steigern: "Füße höher stellen" }),
    U("dips", "Dips", "druck", "Dipbarren", "wdh", "Schultern tief halten, runter bis der Oberarm etwa waagerecht ist. Lieber zwei saubere als vier krumme.", { ersatz: ["dips-negativ", "diamant"], steigern: "einen Satz mehr" }),
    U("dips-negativ", "Langsame Dips (nur ablassen)", "druck", "Dipbarren", "wdh", "Hochspringen, dann 5 Sekunden langsam runter. Das bringt dich am schnellsten zu mehr Dips.", { ersatz: ["dips", "diamant"], steigern: "8 Sekunden ablassen" }),
    U("liegestuetz", "Liegestütze", "druck", "ohne Gerät", "wdh", "Körper gerade, Ellbogen schräg nach hinten, Brust fast bis zum Boden.", { ersatz: ["diamant", "pike"], steigern: "Füße hochstellen" }),
    U("diamant", "Enge Liegestütze", "druck", "ohne Gerät", "wdh", "Hände eng unter der Brust, Ellbogen am Körper. Trifft den Trizeps, hilft also den Dips.", { ersatz: ["liegestuetz"], steigern: "Füße hochstellen" }),
    U("pike", "Pike-Liegestütze", "druck", "ohne Gerät", "wdh", "Po hoch wie ein umgedrehtes V, Kopf vor die Hände senken. Trifft die Schultern.", { ersatz: ["liegestuetz"], steigern: "Füße hochstellen" }),
    U("facepull", "Face Pulls", "schulter", "Kabelzugturm", "wdh", "Kabel auf Gesichtshöhe, Griffe neben die Ohren ziehen, Ellbogen hoch. Leicht und sauber.", { kg: true, ersatz: ["aussenrotation"] }),
    U("aussenrotation", "Außenrotation am Kabel", "schulter", "Kabelzugturm", "wdh", "Ellbogen an die Seite klemmen, Unterarm nach außen drehen. Wenig Gewicht. Pro Seite.", { kg: true, seite: true, ersatz: ["facepull"] }),
    U("knieheben", "Knieheben am Dipbarren", "bauch", "Dipbarren", "wdh", "Im Stütz die Knie zur Brust ziehen, langsam ablassen, nicht schwingen.", { ersatz: ["hollow", "l-sit"], steigern: "Beine strecken" }),
    U("hollow", "Hollow Hold", "bauch", "ohne Gerät", "sek", "Rücken fest in den Boden drücken, Arme und Beine knapp über dem Boden halten.", { ersatz: ["knieheben"], steigern: "Arme und Beine tiefer" }),
    U("l-sit", "L-Sit am Dipbarren", "bauch", "Dipbarren", "sek", "Im Stütz die Beine nach vorn heben. Wenn es zu schwer ist, Knie anwinkeln.", { ersatz: ["hollow", "knieheben"], steigern: "Beine ganz strecken" }),
    U("seitstuetz", "Seitstütz", "bauch", "ohne Gerät", "sek", "Gerade Linie von Kopf bis Fuß, Hüfte hoch. Pro Seite.", { seite: true, ersatz: ["pallof"], steigern: "oberes Bein anheben" }),
    U("pallof", "Pallof Press", "bauch", "Kabelzugturm", "wdh", "Seitlich zum Turm stehen, Griff von der Brust nach vorn drücken, nicht mitdrehen. Pro Seite.", { kg: true, seite: true, ersatz: ["seitstuetz"] }),
    U("split-squat", "Bulgarische Kniebeuge", "beine", "Stuhl", "wdh", "Hinterer Fuß auf dem Stuhl, gerade nach unten. Pro Seite.", { seite: true, ersatz: ["stuhl-pistol", "tempo-kniebeuge"], steigern: "Rucksack aufsetzen" }),
    U("stuhl-pistol", "Einbeinig vom Stuhl aufstehen", "beine", "Stuhl", "wdh", "Langsam hinsetzen, mit einem Bein wieder hoch. Pro Seite.", { seite: true, ersatz: ["split-squat"], steigern: "niedrigerer Sitz" }),
    U("tempo-kniebeuge", "Langsame Kniebeuge", "beine", "ohne Gerät", "wdh", "3 Sekunden runter, 1 Sekunde halten, zügig hoch.", { ersatz: ["split-squat"], steigern: "Rucksack aufsetzen" }),
    U("bruecke", "Einbeinige Brücke", "beine", "ohne Gerät", "wdh", "Auf dem Rücken, ein Fuß am Boden, Hüfte hochdrücken. Pro Seite.", { seite: true, ersatz: ["hueftbeuge"], steigern: "Fuß auf den Stuhl" }),
    U("hueftbeuge", "Hüftbeuge am Kabel", "beine", "Kabelzugturm", "wdh", "Rücken gerade, Hüfte weit nach hinten, Spannung in der Beinrückseite.", { kg: true, ersatz: ["bruecke"] }),
    U("einklettern", "Leicht einklettern", "bouldern", "Halle", "min", "Viele leichte Boulder, sauber treten, langsam steigern. Noch nichts Schweres."),
    U("leise-fuesse", "Leise Füße", "bouldern", "Halle", "min", "Leichte Boulder, bei denen kein Tritt zu hören ist und du nicht nachtrittst.", { ersatz: ["huefte-wand", "langsam-greifen"] }),
    U("huefte-wand", "Hüfte an die Wand", "bouldern", "Halle", "min", "Vor jedem Zug die Hüfte eindrehen. Probier jeden Boulder einmal frontal und einmal eingedreht.", { ersatz: ["leise-fuesse", "langsam-greifen"] }),
    U("langsam-greifen", "Langsam greifen", "bouldern", "Halle", "min", "Vor jedem Griff die Hand 2 Sekunden darüber halten. Zeigt dir, wo dein Schwerpunkt fehlt.", { ersatz: ["leise-fuesse", "huefte-wand"] }),
    U("projekt", "Projekt-Boulder", "bouldern", "Halle", "min", "Zwei bis drei Boulder an deiner Grenze. Zwischen den Versuchen mindestens 3 Minuten Pause.", { ersatz: ["pyramide", "viermal-vier"] }),
    U("pyramide", "Pyramide", "bouldern", "Halle", "min", "4 leichte, 3 mittlere, 2 schwere, 1 ganz schwerer Boulder.", { ersatz: ["projekt", "viermal-vier"] }),
    U("viermal-vier", "4 × 4", "bouldern", "Halle", "min", "4 Boulder direkt hintereinander, dann 4 Minuten Pause. Das Ganze viermal, Boulder zwei Grade unter deinem Limit.", { ersatz: ["pyramide", "projekt"] }),
  ],
  nachricht: { text: "Willkommen! Bei den Dips starten wir bewusst mit wenigen, dafür sauberen Wiederholungen, zweimal pro Woche. Trag nach jedem Satz ein, wie er war, dann kann ich den Plan genau anpassen.", datum: "2026-12-22" },
};
