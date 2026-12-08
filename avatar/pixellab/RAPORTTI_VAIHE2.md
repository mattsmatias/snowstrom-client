```
SNOWSTORM – PIXELLAB-AVATARIJÄRJESTELMÄ, VAIHE 2 – RAPORTTI (8.12.2026)

TILA: Korjaustyökalut, esinejärjestelmä, pukukaappi, import ja lobby-testi on tehty ja testattu.
EI VIELÄ PELIIN: alla olevat 19 ryhmää (86 + 14 valinnaista framea) pitää generoida uudelleen,
ja 21 framen käsiankkuri pitää asettaa käsin. Tuotantopelin hahmot, aula, areenat,
käyttöliittymä ja mekaniikat ovat koskemattomia.

1. KORJATUT ONGELMAT
- Alkuperäiset PixelLab-tiedostot ovat muuttamattomina (source/*.zip). Korjaukset ovat
  johdettuja: framekohtaiset X/Y-offsetit (564/984 framea) ja 142 johdettua pohjaframea,
  joista on poistettu ylimääräinen lumi tai lumipallo (10 486 px, ei yhtään ihopikseliä).
- Maa-ankkuri: alin vartalorivi (esineet pois laskusta) asetetaan jokaisessa framessa
  lepoasennon maaviivalle. Leijuminen ja uppoaminen on poistettu.
- Liukumat animaatioiden sisällä: 37 → 0. Jalkapohjat rekisteröidään edelliseen frameen,
  joten maassa oleva jalka ei liiku.
- Siirtymät: 28/29 kunnossa (ennen 12/29). Animaatiot, jotka palaavat idleen tai jatkuvat
  toiseen animaatioon, suljetaan enintään 1 px/frame. Kävely kohdistetaan ylävartaloon.
- Kaatuminen → ylösnousu: ylösnousu jatkuu siitä, mihin hahmo kaatui (root motion), ja
  avatarin paikka siirtyy lopussa samalla määrällä (s 0,-11 · se -15,0 · e 11,1 · ne -6,-1 ·
  n -1,9 · nw -5,1 · w 5,1 · sw 16,-1). Jäljelle jää SW 2 px.
- Lumipallot yhtenäistetty: yksi hyväksytty malli (11×11, leikattu framesta
  snow_throw/S/4 sellaisenaan), sama koko ja väri kaikkialla. Kädessä ennestään olleet
  pallot poistetaan vain, kun ne erottuvat vartalosta.
- Ylimääräiset pallot poistettu: lumi maassa poiminnassa (17 framea) ja ilmassa olevat
  lentävät pallot heitossa. Lentävä pallo on erillinen peliobjekti: release() antaa framen
  ja käden paikan.
- Heittohetket vahvistettu silmämääräisesti kaikkiin 8 suuntaan:
  Lumipallo (frame, 1 = ensimmäinen): S 4, SE 4, E 5, NE 4, N 5, NW 5, W 6, SW 5
  Koripallo:                          S 4, SE 5, E 5, NE 7, N 5, NW 6, W 7, SW 7
- Käsiankkurit: 238 tunnistettu esineestä, 158 kädestä, 35 käsin (tähtäys: nostettu käsi
  koskee kasvoja, joten sitä ei voi tunnistaa automaattisesti), 3 interpoloitu.
- Syvyysjärjestys: pohja → esine (mid) → housut → kengät → takki → hanskat → hiukset →
  päähine → esine (front). Ratkaistaan framekohtaisesti ja voi muuttaa Studiossa.
- Värivariaatiot: hallittu palettivaihto vaatteen päämateriaaliin. Itsetesti vahvistaa,
  ettei mikään muu pikseli muutu. Iho, ääriviivat ja valkoiset yksityiskohdat pysyvät.
- Tekstuurimuisti 274 Mt → noin 50 Mt: värinvaihto tehdään vain piirrettäviin
  framekuviin (LRU), ei kokonaisiin atlaksiin.

2. ESINEJÄRJESTELMÄ – MITÄ EI VOITU YHTENÄISTÄÄ
Muki ja koripallo on piirretty osittain vartalon väreillä. Niiden poisto jättäisi
jäänteitä (tarkistettu kuvista), joten ne jäävät alkuperäisiksi. Niillä on silti
ankkurit pelilogiikkaa varten. Väärän väriset tai tuplana olevat framet ovat alla
uudelleengenerointilistalla. Mukin ja koripallon mallit on leikattu valmiiksi
(items/mug.png, items/basketball.png) myöhempää käyttöä varten.

3. PIXELLABISSA UUDELLEEN GENEROITAVAT SPRITET (vain nämä framet)
Pakolliset:
  snow_hold NW       framet 1–8  oikea käsi (nyt NE:n peilikuva, pallo vasemmassa)
  snow_hold W        framet 1–8  oikea käsi (nyt E:n peilikuva)
  snow_hold SW       framet 1–8  oikea käsi (nyt SE:n peilikuva)
  snow_aim SW        framet 1–8  oikea käsi (nyt SE:n peilikuva)
  snow_throw NW      frame 5     lumipallo vartalon väreillä
  cocoa_drink E      framet 1–8  muki vartalon harmaalla, ei tummansininen
  cocoa_drink NW     framet 3, 6 muki vartalon väreillä
  cocoa_drink SW     framet 1–8  muki vartalon väreillä
  sit W              framet 5–8  tuoli piirretty hahmoon
  sit SW             framet 6–8  tumma penkki piirretty hahmoon
  basketball_pickup NE framet 7–8 harmaa pallo
  basketball_pickup W  framet 1–8 harmaa pallo
  basketball_dribble E frame 5   kaksi koripalloa samassa framessa
  basketball_shoot SE  framet 5–6 pallo yhä käsissä heittohetken jälkeen
  basketball_shoot NW  frame 6   pallo yhä käsissä heittohetken jälkeen
Valinnaiset:
  sit S              framet 5–8  edestä näyttää kyykyltä, lantio ei laskeudu
  wave NW, W, SW     framet 1–8  vilkuttaa vasemmalla kädellä (peilikuva)
Täysi lista on Studiossa: paneeli "Uudelleengenerointi" (linkit suoraan frameihin).

4. JÄLJELLÄ OLEVAT VIRHEET
- 21 framea tarvitsee käsiankkurin käsin (käsi piilossa N-, NE- ja NW-suunnissa, mm.
  heitto N f1–3 ja koripalloheitto E/W f3–4). Paneeli "Virheelliset framet",
  suodatin anchor_needed.
- Hanskakerros puuttuu edelleen. Accessories-kategoriassa ei ole vielä sisältöä.
- Kaatuminen → ylösnousu SW: 2 px ero.
- Vaatteiden kaupasta ostaminen puuttuu: palvelimella ei ole vaatteiden ostoviestiä.
  Pukukaappi näyttää lukitut vaatteet hintoineen eikä esitä niitä ostettavina.
  Efektit ostetaan pelin omalla oikealla Crowns-ostolla.
- Tallennetut asut ovat tässä vaiheessa selaimessa (kosmeettinen asetus, ei omaisuutta).
  Palvelin-API on valmisteltu store-parametrina.
- Pelin oma löydös: objektikirjaston (OBJLIB) koordinaatit eivät vastaa nykyistä
  ui/room_objects.webp?v=2 -kuvaa. Esim. "Wooden Bench" piirtyy kivinä. Pelikoodia ei
  muutettu; lobby-testi käyttää penkin oikeaa kohtaa kuvassa.

5. AVATAR STUDIO 2.0 (Studio → PixelLab)
Framekohtainen X/Y-offset (nuolet, "kaikki framet"), maa-ankkuri ja käsiankkuri
klikkaamalla, heittohetken valinta, alkuperäinen | korjattu rinnakkain, esinekerroksen
näyttö ja piilotus, esineen syvyys ja "ei esinettä", siirtymäketjut (lumipallo,
kaatuminen, koripallo, kävely, kaakao, istuminen), virheellisten framejen suodatin,
hyväksy ja lukitse (frame tai koko suunta), tallennus erilliseen fixes.json-tiedostoon,
vaatesettien hyväksyntä (catalog.json), hiusten ja päähineen yhteensopivuus, itsetesti
ja 50 avatarin suorituskykytesti.

6. PUKUKAAPPI (locker.js, Studio → Pukukaappi)
Kategoriat Body, Hair, Headwear, Tops, Bottoms, Shoes, Gloves, Accessories, Effects ja
Saved Outfits. Mukana reaaliaikainen esikatselu, 8 suuntaa, vaatteet yksitellen,
ihonväri, värivaihtoehdot, omistetut ja lukitut erikseen, Basic/Rare/LTD-suodattimet,
haku, Save Outfit (10 paikkaa), Reset, Random (vain omistetuista), nykyinen asu ja
mobiilinäkymä. Vain hyväksytyt oikeat spritet näytetään. Valuuttana Crowns (SAVE.crowns).

7. VAATTEIDEN IMPORT (tools/pixellab_import.py, ohje pixellab/IMPORT.md)
Tunnistaa kategorian, suunnat, animaatiot ja framet. Tarkistaa pohjahahmon
pikselitarkasti ja listaa puuttuvat framet. Rakentaa atlaksen, FigureData.json ja
FigureMap.json. Uusi vaate menee tilaan pending, ja se hyväksytään Studiossa tai
komennolla --approve. Testattu koko ketju erillisessä kopiossa: 984/984 pohjaframea
identtisiä, 5 settiä pending.

8. LOBBY-TESTI (lobby_test.js, Studio → Lobby-testi)
Nykyisen aulan kopio pelin omasta datasta (tools/lobby_snapshot.py). Testattu ovet,
portaat, kaksi penkkiä, lumipalloautomaatti, kaakaoautomaatti, koripallokori, lumiukko ja
kävelyruudukko (A*). Kaikki tulokset headless Chromella (ohjelmistorenderöinti):
  avatareja  fps  koko näkymä avg/p95   tekstuurit  JS-heap
     1        59     10,1 / 12,4 ms     44 Mt       4,1 Mt
    10        60     12,2 / 17,9 ms     47 Mt       2,9 Mt
    25        60     12,9 / 15,5 ms     50 Mt       3,4 Mt
    50        60     13,8 / 18,1 ms     52 Mt       4,3 Mt
  mobiili 390×844, 25 avataria: 59 fps
  pelkät avatarit (Studion mittaus): 1 = 0,10 ms, 10 = 1,27, 25 = 1,95, 50 = 3,17,
  100 = 3,22 ms per ruutu
  lataus: manifesti + pohja-atlakset 59 ms, aulan kuvat 77 ms,
  vaate-atlakset 12–24 ms kukin (vain puetut ladataan)
  animaatiosynkronointi: 1853/1853 samaa framea kahdella eri kellolla
  itsetesti: 3117 ok, 0 virhettä. Konsolivirheitä: 0.
Ei testattu oikealla puhelimella.

9. ENNEN PELIIN INTEGROINTIA
1) Generoi kohdan 3 framet ja tuo ne import-työkalulla. Build ottaa ne käyttöön
   ja säilyttää lukitut korjaukset.
2) Aseta 21 puuttuvaa käsiankkuria Studiossa, tallenna fixes.json ja aja build.
3) Lisää palvelimelle vaatteiden omistus ja osto sekä tallennetut asut (emulaattori).
4) Päätä avatarien skaala aulassa (nyt 1:1, hahmo noin 86 px korkea).
```
