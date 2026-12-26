/* Mapa de ubicación: carta náutica de la zona con la geografía real (los trazos están en mapa-datos.js).
   Se dibuja en píxeles según el espacio disponible, así los textos se leen igual en teléfono y computadora. */

const GOOGLE_MAPS = "https://maps.app.goo.gl/roWwshcCPZ3ve3528";

// Unidades de mapa-datos.js: la posada es el punto 0,0 y 250 unidades son 1 km (x al este, y al sur).
const KM = 250;
const POSADA = { lat: 10.9250276, lon: -68.2700102 };
const GRADO_X = 27328.75, GRADO_Y = 27653.5; // unidades por grado de longitud y de latitud

// La zona que siempre se tiene que ver en cada tipo de pantalla.
const ENCUADRES = {
  angosto: { oeste: -475, este: 820, norte: -665, sur: 750 },  // teléfono
  medio:   { oeste: -830, este: 1010, norte: -665, sur: 750 }, // tableta: la ficha va debajo
  ancho:   { oeste: -765, este: 972, norte: -665, sur: 750 },  // computadora: la ficha flota sobre el mar
};

// Distancias en línea recta desde la posada hasta donde se llega en cada cayo.
// `rotulo`: dónde va el nombre, en unidades, más un ajuste en píxeles (dx, dy); `angosto` lo cambia en teléfono.
const DESTINOS = [
  { nombre: "Cayo Muerto", dist: "a 1 km", llegada: [211, -130],
    ruta: "M4 12C70 12 130-90 211-130",
    rotulo: { x: 268, y: -187, dy: -22, ancla: "middle" },
    angosto: { x: 312, y: -187, dy: -19, ancla: "middle" } },
  { nombre: "Cayo Sal", dist: "a 2 km", llegada: [152, -474],
    ruta: "M4 12C96 12 112-70 114-170S120-390 152-474",
    rotulo: { x: 391, y: -478, dx: 12 },
    angosto: { x: 391, y: -478, dx: 8 } },
  { nombre: "Cayo Peraza", dist: "a 1,9 km", llegada: [443, -104],
    ruta: "M4 12C130 34 340 20 443-104",
    rotulo: { x: 520, y: -122, dx: 10 },
    angosto: { x: 520, y: -158, dx: 6, partido: true } },
  // La lancha entra por abajo, entre el pueblo y Varadero, y deja a la gente en el istmo. Se cruza a pie en línea
  // recta y, ya en la playa, se puede seguir hacia arriba o hacia abajo (`orilla`).
  { nombre: "Punta Varadero", dist: "a 3,2 km", llegada: [553, 585], muelle: [503, 588],
    ruta: "M4 12C60 60 95 160 100 250S330 350 330 480S370 602 430 602S480 600 503 588",
    aPie: "M503 588L553 585",
    orilla: ["M547 568C541 552 536 535 534 512", "M563 600C572 612 586 622 604 632"],
    rotulo: { x: 632, y: 318, dx: 12 },
    angosto: { x: 812, y: 348, ancla: "end", partido: true } },
];
// Al Refugio de Cuare se entra por la boca del golfete, al sur del pueblo.
const CUARE = { llegada: [-742, 262], ruta: "M4 12C60 60 95 160 100 250S330 350 330 480S240 700 60 706S-230 665-330 605S-560 520-630 430S-690 300-742 262" };

const Rotulo = ({ x, y, lineas, dist, ancla = "start", clase = "mapa-nombre", salto = 1.12 }) => (
  <text x={x} y={y} textAnchor={ancla} className={clase}>
    {lineas.map((linea, i) => <tspan key={linea} x={x} dy={i ? `${salto}em` : 0}>{linea}</tspan>)}
    {dist && <tspan x={x} dy="1.35em" className="mapa-dist">{dist}</tspan>}
  </text>
);

const IconAncla = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="5" r="2.6" /><path d="M12 7.6V21M8 11h8M3.5 13.5C4 18.5 8 21 12 21s8-2.5 8.5-7.5" />
  </svg>
);

const RosaVientos = ({ x, y, escala = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${escala})`} className="mapa-rosa">
    <circle r="25" />
    <path d="M0-19 3-3 19 0 3 3 0 19-3 3-19 0-3-3Z" transform="rotate(45) scale(.72)" className="mapa-rosa-fina" />
    <path d="M0-31 4.5-4.5 31 0 4.5 4.5 0 31-4.5 4.5-31 0-4.5-4.5Z" />
    <path d="M0-31V0L-4.5-4.5ZM31 0H0L4.5-4.5ZM0 31V0L4.5 4.5ZM-31 0H0L-4.5 4.5Z" className="mapa-rosa-sombra" />
    <text y="-37" textAnchor="middle">N</text>
  </g>
);

// Acercamiento a la punta del pueblo, con el camino a pie por la calle. Reutiliza la costa del mapa grande.
const MapaMalecon = () => {
  const D = window.MAPA_DATOS, k = 1.62; // píxeles por unidad: unos 40 por cada 100 m
  return (
    <svg className="mapa-malecon" viewBox="0 0 300 190" role="img"
         aria-label="Del malecón de Chichiriviche a la posada hay unos 300 metros por la calle: 4 minutos a pie.">
      <rect x="-600" y="-300" width="1500" height="800" className="mapa-malecon-mar" />
      <g transform={`translate(112 150) scale(${k})`} strokeLinejoin="round" strokeLinecap="round">
        <use href="#mapa-tierra" fill="none" className="mapa-bajo-3" strokeWidth="18" />
        <use href="#mapa-tierra" fill="none" className="mapa-bajo-4" strokeWidth="8" />
        <use href="#mapa-tierra" className="mapa-tierra" />
        <path d={D.calles} className="mapa-calle" strokeWidth={5.5 / k} />
        <path d={D.muelles} className="mapa-muelle" strokeWidth={2.4 / k} />
        <path d={D.malecon} className="mapa-paseo" strokeWidth={4 / k} />
        <path d={D.camino} className="mapa-camino" strokeWidth={4.4 / k} strokeDasharray={`${0.1 / k} ${7.4 / k}`} />
      </g>
      <Rotulo x={221} y={44} lineas={["Malecón"]} />
      <Rotulo clase="mapa-nombre mapa-nombre-pie" x={196} y={128} lineas={["300 m", "4 min a pie"]} />
      <circle cx="112" cy="150" r="7" className="mapa-malecon-posada" />
      <Rotulo x={127} y={173} lineas={["Posada Bitácora"]} />
    </svg>
  );
};

const MapaUbicacion = () => {
  const lienzo = React.useRef(null);
  const ficha = React.useRef(null);
  const [medida, setMedida] = React.useState({ w: 1128, h: 580, libre: 800 });

  React.useLayoutEffect(() => {
    const medir = () => {
      const w = lienzo.current.clientWidth;
      if (!w) return; // la ventana aún no tiene tamaño (pestaña en segundo plano): el observador avisa cuando lo tenga
      // Si la ficha flota (lo decide styles.css), el mapa se centra en lo que queda libre a su izquierda.
      const flota = getComputedStyle(ficha.current).position === "absolute";
      setMedida({ w, h: lienzo.current.clientHeight, libre: flota ? ficha.current.offsetLeft : w });
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(lienzo.current);
    return () => observador.disconnect();
  }, []);

  const { w, h, libre } = medida;
  // 680 es el mismo corte que usa styles.css
  const vista = libre < w ? "ancho" : w < 680 ? "angosto" : "medio";
  const angosto = vista === "angosto";
  const { oeste, este, norte, sur } = ENCUADRES[vista];
  const s = Math.min(libre / (este - oeste), h / (sur - norte)); // píxeles por unidad
  const ox = (libre - (este - oeste) * s) / 2 - oeste * s;
  const oy = (h - (sur - norte) * s) / 2 - norte * s;
  const X = (x) => ox + x * s, Y = (y) => oy + y * s;
  const px = (n) => n / s; // grosor en píxeles dentro del grupo escalado

  // Retícula: un meridiano y un paralelo por cada minuto
  const meridianos = [], paralelos = [];
  for (let min = 10; min <= 24; min++) meridianos.push(X((-(68 + min / 60) - POSADA.lon) * GRADO_X));
  for (let min = 51; min <= 60; min++) paralelos.push(Y(-(10 + min / 60 - POSADA.lat) * GRADO_Y));

  const D = window.MAPA_DATOS;
  return (
    <div className="mapa">
      <div className="mapa-lienzo" ref={lienzo}>
        <svg viewBox={`0 0 ${w} ${h}`} role="img"
             aria-label="Mapa de Chichiriviche. La posada está en la orilla sureste del pueblo, a 4 minutos a pie del malecón. Cayo Muerto y Cayo Peraza quedan al este, Cayo Sal al norte, Punta Varadero al sureste y el Refugio de Cuare al suroeste.">
          <defs>
            <path id="mapa-tierra" d={D.tierra} />
            <path id="mapa-arrecifes" d={D.arrecifes} />
            <radialGradient id="mapa-mar" gradientUnits="userSpaceOnUse" cx={X(200)} cy={Y(0)} r={900 * s + 260}>
              <stop offset="0" className="mapa-mar-cerca" />
              <stop offset="1" className="mapa-mar-lejos" />
            </radialGradient>
            <pattern id="mapa-coral" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform={`scale(${px(1)})`}>
              <circle cx="1.6" cy="1.6" r="0.9" /><circle cx="5.1" cy="5.1" r="0.9" />
            </pattern>
            <marker id="mapa-flecha" viewBox="0 0 10 10" refX="5" refY="5" orient="auto"
                    markerUnits="userSpaceOnUse" markerWidth={px(9)} markerHeight={px(9)}>
              <path d="M1.5 1L8.5 5L1.5 9Z" />
            </marker>
          </defs>

          <rect width={w} height={h} fill="url(#mapa-mar)" />
          <g className="mapa-reticula">
            {meridianos.map((x) => <line key={x} x1={x} x2={x} y1="0" y2={h} />)}
            {paralelos.map((y) => <line key={y} x1="0" x2={w} y1={y} y2={y} />)}
          </g>

          <g transform={`translate(${ox} ${oy}) scale(${s})`} strokeLinejoin="round" strokeLinecap="round">
            {/* Bajos: franjas más claras hacia la orilla, cada una con su línea de profundidad */}
            {[78, 50, 27, 10].map((d, i) => (
              <g key={d} fill="none">
                <g className="mapa-isobata" strokeWidth={2 * d + px(1.6)}><use href="#mapa-tierra" /><use href="#mapa-arrecifes" /></g>
                <g className={`mapa-bajo-${i + 1}`} strokeWidth={2 * d}><use href="#mapa-tierra" /><use href="#mapa-arrecifes" /></g>
              </g>
            ))}
            <use href="#mapa-arrecifes" className="mapa-arrecife" />
            <use href="#mapa-arrecifes" fill="url(#mapa-coral)" className="mapa-arrecife-borde" strokeWidth={px(1)} strokeDasharray={`${px(2.5)} ${px(3)}`} />

            <use href="#mapa-tierra" className="mapa-tierra" />
            <path d={D.manglar} className="mapa-manglar" fillRule="evenodd" />
            <path d={D.lagunas} className="mapa-laguna" fillRule="evenodd" />
            <path d={D.playas} className="mapa-playa" />
            <path d={D.calles} className="mapa-calle" strokeWidth={px(angosto ? 0.8 : 1.2)} />
            <path d={D.avenida} className="mapa-calle" strokeWidth={px(angosto ? 1.8 : 2.6)} />
            <use href="#mapa-tierra" className="mapa-orilla" strokeWidth={px(1)} />
            <path d={D.muelles} className="mapa-muelle" strokeWidth={px(1.4)} />
            <path d={D.malecon} className="mapa-paseo" strokeWidth={px(angosto ? 2.5 : 3.5)} />

            {[...DESTINOS, CUARE].map((d) => (
              <path key={d.ruta} d={d.ruta} className="mapa-ruta" strokeWidth={px(2)} strokeDasharray={`${px(0.1)} ${px(5.5)}`} />
            ))}
            {DESTINOS.filter((d) => d.aPie).map((d) => (
              <g key={d.aPie} className="mapa-camino" strokeWidth={px(2.4)}>
                <path d={d.aPie} />
                {d.orilla.map((lado) => <path key={lado} d={lado} markerEnd="url(#mapa-flecha)" />)}
              </g>
            ))}
          </g>
          {DESTINOS.filter((d) => d.muelle).map((d) => (
            <circle key={d.nombre} cx={X(d.muelle[0])} cy={Y(d.muelle[1])} r="2.6" className="mapa-llegada" />
          ))}
          {[...DESTINOS, CUARE].map((d) => (
            <circle key={d.ruta} cx={X(d.llegada[0])} cy={Y(d.llegada[1])} r="3.6" className="mapa-llegada" />
          ))}

          {DESTINOS.map((d) => {
            const { x, y, dx = 0, dy = 0, ancla, partido } = angosto ? d.angosto : d.rotulo;
            return <Rotulo key={d.nombre} x={X(x) + dx} y={Y(y) + dy} ancla={ancla} dist={d.dist}
                           lineas={partido ? d.nombre.split(" ") : [d.nombre]} />;
          })}

          <Rotulo clase="mapa-nombre mapa-nombre-pie" x={X(553) + 9} y={Y(585) + 3} lineas={["a pie"]} />

          {angosto ? (
            <>
              <Rotulo clase="mapa-pueblo" x={X(-225)} y={Y(-345)} ancla="middle" lineas={["Chichiriviche"]} />
              <Rotulo clase="mapa-refugio" x={9} y={Y(446)} lineas={["Refugio", "de Cuare"]} />
              <Rotulo clase="mapa-caribe" x={X(640)} y={Y(-338)} ancla="middle" lineas={["Mar", "Caribe"]} salto={0.85} />
              <RosaVientos x={w - 25} y={38} escala={0.5} />
            </>
          ) : (
            <>
              <Rotulo clase="mapa-pueblo" x={X(-330)} y={Y(-440)} ancla="middle" lineas={["Chichiriviche"]} />
              <Rotulo clase="mapa-refugio" x={Math.max(X(-612), 74)} y={Y(-238)} ancla="middle" lineas={["Refugio de Fauna", "Silvestre de Cuare"]} />
              <Rotulo clase="mapa-golfete" x={Math.max(X(-670), 56)} y={Y(70)} ancla="middle" lineas={["Golfete", "de Cuare"]} salto={0.95} />
              <Rotulo clase="mapa-nombre mapa-nombre-menor" x={X(459) + 9} y={Y(56)} lineas={["Cayo Pelón"]} />
              {vista === "ancho"
                ? <Rotulo clase="mapa-caribe" x={(libre + w) / 2 - 14} y={h - 74} ancla="middle" lineas={["Mar Caribe"]} />
                : <Rotulo clase="mapa-caribe" x={Math.min(X(745), w - 108)} y={Y(-300)} ancla="middle" lineas={["Mar Caribe"]} />}
              {vista === "ancho"
                ? <RosaVientos x={libre - 74} y={84} />
                : <RosaVientos x={w - 56} y={64} />}
              <g transform={`translate(${w - 24 - KM * s} ${h - 24})`} className="mapa-escala">
                <path d={`M0-5V0H${KM * s}V-5`} />
                <text x={(KM * s) / 2} y="-9" textAnchor="middle">1 km</text>
              </g>
            </>
          )}
        </svg>

        <div className="mapa-pin" style={{ left: ox, top: oy }}>
          <span className="mapa-punto" />
          <div className="mapa-letrero mapa-letrero-posada">
            <ShipWheel size="1.25em" strokeWidth={2} />
            <span>Posada <b className="script">Bitácora</b></span>
          </div>
        </div>
        <div className="mapa-pin" style={{ left: X(48), top: Y(-86) }}>
          <div className="mapa-letrero mapa-letrero-malecon">
            <IconAncla />
            <span><b>Malecón</b> <small>a 4 min a pie</small></span>
          </div>
        </div>
      </div>

      <div className="mapa-credito">
        Distancias en línea recta · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>
      </div>

      <div className="mapa-ficha" ref={ficha}>
        <MapaMalecon />
        <div className="mapa-ficha-texto">
          <div className="mono mapa-coord">10°55′30″ N · 68°16′12″ O</div>
          <h3>A 4 minutos a&nbsp;pie del malecón</h3>
          <p>Calle Marina, sector Centro Sur, Chichiriviche 2061, estado Falcón.</p>
          <a className="btn btn-primary" href={GOOGLE_MAPS} target="_blank" rel="noopener">
            <IconPin /> Abrir en Google Maps
          </a>
        </div>
      </div>
    </div>
  );
};

Object.assign(window, { MapaUbicacion });
