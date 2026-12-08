```
SNOWSTORM – PIXELLAB-AVATARIJÄRJESTELMÄ, VAIHE 1 – RAPORTTI (8.12.2026)

TILA: EI VALMIS PELIIN. Kaikki animaatiot ja kerrokset on testattu automaattisesti,
mutta alla listatut grafiikkaviat on korjattava ennen integrointia. Pelin nykyiset
hahmot, aula, areenat, käyttöliittymä ja mekaniikat ovat koskemattomia.

1. LÖYDETYT TIEDOSTOT
- base_character.zip (3,6 Mt): kalju pohjahahmo, metadata.json, 8 lepoasentoa + 15 animaatiota.
- paperdoll_outfit.zip (24 Mt): sama hahmo Paperdoll-muodossa: pohja + 5 vaatekerrosta,
  paperdoll.json, valmiit asukoosteet (with the outfit), kerroskohtaiset arkit (items) ja GIFit.
- Kaikki kuvat 144×144 px RGBA, alfa vain 0/255 (ei puoliläpinäkyvyyttä), 8 suuntaa.
- Pohja-ZIPin framet ovat pikselilleen samat kuin Paperdollin base-framet (976/976).
- Hahmon korkeus lepoasennossa 86–89 px, maaviiva y=115, jalat keskellä x≈73.
- Alkuperäiset ZIPit tallessa muuttamattomina: avatar/pixellab/source/ (SHA-256 tarkistettu).

2. ANIMAATIOT JA FRAMEMÄÄRÄT (jokaisessa kaikki 8 suuntaa)
  idle ................ 1 (staattinen lepoasento, ei hengitysanimaatiota)
  walk ................ 4
  snow_pickup ......... 9
  snow_hold ........... 8
  snow_aim ............ 8
  snow_throw .......... 8
  hit ................. 8
  fall ................ 8
  knocked_out ......... 1 (fallin viimeinen frame)
  getup ............... 8
  victory ............. 8
  cocoa_drink ......... 8
  sit ................. 8
  wave ................ 8
  basketball_pickup ... 8
  basketball_dribble .. 12
  basketball_shoot .... 8
Yhteensä 976 pohjaframea ja 5 856 vaatekerrosframea. Kaikki 17 pyydettyä tilaa löytyvät.

3. VAATEKERROKSET
- bottoms → lg (housut), shoes → sh (kengät), top → ch (takki), hair → hr (hiukset),
  head → hat (pipo). Kullakin 1 variantti, kaikki 976 framea.
- hands (hanskat) on ilmoitettu paperdoll.jsonissa, mutta ZIPissä ei ole yhtään kuvaa.
- Uusi johdettu kerros hrf = hiukset pipon alle sovitettuna. Se on otettu PixelLabin omasta
  asukoosteesta (ei piirretty), ja ero PixelLabin koosteeseen on 0 px kaikissa 976 framessa.

4. PUUTTUVAT JA VIRHEELLISET SPRITET
- Hanskakerros puuttuu kokonaan.
- Idle-animaatio puuttuu: on vain yksi lepoasento per suunta.
- 5 tyhjää housukerrosta fall- ja getup-animaatioissa (hahmo makaa, housut piilossa).
  Tämä on hyväksyttävää, mutta ne on merkitty.

5. HAVAITUT VISUAALISET ONGELMAT (näkyvät Studiossa ⚠-merkillä)
a) Esineet on piirretty pohjahahmon kerrokseen ja samoilla väreillä kuin vartalo.
   Lumipallon valkoinen on sama väri kuin silmänvalkuainen, ja W-suunnan koripallo on
   alusvaatteen harmaa. Siksi esineitä ei voi poistaa automaattisesti vahingoittamatta
   hahmoa, eikä niitä poistettu.
b) Esineiden väri ja koko vaihtelevat suunnittain: koripallo on oranssi, harmaa tai ruskea.
   Muki on vaaleansinertävä eikä tummansininen. Lumipallo on 31–85 px suunnasta riippuen.
c) snow_pickup: maassa näkyy lunta tai lumipallo 13 framessa (S, SE, W, SW), vaikka
   promptissa kiellettiin.
d) sit: W-suunnassa ruskea tuoli frameissa 5–8 ja SW-suunnassa tumma penkki (havaittu
   silmämääräisesti). S-suunnassa hahmo ei istu, vaan seisoo polvet koukussa.
   E-, NE- ja NW-suunnissa hahmo leijuu ilmassa, koska penkkiä ei ole.
e) Peilatut suunnat, joissa oikea käsi vaihtuu vasemmaksi: snow_hold W/SW/NW,
   snow_aim SW ja wave W/SW/NW.
f) snow_throw: irrallinen lentävä lumipallo on piirretty frameen (NW f6, SW f5).
   SE f1:ssä on kaksi lumipalloa yhtä aikaa.
g) Siirtymät: hyppy tai liuku yli 3 px 28 siirtymässä. Pahimmat:
   fall → getup E (jalat 40 px), idle → basketball_pickup SW (22 px),
   idle → walk SW (10 px), dribble → shoot SE (9 px).
   Lepoasennot eivät ole peilikuvia, mutta osa animaatioista on, joten
   idle ↔ animaatio -siirtymä hyppää 3–4 px W-, NW- ja SE-suunnissa.
h) Jalkojen linja liikkuu animaation sisällä: snow_throw SW 8 px, S 5 px.
i) Heittohetki tunnistui automaattisesti vain osaan suunnista:
   snow_throw puuttuu S ja SW, basketball_shoot puuttuu E, N, W ja SW.
   Kaikki heittohetket on vahvistettava Studiossa käsin.

6. YHTEENSOPIVUUS NYKYISEN AVATARJÄRJESTELMÄN KANSSA
- Samat kategoriakoodit kuin FigureDatassa: hd, lg, sh, ch, gl, hr, hat.
- Sama figure-merkkijono, esim. hd-pl_base-3.lg-pl_pants.hat-pl_beanie.
- Samat 7 ihonväriä ja samat tunnisteet 1–7. Vaihto koskee vain PixelLabin ihovärejä
  (itsetesti: 0 muuta pikseliä).
- Samat animaatiokoodit kuin base.jsonissa (idle, walk, snow_throw, knocked_out …).
- Eroja nykyiseen järjestelmään: kanvas on 144×144 eikä 64×110, ankkurina on yhteinen
  kanvas, kerrokset on erotettu valmiiksi (ei body maskeja) eikä alkuperäiskokoisia
  versioita ole. Siksi PixelLab-hahmo on oma kirjasto (pixellab.json), eikä
  FigureData.jsonia tai FigureMap.jsonia muutettu vielä.
- Kerrosjärjestys on hd → lg → sh → ch → (gl) → hr → hat kaikissa suunnissa.
  Se on varmistettu pikselitarkasti PixelLabin omia koosteita vasten.

7. TEHDYT TEKNISET MUUTOKSET (haara pixellab-avatar, mattsmatias/snowstrom-client)
- avatar/tools/pixellab_build.py: lukee ZIPit suoraan, tarkistaa ne, pakkaa 7 atlakseen
  (häviötön, trimmattu, deduplikoitu) ja kirjoittaa pixellab.json + report.json.
- avatar/pixellab/atlas/*.png (4,4 Mt), items/ (lumipallo, koripallo ja muki leikattu 1:1),
  pixellab.json (manifesti), report.json, source/ (alkuperäiset).
- avatar/pixellab.js (SAPL): renderöijä. Nearest neighbour, vain kokonaislukuskaalaus,
  ei rotaatiota, ihonvärin vaihto, sovitettu hius pipon kanssa automaattisesti.
  Deterministinen frameAt() moninpelisynkronointiin ja release() lentävää palloa varten.
  Yhtenäinen esine piirretään vain, jos frameen ei ole jo leivottu esinettä,
  joten päällekkäisiä lumipalloja ei synny.
- avatar/pixellab_studio.js: Avatar Studio → PixelLab. Vaatteet, iho, suunta, kaikki 8
  suuntaa rinnakkain, animaatiot, framen pysäytys, FPS, siirtymän esikatselu, kerrosten
  piilotus, hius- ja pipotarkistus, ankkurit (maa, käsi, heitto), ankkurieditori
  JSON-vientineen, laatu- ja puuteraportit, itsetesti ja 50 avatarin suorituskykytesti.
- avatar/studio.js: PixelLab-painike. index.html: kaksi uutta tiedostoa Studion lataajaan
  (ladataan vain Studiota avattaessa). .vercelignore: source/ ei mene julkiseksi.

8. TESTIT JA SUORITUSKYKY (headless Chrome, ohjelmistorenderöinti, 2 ydintä)
- Itsetesti: 7 045 tarkistusta, 0 virhettä. Kaikki 17 tilaa × 8 suuntaa × kaikki framet
  × 6 kerrosta piirretty: 984 framea ja 5 899 kerroskuvaa.
- Piirtoaika ruutua kohden: 1 avatar 0,06 ms, 10 avataria 0,97 ms, 25 avataria 1,71 ms,
  50 avataria 2,75 ms (p95 3,7 ms), 100 avataria 2,77 ms. Kaikilla 60 fps (näytön raja).
- 7 ihonväriatlaksen esilämmitys: 0,3 s kerran.
- Ei testattu oikealla puhelimella.

9. KORJATTAVAA ENNEN PELIIN INTEGROINTIA
1) Generoi PixelLabissa uudelleen ilman esineitä: snow_pickup (lumi maassa),
   sit (tuoli/penkki, S ei istu) ja snow_throw (irrallinen pallo).
   Mieluiten kaikki esineanimaatiot esineettöminä, jolloin yhtenäinen esinesprite
   voidaan piirtää käden ankkuriin.
2) Generoi peilatut suunnat oikealla kädellä: snow_hold, snow_aim SW ja wave.
3) Hanskakerros (gl) puuttuu, ja idle-hengitysanimaatio puuttuu.
4) Vahvista käden ankkurit ja heittohetket Studiossa, vie anchors_override.json
   ja aja pixellab_build.py uudelleen.
5) Korjaa yli 3 px siirtymät joko uusilla frameilla tai hyväksymällä siirtymäframe
   pelilogiikassa (esim. fall → getup E).
6) Päätä pelikoko: 144-kanvas ja noin 86 px korkea hahmo vs. nykyinen 64×110 ja 81 px.
   Skaalausta ei tehty, koska se on kielletty.
7) Lisää PixelLab-setit FigureDataan ja kauppaan/pukukaappiin, kun grafiikka on hyväksytty.
```
