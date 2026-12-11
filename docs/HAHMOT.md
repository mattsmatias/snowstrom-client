# Hahmojärjestelmä – päätökset (ei vielä toteutettu)

## Kokonaiset skinit, ei vaatekerroksia
- Pelissä ei ole erikseen puettavia vaatteita, kampauksia, kenkiä tai asusteita.
- Hahmo on aina yksi kokonainen skin. Hahmon vaihtaminen vaihtaa koko skinin.
- Kerroksittaista vaatejärjestelmää ei rakenneta.
- Kaikki skinit perustuvat samaan hyväksyttyyn pohjahahmoon: samat mittasuhteet,
  sama 2:1-perspektiivi ja sama kiinnityspiste.
- Kaikki grafiikka on omaa. Muiden pelien hahmoja tai spritejä ei käytetä eikä jäljitellä.

## Skinin tiedot (myöhemmin)
| Kenttä        | Kuvaus                                                         |
|---------------|----------------------------------------------------------------|
| skinId        | yksilöllinen tunniste                                          |
| name          | nimi                                                           |
| rarity        | harvinaisuus                                                   |
| directions    | 8 katselusuuntaa, ISO.DIRS-numeroinnilla 0–7                   |
| animations    | yhtenäiset animaatiot (samat nimet ja ruutumäärät kaikilla)    |
| acquisition   | hankintatapa                                                   |
| ownership     | omistajuustieto                                                |

## Suuntastandardi (ISO.DIRS, src/doors.js)
0 = −y, 1 = +x −y, 2 = +x, 3 = +x +y, 4 = +y, 5 = −x +y, 6 = −x, 7 = −x −y.
Sama numerointi koskee sisäänkäyntien katselusuuntaa ja kaikkia tulevia hahmoja.

## Tässä vaiheessa
Vain pohjahahmon mittasuhteiden testaus. Ei skinivalikkoa, kauppaa, animaatioita
eikä omistajuusjärjestelmää.

## Vaihe 4.0 – väliaikainen pohjahahmo (src/avatar.js)
- Vain mittasuhteiden testaukseen, ei lopullinen pelihahmo. Koot 64 / 68 / 72 / 80 px, samat suhteelliset mitat.
- Kiinnityspiste: jalkojen keskikohta = lattiaruudun keskipiste (kokonaisluvut), sama kaikissa suunnissa.
- Suunnat ISO.DIRS 0–7; 4, 5 ja 6 ovat suuntien 2, 1 ja 0 peilikuvia. Valo tulee aina näytön vasemmalta, joten varjostus ei peilaudu.
- Hahmot piirretään lattian, seinien ja ruudun korostuksen päälle takaa eteen (x + y, sitten x).
- Lopullisia mittoja ei ole lukittu.

## Skin `neulepaita`
- Lähde: PixelLab-vienti 96×96 (assets/skins/neulepaita/lahde.json), 8 suuntaa.
- Suunnat: north-east 0, east 1, south-east 2, south 3, south-west 4, west 5, north-west 6, north 7 (ISO.DIRS).
- Kävely: 6 kuvaa / suunta (walk_<suunta>_<kuva>.png), suunnat 1–5 112×112-kankaalla, kohdistus skin.json walk_offset.
- Suunta 4 (idle + walk) = suunnan 2 peilikuva (samat ohuet silmät); alkuperäiset alkuperainen_suunta4/.
- Suunta 5 (idle + walk) = suunnan 1 peilikuva (samat silmät); alkuperäiset alkuperainen_suunta5/.
- Sivusuunnat 1 ja 5 olivat PixelLabissa 73 px (edestä 70 px): suunnasta 1 poistettu 3 pikseliriviä -> 70 px, ei skaalausta; alkuperäiset alkuperainen_sivu/.
- Kiinnityspiste (49, 77): kenkien keskikohta (8 suunnan keskiarvo 48,5 / 77,0).
- Korkeus noin 70–73 px hiukset mukaan lukien, mahtuu oviaukkoon (88 px).
- Puuttuva tila näytetään seisovana asentona.

## Skinien kokostandardi
- Kangas 96×96, hahmo noin 70 px hiukset mukaan lukien (mahtuu oviaukkoon 88 px).
- Paras laatu saadaan tekemällä skini suoraan 96-kankaalle PixelLabissa.

## Poistettu
- Testihahmo (testi_poika) poistettu käyttäjän pyynnöstä 11.12.2026.

## Chat ja puhekuplat (src/chat.js)
- Toiminta Habbo-henkinen: kupla pään yläpuolelle, uusi kupla työntää vanhat ylös, kuplat nousevat ajan myötä ja häviävät, "…"-indikaattori kirjoittaessa.
- Ulkoasu on täysin oma: valkoinen pyöristetty laatikko, tumma 2 px reuna, oma häntä, järjestelmäfontti (ei Habbon kuplagrafiikkaa, Volter-fonttia, värejä tai kuvia). Mitään Habbon tiedostoja ei käytetä.
- Puhuminen: talk_<suunta>.png = seisova kuva, jossa suu auki (1–2 pikseliä; suunnat 1–5, muissa suu ei näy). Puhuessa seisova hahmo vuorottelee suu kiinni/auki 150 ms välein, kesto viestin pituuden mukaan (0,9–4 s). Kävellessä käytetään kävelykuvia.
- Kuplat: 12 px teksti, ohut reuna; monirivinen kupla pinotaan oman korkeutensa mukaan.
- Ilmeet: smile_<suunta>.png (hymy, viestissä :) tai :-) ) ja laugh_<suunta>.png (nauru, :D tai :-D ). Kesto 3 s; nauru vuorottelee suu auki / hymy 180 ms välein. Nauru voittaa, jos viestissä on molemmat. Suunnat 1–3 piirretty (tools/ilmeet.py), 4 ja 5 peilattu, 0/6/7 = idle (suu ei näy).
- Kuplatyyli (käyttäjän mallikuvan mukaan): puhujan koko pää leukaan asti vasemmalla, pystysuunnassa keskellä (rajaus hahmon edestä-kuvasta, neulepaidalla 30×27 leuan ääriviivaan asti; näytetään noin 2/3 koossa kokonaisella määrällä näytön pikseleitä per kuvapikseli, jotta mahtuu kuplaan ja pysyy terävänä – 3× näytöllä 2 px, 2× näytöllä 1 px, 1× näytöllä 1 px), nimi lihavoituna, vaalea liukuväri, tumma reuna ja varjo, häntä alhaalla keskellä.
- Kuplat liikkuessa: koko kuplapino seuraa puhujaa ja on aina tämän pään yläpuolella (käyttäjän pyyntö). "…" on pieni (fontti astetta kuplia pienempi: 3× näytöllä 3 px per fontin pikseli, kupla noin 15×10 px) ja suun vieressä kasvojen oikealla puolella, häntä osoittaa suuhun; seuraa hahmoa ja näkyy niin kauan kuin kentässä on tekstiä. Kuplat pysyvät näytöllä.
- Fontti koko sivulla: Ubuntu (Ubuntu Font Licence 1.0, assets/fonts/, src/fonts.js ladataan ensimmäisenä). Koskee kuplia (12 px, "…" 10 px lihava), testipaneelia, infotekstiä, kirjoituskenttää, Lähetä-nappia ja kehitysnäkymän canvas-tekstejä. (Aiempi Tiny5 poistettu.)
- Korjattu: piilotettu "…" jäi näkyviin (CSS display ohitti hidden-määreen); nyt .bubble[hidden] piilottaa aina.
- Kuplien nousu (Habbo-tyyli): rivi ylös 3 s välein pehmeästi liukuen, häivytys ja poisto 5 rivin jälkeen (~15 s). Uusi kupla työntää vanhat ylös samalla liukumalla.

## Profiili (src/profile.js)
- Hahmon kosketus (pikselitarkka osuma hahmon omiin pikseleihin, Renderer.pickActor) avaa profiilikortin oikeaan alakulmaan kirjoituspalkin yläpuolelle.
- Kortissa: nimi, hahmon kuva (seisova suunta 2, 1:1 pikselit kokonaisilla näytön pikseleillä), motto (oma muokattavissa, max 38 merkkiä, tallennetaan selaimeen) ja asu.
- Sulkeutuu ruksista, Esc:llä tai lattian kosketuksella (hahmo kävelee kuten ennen). Kävelevän hahmon voi koskettaa.

## Kirjautuminen ja rekisteröityminen – oikeat tilit (src/net.js, src/auth.js)
- Tilit ovat Snowstormin palvelimella (emulaattori, GitHub mattsmatias/snowstrom, Fly.io, Supabase `snowstorm`): WebSocket hello → acc_register / acc_login / acc_resume / acc_logout → auth_ok / auth_fail.
- Palvelimen osoite: ?server=… tai oletus wss://snowstrom.fly.dev/ws. Paikallinen testi: (cd emu && PORT=8090 npx tsx src/server.ts) ja testi.html?server=ws://127.0.0.1:8090/ws.
- Perussivut (yksinkertainen ulkoasu, hiotaan myöhemmin; spritepohjainen versio gitissä): Kirjaudu (sähköposti, salasana, Muista minut), Luo tili (nimi 3–16, sähköposti, salasana ≥ 6, vahvistus). Palvelimen vastaukset suomeksi.
- Muista minut: palvelimen 30 päivän kirjautumistunnus selaimeen (snowstorm.token), automaattinen kirjautuminen latauksessa. Salasanaa ei tallenneta.
- Tilin nimi hahmolle (kuplat, profiili). Kirjaudu ulos omasta profiilikortista.
- Palvelin rajoittaa yrityksiä: yli 10 / 5 min samasta osoitteesta -> "Liian monta yritystä".

## UI-spritesheet (assets/ui/sprite/)
- Käyttäjän spritesheet leikattu 48 osaan, luettelo manifest.json (nimi, koko, lähdealue). Alkuperäinen _spritesheet.png.
- Osat: ikkunat (kirjaudu, rekisteröidy, tyhjä leveä/kapea), napit (Kirjaudu, Luo tili: normaali/korostus/painettu; Rekisteröidy, Unohditko salasanan?, sulje, nuolet, kolmiot, silmä/piilossa), kentät (käyttäjä, sähköposti, salasana, salasana+silmä, tyhjä+silmä), otsikkopalkit (leveä, kapea), valintaruudut (vaalea/tumma, tyhjä/valittu), lumi (kasa, reunus, jääpuikot), ikonit (käyttäjä, lukko, kirje, silmä, silmä piilossa, valinta, info, huomio, ok, virhe, lumihiutale, kruunu, timantti, kolikko, ratas).

## UI-spritesheet 2 (assets/ui/sprite2/)
- Käyttäjän toinen spritesheet leikattu 54 osaan, luettelo manifest.json: ikkunat (kirjaudu, rekisteröidy, tyhjä napeilla), karuselli, ilmoituspalkit (info, ok, varoitus, virhe), puhekuplat (valkoinen, sininen, pinkki), valuuttapalkit (kolikot, timantit, kruunut), isot napit (Pelaa, Pukukaappi, Tehtävät, Kauppa), nuolinapit, sivuvalikon napit (Etusivu…Asetukset), välilehdet, ikoninapit (15) sekä valintaruudut ja -napit.
- Puhekuplat chatissa: kupla_<väri>_runko.png (häntä poistettu, venyy tekstin mukaan border-imagella, kulmat 16 kuvapikseliä → 6 px) + kupla_<väri>_hanta.png keskellä alareunassa. Oma viesti valkoinen; hahmon a.bubble voi olla 'sininen' tai 'pinkki'.
- Kirjoituskupla "…": valmis kuva kupla_kirjoittaa.png (puhekuplan pienoisversio, kolme pistettä keskellä, häntä keskellä), 32 px leveä, keskellä pään yllä; puhekuplapino nousee sen yläpuolelle, kun se näkyy.

## Huonekalut (src/furni.js, src/furniinfo.js)
- Kissapatsas (assets/furni/kissapatsas/rot_0..3.png): 4 kuvakulmaa (edestä, oikealle, takaa, vasemmalle). Habbon mittakaava: jalusta 44 px (ruutu 64 px), korkeus ~85 px (hahmo 70 px), jalusta keskellä ruutua.
- Varaa ruutunsa (tile.blocked): reitti kiertää, ruutuun ei voi kävellä. Piirretään hahmojen kanssa syvyysjärjestyksessä (x + y).
- Kosketus (pikselitarkka) avaa kortin: nimi, harvinaisuus, kuva, Käännä ↻ (0 → 1 → 2 → 3 → 0; kulmatekstiä ei näytetä). Lattia, Esc tai × sulkee.
- Online: Käännä-nappi vain Maestrolle (ISO.DEV_USERS); palvelin hyväksyy käännön vain PX_ADMINS-tileiltä (oletus maestro) ja moderaattoreilta.
- Testisivulla patsas on jokaisen huoneen takaoikeassa kulmaruudussa. Testit: tests/furni_test.py (36).

## Online (src/online.js, palvelin: emulaattorin src/rooms/pixel.ts)
- Kirjautumisen jälkeen pelaaja astuu julkiseen huoneeseen Aula (5×5, ovi vasemmassa seinässä ruudussa 0,2, kissapatsas takakulmassa 4,0, enintään 25 pelaajaa).
- Palvelin laskee reitit samalla algoritmilla ja lähettää jokaisen askeleen kaikille: kaikki näkevät saman kävelyn.
- Kaikille näkyy: tulijat ja lähtijät, kävely, viestit (kupla, suu, :) ja :D), "…"-kupla, kääntyminen, motto ja patsaan kääntö.
- Palvelimen hylkäämä viesti (liian nopea, koodi, linkki, yli 100 merkkiä) näyttää ilmoituksen ja palauttaa tekstin kenttään.
- Puhelimella huone näytetään isompana (zoom ×2), reunat näkyvät vetämällä. Pelaajamäärä näkyy vasemmassa yläkulmassa.
- Yhteyden katketessa yhdistetään uudelleen muistetulla tunnuksella. Testit: tests/online_test.py (25, kaksi selainta).

## Kielet (src/i18n.js)
- Suomi ja englanti. Valitsin (FI | EN) kirjautumis- ja rekisteröitymissivulla sekä kaverilistan Asetuksissa (ratas). Oletus suomi.
- Vaihto on heti: kirjautumissivut (kirjoitettu teksti säilyy), palvelimen virheilmoitukset, viestikenttä, profiili, huonekalukortti,
  pelaajamäärä, huoneen nimi (Aula / Lobby), asun ja huonekalun nimet sekä ilmoitukset. Valinta tallentuu selaimeen.
- Infopalkki ja testinapit (vain Maestro) ovat edelleen suomeksi. Testit: tests/lang_test.py (20).

## Yhteyden pysyvyys ja keskusteluhistoria
- Katkoksen syy oli taustalla oleva välilehti tai lukittu puhelin: selain hidastaa ajastimia, pelin pingit jäivät ja palvelin
  katkaisi 35 s jälkeen. Nyt palvelin lähettää WebSocket-pingit, joihin selain vastaa itse taustallakin.
- Jos yhteys silti katkeaa (verkko, palvelimen päivitys): huone jää näkyviin, ilmoitus "Yhteys katkesi – yhdistetään uudelleen…"
  ja peli yhdistää itse samalla tunnuksella (myös ilman Muista minut) yhä harvemmin noin 3 min ajan; heti kun sivu tulee
  näkyviin tai verkko palaa. Kirjautuminen toisessa ikkunassa: vanha näyttää ilmoituksen eikä jää kilpailemaan.
- Keskusteluhistoria: nappi viestikentän vasemmalla puolella. Huoneeseen tullessa palvelin lähettää huoneen 100 viimeisintä
  viestiä; rivillä kellonaika, nimi ja viesti. Päivittyy auki ollessa. Esc / × / nappi sulkee.

## Kuplat keskustelussa (src/chat.js)
- Kaikki kuplat ovat yhdessä pinossa (Habbo): pinon pohja on korkeimman pään tai sen "…"-kuplan yläpuolella, uusin kupla alimpana,
  vanhemmat omilla riveillään sen yllä. Eri kohdissa seisovien puhujien kuplat eivät mene päällekkäin.
- Kupla on vaakasuunnassa puhujan kohdalla ja häntä (vain alimmassa) osoittaa puhujaan.
- Uusi kupla liukuu alhaalta paikalleen ja työntää vanhoja ylös samaa tahtia; vanha ei koskaan ole uudemman päällä. Nousu 3 s välein.
- Testi: tests/bubbles_test.py (kaksi puhujaa, pitkät viestit, kävely; jokainen kuva: ei päällekkäisyyttä, ei yli 14 px hyppäystä).

## Muut pelaajat: nimilappu, kääntyminen, kaverit (src/social.js); profiilin tausta ja merkit
- Hiiri hahmon päällä: käyttäjänimi tummassa lapussa pään yläpuolella (seuraa hahmoa), kursori osoitin.
- Toisen hahmon painallus: oma hahmo kääntyy katsomaan sitä (lähin 8 suunnasta, online kaikille px_dir) ja profiili aukeaa.
- Kaverit emulaattorin valmiilla järjestelmällä (f_list/f_add/f_accept/f_del/f_req/f_new): toisen profiilissa
  Lisää kaveriksi → Kaveripyyntö lähetetty → Kaverit ✓; saaja näkee "X haluaa olla kaverisi" (Hyväksy / Hylkää), myös kirjautuessa.
- Profiilikuvan tausta: assets/ui/profile/tausta_talvi.png (käyttäjän kuva sellaisenaan 1199×1312: revontulet, vuoret, lyhty; kuva-alue 160 px korkea, tausta alareunaan rajattuna).
- Merkit: Beta-merkki näkyy 40×40; tiedosto assets/ui/badges/beta.png on käyttäjän alkuperäinen kuva, josta on vain rajattu läpinäkyvät reunat pois (uusi merkki, 1074×1074, pikseleitä ei skaalattu); selain pienentää näytölle, merkki täyttää 40×40-ruudun korkeussuunnassa.

## Kaverilista (src/friendbar.js)
- Palkki ruudun alareunassa (online), viestikenttä sen yläpuolella (molemmat enintään 760 px leveät).
- Kaveri = laatta: pää (hahmon oma pääkuva, terävä), pallo vihreä = paikalla / harmaa = ei paikalla (laatta himmeämpi), nimi.
  Paikalla olevat ensin, sitten aakkosissa; paljon kavereita: vierii vaakasuunnassa. Päivittyy heti (f_list, f_on, f_new).
- Laatan painallus: nimi + tila (Samassa huoneessa / Paikalla / Ei paikalla), Näytä profiili (jos samassa huoneessa), Poista kavereista (vahvistus).
- Oikealla: Lisää kaveri (käyttäjänimi -> kaveripyyntö) ja Asetukset (kieli FI/EN, kirjaudu ulos).

## Mykistys, ilmoitus, testinapit
- Toisen pelaajan profiilissa (online): Mykistä / Poista mykistys ja Ilmoita.
- Mykistys on tilikohtainen ja tallentuu selaimeen: mykistetyn viestit, "…"-kupla ja historian viestit eivät näy.
- Ilmoita: syy (kiusaaminen, sopimaton kieli, huijaus, sopimaton nimi/motto, muu) pakollinen + lisätiedot (enintään 500 merkkiä);
  lähtee palvelimen report-pakettina (syy "pixeltown:<syy>") moderaattoreiden tietokantaan.
- Testinapit (kääntö, zoomaus; vain Maestro) ovat oikeassa yläkulmassa; info vieressä tai kapealla näytöllä niiden alla.
- Puolikuollut yhteys (palvelin katkaisi, selain ei huomannut – esim. puhelimen lepotila): jos pingiin ei tule vastausta 8 s
  kuluessa, peli sulkee yhteyden itse ja yhdistää uudelleen. Tarkistus myös heti, kun sivu tulee näkyviin tai verkko palaa.
- Uudelleenyhdistys avaa aina uuden yhteyden; vanhan yhteyden myöhästyneet viestit ja sulkeutuminen ohitetaan
  (aiemmin ne tyhjensivät huoneen ja kirjautuminen jäi jumiin, kunnes sivu päivitettiin).
- Useampi välilehti (PC-testaus): jokainen välilehti muistaa oman tilinsä (sessionStorage 'snowstorm.tabToken' + muisti).
  Katkoksen jälkeinen paluu ja sivun päivitys käyttävät aina välilehden omaa tiliä; "Muista minut" (localStorage) vain uusille
  välilehdille. Uloskirjautuminen poistaa muistetun tunnuksen vain, jos se on tämän välilehden. Testi: tests/tabs_test.py (9).

## Kuvakkeet (assets/ui/icons/, käyttäjän piirtämät, vain läpinäkyvät reunat rajattu)
- keskusteluhistoria.png: viestikentän vasen nappi. asetukset.png: kaverilistan ratas. mykista.png / ilmoita.png: toisen pelaajan profiilin napit (allekkain).
- kaverilista.png: kaverilistan vasen nappi -> koko lista (kaveripyynnöt hyväksy/hylkää, kaverit tiloineen, odottavat pyynnöt).
- uutiset.png: kaverilistan nappi asetusten vieressä -> uutiset tiedostosta assets/news.json ([{date, fi:{title,text}, en:{title,text}}], uusin ensin).
- Kuvakkeet päivitetty uuteen sarjaan (sama paikka). Uusi hyvaksy.png (vihreä merkki): profiilin "Kaverit" ja "Hyväksy kaveripyyntö",
  kaveripyyntöilmoituksen ja kaverilistan Hyväksy-napit.

## Kaverilista v2 (src/friendbar.js)
- Järjestys: Kaverilista · ◀ kortit ▶ · Kaveripyynnöt · Uutiset · Asetukset. Kaikki napit .pbtn: 40 px korkeat, kulmat 8 px,
  reunus, pikselivarjo; hiiri päällä vaaleampi, painettu painuu 2 px alas. Kuvakkeet 28 × 28 px. Viestikentän napit samaa tyyliä.
- Kaverikortit 120 × 40, välit 6 px. Paikalla: vihreä piste, kirkas pää. Ei paikalla: harmaa piste, himmennetty pää ja nimi.
- Nuolet (oma pikselikuvake nuoli_vasen/oikea.png) näkyvät, kun kortit eivät mahdu; näkyvissä vain kokonaisia kortteja.
- Kortin painallus avaa profiilin (poissa olevalle kaverille kortti nimellä). Poisto: Kaverilista-ikkunan kaverin valikosta.
- Kaveripyynnöt (oma pikselikuvake kaveripyynnot.png, tools/ikonit.py): punainen numero = saapuneet; ikkunassa hyväksy/hylkää ja lisäys nimellä.
- Uutiset: keltainen piste, kun news.json:ssa on uudempi uutinen kuin viimeksi luettu. Kaveri tulee paikalle: ilmoitus alapalkin yläpuolella.
- Kuplan ilmestymisanimaation kohdistus korjattu (transform-origin 50% 0): ei enää hyppäystä animaation lopussa.
- Huonekalukortin kuva: tarkat kortti_0..3.png (alkuperäisestä kuvasta, ~370×720), huoneessa edelleen pienet rot_0..3.png.
- Merkin tietolaatikko: hiiri merkin päällä (puhelimessa napautus) näyttää nimen lihavoituna ja kuvauksen merkin yläpuolella (#badgeTip).
- Kuvakkeet päivitetty taas uuteen sarjaan (sinisävyiset). Uudet: aani.png (Poista mykistys -napissa, kun pelaaja on mykistetty), hylkaa.png (Hylkää-napit). kaveripyynnot.png on nyt käyttäjän kuva.
- Huonekalukortin otsikko harvinaisuuden mukaan (ISO.FURNI[id].rarity: common / rare / ltd): kaksisävyinen, ohut ääriviiva, hillitty pikselivarjo; merkki COMMON/RARE/LTD + teksti (Harvinainen / Limited Edition). LTD: kultainen alaraita, kultareunainen merkki ja ohut kultainen kortin reuna. Kissapatsas = LTD.
- Profiilin alaosa: MOTTO-otsikko + tumma kenttä (oma muokattava, muiden luettava), erotinviiva, MERKIT + määrä oikealla ("1 merkki"), 5 merkkipaikkaa 40×40 (tyhjät tummina ruutuina). Kortti 248 px leveä, jotta 5 paikkaa mahtuu; kuva-alue aspect-ratio 20/17 (korkeus leveyden mukana), joten hahmon pää mahtuu aina.
