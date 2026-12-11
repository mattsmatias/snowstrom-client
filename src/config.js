/* Pikselihuone – perusvakiot. Kaikki muut moduulit lukevat mitat täältä. */
(function (ISO) {
  'use strict';
  ISO.TILE_WIDTH = 64;          // lattiaruudun graafinen leveys (px)
  ISO.TILE_HEIGHT = 32;         // lattiaruudun graafinen korkeus (px) -> tarkka 2:1
  ISO.HEIGHT_UNIT = 32;         // yhden Z-yksikön korkeus ruudulla (px); käytetään myöhemmin portaissa/korkeuseroissa
  ISO.FLOOR_THICKNESS = 8;      // lattialaatan näkyvä paksuus reunoilla (px)
  // Seinät (vaihe 2)
  ISO.WALL_HEIGHT = 112;        // seinäpinnan pystykorkeus lattiasta yläreunaan (px)
  ISO.WALL_THICKNESS = 8;       // seinän paksuus: näkyy yläreunan kantena ja paljaan pään päätypintana (px)
  ISO.BASEBOARD_HEIGHT = 6;     // jalkalista seinän alaosassa (px)
  ISO.DOOR_HEIGHT = 88;         // vaihe 3: oviaukon pystykorkeus lattiasta (px); leveys = yksi ruudun reuna (32 × 16 px)
  ISO.WALL_COLORS = {
    left: '#dfe2e8',            // vasen seinä (katsoo +x-suuntaan), vaalea
    right: '#c3c7cf',           // oikea seinä (katsoo +y-suuntaan), hieman tummempi
    baseLeft: '#8e95a5',        // jalkalista, vasen
    baseRight: '#7f8697',       // jalkalista, oikea
    cap: '#eef0f4',             // seinän yläreuna (paksuus ylhäältä)
    outline: '#6d7383'          // 1 px ääriviivat
  };
  ISO.COLORS = {                // värit referenssikuvan mukaan
    background: '#000000',
    floor: '#a3aec4',           // sinertävän harmaa lattia
    line: '#4a546d',            // 1 px rajaviiva ja huoneen ulkoreuna
    sideLeft: '#5f6a7e',        // laatan reunapinta, vasen
    sideRight: '#566174',       // laatan reunapinta, oikea
    sideLine: '#3b4453',        // reunapinnan saumat ruutujen välissä ja alareuna
    hover: '#77b3d5',           // hiiren alla oleva ruutu (rajaviivat säilyvät)
    selected: '#5a9cc6'         // valittu ruutu
  };
})(window.ISO = window.ISO || {});
