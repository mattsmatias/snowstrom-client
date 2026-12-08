```
SNOWSTORM – PIXELLAB-AVATARIJÄRJESTELMÄ, VAIHE 2 – RAPORTTI (8.12.2026)

TILA: Korjaustyökalut, esinejärjestelmä, pukukaappi, import ja lobby-testi on tehty ja testattu.
EI VIELÄ PELIIN: alla olevat 17 ryhmää (59 pakollista + 28 valinnaista ruutua = 87) pitää
generoida uudelleen, ja 20 ruudun käsiankkuri pitää asettaa käsin. Tuotantopelin hahmot, aula, areenat,
käyttöliittymä ja mekaniikat ovat koskemattomia.

1. KORJATUT ONGELMAT
- Alkuperäiset PixelLab-tiedostot ovat muuttamattomina (source/*.zip). Korjaukset ovat
  johdettuja: framekohtaiset X/Y-offsetit (555/984 framea) ja 153 johdettua pohjaframea,
  joista on poistettu ylimääräinen lumi tai lumipallo (12 668 px, ei yhtään ihopikseliä).
- Maa-ankkuri: alin vartalorivi (esineet pois laskusta) asetetaan jokaisessa framessa
  lepoasennon maaviivalle. Leijuminen ja uppoaminen on poistettu.
- Liukumat animaatioiden sisällä: 27 → 0. Jalkapohjat rekisteröidään edelliseen frameen,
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
- Käsiankkurit: 237 tunnistettu esineestä, 155 kädestä, 45 käsin (tähtäys: nostettu käsi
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
Pakolliset (13 ryhmää, 59 ruutua):
  snow_hold NW       framet 1–8  oikea käsi (nyt NE:n peilikuva, pallo vasemmassa)
  snow_hold W        framet 1–8  oikea käsi (nyt E:n peilikuva)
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
  basketball_shoot E   framet 5–8 pallo yhä käsissä heittohetken jälkeen (vartalon väreillä,
                                 peittää pipoa – ei poistettavissa)
Valinnaiset (4 ryhmää, 28 ruutua):
  sit S              framet 5–8  edestä näyttää kyykyltä, lantio ei laskeudu
  wave NW            framet 1–8  vilkuttaa vasemmalla kädellä (NE:n peilikuva)
  wave W             framet 1–8  vilkuttaa vasemmalla kädellä (E:n peilikuva)
  wave SW            framet 1–8  vilkuttaa vasemmalla kädellä (SE:n peilikuva)
Täysi lista on Studiossa: paneeli "Uudelleengenerointi" (linkit suoraan frameihin).

4. JÄLJELLÄ OLEVAT VIRHEET
- 14 ruutua tarvitsee käsiankkurin käsin (käsi piilossa N-, NE- ja NW-suunnissa, mm.
  heitto N f1–3 ja koripalloheitto W f3–4). Paneeli "Virheelliset framet",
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
  itsetesti: 3130 ok, 0 virhettä (päivitetty 10. kohdassa). Konsolivirheitä: 0.
Ei testattu oikealla puhelimella.

9. ENNEN PELIIN INTEGROINTIA
1) Generoi kohdan 3 framet ja tuo ne import-työkalulla. Build ottaa ne käyttöön
   ja säilyttää lukitut korjaukset.
2) Aseta 14 puuttuvaa käsiankkuria Studiossa, tallenna fixes.json ja aja build.
3) Lisää palvelimelle vaatteiden omistus ja osto sekä tallennetut asut (emulaattori).
4) Päätä avatarien skaala aulassa (nyt 1:1, hahmo noin 86 px korkea).
10. TARKISTUS 8.12.2026: HEITTOHETKI JA SW-LUMIPALLOKETJU (ruutu 1 = ensimmäinen)
release() korjattu: irtoamispiste luetaan nyt suoraan ruutudatasta, eli heittoruutua
edeltävän ruudun käsiankkuri + saman ruudun X/Y-offset. Studion muutokset näkyvät heti.
Jos heitto alkaa ruudusta 1 tai edeltävällä ruudulla ei ole käsiankkuria, anchor = null.
Testit: 16/16 alkuperäistä heittoankkuria, lisäksi heittohetken, käsiankkurin ja
offsetin muokkaus sekä "ei esinettä" ja heitto ruudusta 1 (null). Itsetesti 3130 ok.

poiminta SW (9 ruutua): alkuperäisessä maassa on lumipallo ruuduissa 2–6, korjatussa se
  on poistettu. Ruudussa 3 kasvoille osunut väärä pallo poistettu (ei esinettä).
  Ruuduissa 7–9 yksi pallo kädessä. Hahmo ei siirry, maassa oleva jalka 0 px.
tähtäys SW (8 ruutua): yksi pallo joka ruudussa (1 lantiolla, 2 ojennetussa kädessä,
  3–8 nostetussa kädessä). Pallo on vasemmassa kädessä, koska suunta on SE:n peilikuva.
heitto SW (8 ruutua): ruuduissa 1–3 pallo poskella tai rinnalla. Ruudusta 1 puuttui
  käsiankkuri, nyt asetettu. Ruudussa 4 pallo nostettuna pään takana, ja se irtoaa
  ruudussa 5 pisteestä (52,47). Ruuduissa 5–8 ei palloa. Ruudun 5 hyppy (8 px ylös)
  johtui irrallisesta jälkipalasta. Pala poistetaan nyt, ja jalka pysyy paikallaan (≤1 px).
  Pallo vaihtaa kättä tähtäyksen (vasen) ja heiton (oikea) välillä.
heitto NW ruutu 6: alkuperäisessä on lentävän pallon ääriviivapala, korjatussa 0 palloa.
  Hahmo pysyy paikallaan.
heitto SE ruutu 1: pallo oli takakädessä ja hyppäsi 41 px ruutuun 2. Ankkuri on nyt
  etunyrkissä, joten ruuduissa 1–4 on yksi pallo samassa kädessä. Ruudussa 5 heiton
  jälkeen näkyy pieni sinertävä jäänne (kosmeettinen).
Muutokset: build poistaa heitoista irralliset palat (6 ruutua) ja laskee maa-ankkurin
vain vartalosta. fixes.json: noItem poiminta SW 3, ankkurit heitto SW 1 ja SE 1.
Muiden animaatioiden offsetit muuttuivat 27 ruudussa (pieniä tasauksia, liukumat 0,
siirtymät 28/29, heittohetket ja root motion ennallaan).

SW-ketjussa PixelLabissa uuden spriten vaativat ruudut:
  snow_hold SW  ruudut 1–8 – TEHTY 8.12.2026, ks. kohta 13
  snow_aim SW   ruudut 1–8 – TEHTY 8.12.2026, ks. kohta 11
  Poiminta SW ja heitto SW eivät vaadi uutta spriteä.
11. UUSI SW-TÄHTÄYS (snow_aim SW, 8.12.2026, vertailukohta 4aa8d7b)
Lähde: snow_aim_SW.gif (PixelLab, pohjahahmo, 8 ruutua 144×144, pallo oikeassa kädessä).
Tallennettu muuttamattomana: source/regen/snow_aim_sw/snow_aim_SW.gif. Ruudut on purettu
1:1 läpinäkyviksi PNG:iksi (base/00–07.png). paperdoll_outfit.zip on edelleen koskematon.
Build korvaa vain animaation 4 SW-ruudut (source/regen/*/regen.json). Muut suunnat ja
animaatiot ovat bitilleen ennallaan (0 muutosta offseteissa, esineissä, lipuissa ja poistoissa).
Vaatekerrokset: pipo, hiukset, takki, housut ja kengät on otettu sellaisenaan ruudusta
cocoa_drink SW 4, jossa asento on sama (käsi koholla rinnan edessä). Siirtoa ei tarvittu
(0,0). Vartalo ja jalat vastaavat 100 % (IoU 1,00), pää 0,96. Uuden käden ja pallon
päältä on poistettu vaatepikselit, joten käsi piirtyy hihan päälle. Pipon alle sovitetut
hiukset ovat samasta ruudusta.
Käsivarsi: ruudussa 1 hihansuu on kämmenen yläpuolella. Ruuduissa 2–8 kyynärvarsi tulee
kohti katsojaa: hiha kulkee kämmenen alta vartaloon ja käsi on hihan päällä.
Lumipallo: piirretty pallo (~13 px) poistetaan ääriviivoineen. Tilalle piirretään
hyväksytty 11×11-malli kämmenelle. Käsiankkurit: 1 (57,69), 2 (57,66), 3–8 (55,64).
Jokaisessa ruudussa on 1 pallo, eikä yhtään ihopikseliä poistettu.
Maakosketus: rivi 114 kuten lepoasennossa, offset 0,0 kaikissa ruuduissa.
Ketjutesti SW poiminta → tähtäys → heitto (Avatar Studio ja headless Chrome):
  käsi poiminta 9 → tähtäys 1: 7 px (ennen kättä vaihtava hyppy), tähtäys 1→2→3: 3 ja 3 px,
  3–8: 0 px, tähtäys 8 → heitto 1: 13 px (pallo nousee poskelle, sama käsi).
  Maassa oleva jalka ≤ 1,2 px koko ketjussa. Pallon irtoaminen heiton ruudussa 5 on
  ennallaan, kohdasta (52,47).
  Itsetesti 3130 ok / 0 virhettä, 16/16 heittoankkuria, Studion muokkaustestit ok.
Huom: snow_hold SW on yhä SE:n peilikuva (pallo vasemmassa kädessä). Pelissä ketju
poiminta → pito → tähtäys vaihtaa siksi kättä pidon ajaksi.
12. KORJAUKSET 8.12.2026 (vertailukohta c8860c8)
Pukukaappi: suodattimet toimivat nyt värivariaatioittain. Setti näkyy, jos ainakin yksi sen
väreistä täyttää harvinaisuus- ja omistussuodattimen. Kortti näyttää sopivan värin,
merkinnän (BASIC/RARE) ja lukon, ja värinapeista näkyvät vain sopivat värit.
  Rare + Lukitut: Toppatakki, kultaväri, RARE ja lukko.
  Rare + Omat (kultaa ei omisteta): tyhjä tila ja selittävä teksti.
  Basic + Omat: 9 perusväriä. Basic + Lukitut: tyhjä tila.
  Kun tilillä on kulta: Rare + Omat näyttää kullan ilman lukkoa.
  Efektit: harvinaisuussuodattimia ei enää näytetä (efekteillä ei ole tasoja).
  Omat / Lukitut / haku toimivat.
snow_hold SW: kaikki 8 ruutua on SE:n peilikuva, eli pallo on anatomisessa vasemmassa
kädessä. Väliaikaisesti pito käyttää poiminnan SW-ruutua 9 (pallo oikeassa kädessä,
seisova asento, liikkumaton silmukka). Ruudut ovat kansiossa source/regen/snow_hold_sw_interim.
Kansio poistetaan, kun uusi sprite tuodaan. Pito SW 1–8 on uudelleengenerointilistalla.
Ketju poiminta → pito → tähtäys → heitto pysyy oikeassa kädessä. Käden siirtymä:
poiminta 9 → pito 0 px, pito 0 px, pito → tähtäys 8 px, tähtäys → heitto 13 px.
Jalat ≤ 1,2 px. Tähtäysaineisto (c8860c8) on ennallaan.
Koripallo: puuttuvat ankkurit asetettu: E 3–4, N 1–4 ja NW 5. Heittohetket ennallaan.
  release(): E (85,34), N (73,30), NW (51,38), eli 8/8 suuntaa antaa nyt irtoamispisteen.
  NW ruutu 6: PixelLabin piirtämä lentävä pallo poistettu (fixes.json → eraseItem).
    Heiton jälkeen näkyy vain pelin oma lentävä pallo.
  N: pallo on selän takana piilossa ruuduissa 1–2 ja 4. Ruudussa 3 näkyy reuna pipon yllä.
    Heiton jälkeen palloa ei näy.
  E ruudut 5–8: piirretty pallo jää käsiin heittohetken jälkeen, ja ruudussa 8 se palaa
    lantiolle. Pallo on vartalon väreillä ja peittää pipoa, joten sitä ei voi poistaa →
    uudelleengenerointilistalle.
13. UUSI SW-PITO JA PITKÄ TÄHTÄYS (8.12.2026, vertailukohta c8860c8)
Pito: snow_hold_SW.gif (PixelLab, 8 ruutua, pallo oikeassa kädessä vyötäröllä) on
tuotu 1:1 kansioon source/regen/snow_hold_sw. Väliaikainen poiminta-ruutu on poistettu.
Vaatteet otettiin ruudusta kaakao SW 1 (sama asento), siirto 0,0. Käsi piirtyy hihan
päälle. Käsiankkuri (57,76) kaikissa ruuduissa. Piirretty pallo poistetaan ääriviivoineen
ja tilalle piirretään yksi 11×11-malli kämmenelle.
Korjattu samalla: pallon poisto ei enää vie kättä, jos käsi oli kiinni vartalossa vain
pallon kautta. Kämmenen ääriviiva palautetaan mallipallon ulkopuolelle (koskee myös
SW-tähtäyksen ruutuja 2–8).
Pitkä tähtäys: SW-tähtäyksen ruudut 1–3 (nosto) toistetaan kerran, ja silmukka toistaa vain
valmista tähtäysasentoa (ruudut 4–8). Asetus fixes.json → loopFrom; runtime
SAPL.frameAt(action, ms, fps, dir). Muut suunnat ennallaan.
Tähtäys → heitto: heiton ruudussa 1 ei ole piirrettyä palloa eikä näkyvää heittokättä.
Pallo siirrettiin poskelta rintakorkeudelle tähtäysasennon ja ruudun 2 väliin.
Käden siirtymä: tähtäys → heitto 1 12,7 → 9,1 px, heitto 1 → 2 10,8 → 6,1 px.
Pallo irtoaa edelleen heiton ruudussa 5 kohdasta (52,47).
Ketju Avatar Studiossa ("Lumipallo, pitkä tähtäys" = poiminta → pito → tähtäys ×4 → heitto):
  48 ruutua. Käsi on oikeassa kädessä koko ajan, maalinja rivillä 114 kaikissa
  ruuduissa, jalat ≤ 1,2 px. Pallo irtoaa täsmälleen kerran (palloja 1 → 0 yhden kerran).
  Itsetesti 3132 ok / 0 virhettä, heittoankkurit 16/16.
14. KEHITTÄJÄTILA: SW-LUMIPALLOKETJU OTTELUSSA (8.12.2026)
Päälle: index.html?dev=pixellab (tallentuu selaimeen, pois: ?dev=off). Toimii vain
paikallisessa bottiottelussa (G.net puuttuu). Paneeli on ottelun vasemmassa alakulmassa:
  "SW-ketju, tähtäys 3,5 s": poiminta → pito → tähtäys 3,5 s → heitto
  "Pidä: tähtää (≥ 3 s), päästä: heitä" (myös näppäin J): tähtäys jatkuu niin kauan kuin
    painiketta pidetään. Heitto lähtee irrotuksesta, kuitenkin aikaisintaan 3 s kohdalla.
  "Käsiankkuri": näyttää käsiankkurin ottelun ruudulla.
Oma pelaaja piirretään ketjun ajan PixelLab-hahmolla suuntaan SW. Kutsu on
SAPL.frameAt(action, ms, 0, 'sw'), joten nosto näkyy kerran. Lentävä pallo on pelin oma
pallo (releaseBall), ja se syntyy kerran heiton ruudussa 5 käden kohdalta.
Muunnos: areena = (round(x − ground.x) + ax, round(y − ground.y) + ay).
Pallon maapiste on hahmon y, ja korkeus h0 = y − areena-y. Ruutu = kameramuunnos
kuten render().
Testi (headless Chrome, ottelukamera): 4 ajoa (työpöytä 1280×800 ja mobiili 390×844).
  Nosto 1×. Tähtäys 3,0–4,2 s. Käsi oikealla (SW) 100 % ruuduista. Ankkurin pikseli on
  lumipallon valkoinen 100 %. Lentäviä palloja 1, ensimmäinen piirto heiton ruudussa 5
  täsmälleen käsiankkurin ruutupisteessä (ero 0,0 px).
Normaali ottelu, osumat, sankarit ja verkkopeli: koodi ennallaan. Ilman lippua
kehittäjäskripti ei asennu. Verkko-ottelussa paneelia ei näytetä.
15. KEHITTÄJÄTILAN VIIMEISTELY (9.12.2026, pohja a42d8ee)
Hahmo: oma pelaaja näkyy PixelLab-hahmona koko paikallisen ottelun ajan, kun lippu on päällä:
lepo, kävely, heitto, poiminta, osuma, kaatuminen ja nousu pelin 8 suuntaan. Testiketju
päättyy saman hahmon SW-lepoasentoon. Kun aineisto latautuu, näkyy pelin oma sankari.
Paneelissa on PixelLab-hahmo ON/OFF, ja paneeli on siirretty oikeaan yläkulmaan
hahmon päältä.
Mittaus (sama zoom, offscreen-piirto):
  sankarit 85–88 px, PixelLab 93–96 px (myös tupsu) eli 8–12 % pidempi. Mittakaava on
    1 (kokonaisluku), mittasuhteet ennallaan.
  maakosketus: sankarit 1 px ja PixelLab 2 px maapisteen yllä → PixelLabia lasketaan 1 px
    (FY = 1), jolloin kengät ovat samalla rivillä.
  rengas: kenkien keskikohta SW +2 px, S 0, E −0,9 ja W +1,8 px renkaan keskeltä
    (sankarit −2,3 … +1,5 px).
Ote: pallo peitti sormet. Piirtojärjestystä on korjattu niin, että esineen syvyys 'back'
(uusi) piirtää pallon ennen vartaloa. SW-pidossa ja -tähtäyksessä (ruudut 1–8) sormet ovat
nyt pallon päällä kuten PixelLab-piirroksessa. Pidon ankkuri siirtyi 1 px vasemmalle
(56,76). Heiton irtoamisruutu 5 ja irtoamispiste (52,47) ennallaan. Studion
syvyyspainike kiertää front/mid/back.
Vapautus latauksen aikana: painalluksen tila (J tai kosketuspainike) tallentuu heti
D.holdDown-muuttujaan, ja ketju lukee sen käynnistyessään.
  Ennen (a42d8ee): vapautus latauksen aikana jäi huomaamatta → tähtäys jumissa (10 s+).
  Nyt: ketju heittää 3,0 s kohdalla, 1 pallo ruudussa 5 (J ja kosketus, lataus +3 s).
Testit: itsetesti 3132/0, heittoankkurit 16/16. 4 ottelutestiä: nosto 1×, käsi oikealla
100 %, pallo näkyy ankkurin kohdalla 100 %, lentäviä palloja 1, ensimmäinen piirto
heiton ruudussa 5 täsmälleen ankkurin ruutupisteessä (0,0 px).
16. HAHMON KOKONAISKORJAUS (9.12.2026, pohja db79ad8)
Uusi kerros: source/fix/<sarja>/<animaatio>/<suunta>/<kerros>/<ruutu>.png. Nämä pikselipaikat
luetaan lähdekerrosten päälle buildissa (läpinäkymätön = korvaa, #ff00ff = poista).
Alkuperäiset PixelLab-viennit ovat koskemattomat. Paikat tuottavat skriptit:
  tools/pixellab_facefix.py   10_face: 1 px ihonsävyinen rivi silmän ja otsatukan väliin
                              kaikissa ruuduissa, joissa tukka koskee silmään (259 ruutua).
                              Silmän koko, pään muoto ja ilme ennallaan. Iho on otettu
                              pohjan omasta paletista, joten ihonsävyvaihto toimii.
  tools/pixellab_outfitfix.py 20_outfit: SW-lepoasennon takin etumus piirretty uudelleen
                              (vetoketju, kaksi nyöriä, vinot taskut, saumat, tumma helma,
                              tummat resorihihansuut) sekä tummat hihansuut automaattisesti
                              708 ruutuun, joissa käsi tulee hihan alta. Värit ovat takin
                              paletista, joten värivariaatiot sävyttävät myös nämä.
Tarkistus: kaikki 984 ruutua piirretty ajonaikaisella SAPL.draw-funktiolla ennen ja jälkeen.
  725 muuttui, ja jokaisella on oma paikkansa lähdekerroksessa. Offsetit, ankkurit, liput,
  poistot, irtoamispisteet ja silmukat ovat ennallaan (0 eroa).
Peilikuvatunnistus tehdään nyt alkuperäisistä vienneistä, jotta pikselikorjaus ei piilota
peilisuuntia uusittavien listalta.
Kehittäjätila: PixelLab-aineisto ladataan heti sivun mukana, joten oma pelaaja on
PixelLab-hahmo jo ottelun alusta.
Kävely: syklit kävelevät paikallaan. Ottelussa hahmo liikkuu 118 px/s ja animaatio on
8 ruutua/s, joten maassa oleva jalka liukuu sivusuunnissa noin 2–8 px ruudussa (S/N lähes
paikallaan). Korjaus vaatisi uudet kävelyspritet tai askelpituuteen sidotun ajastuksen.
Testit: itsetesti 3132/0, heittoankkurit 16/16, pukukaapin suodattimet ok, paikallinen 3v3
työpöydällä ja mobiilissa (lepo, kävely, SW-ketju, SW-lepo). Pallo irtoaa kerran ruudussa 5.
```
