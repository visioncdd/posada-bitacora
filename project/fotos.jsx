/* Fotos en WebP con varios tamaños. compilar/compilar.mjs crea los archivos y rellena __FOTOS__. */
const FOTOS = __FOTOS__;

// `nombre` es el del original en fotos/, sin .jpg. `sizes` dice cuánto ocupa la foto en pantalla.
const Foto = ({ nombre, alt, sizes, prioridad = false, style }) => {
  const { v, w, h, anchos } = FOTOS[nombre];
  const url = (a) => `fotos/web/${nombre}-${v}-${a}.webp`;
  return (
    <img {...(prioridad ? { fetchpriority: "high" } : { loading: "lazy", decoding: "async" })}
         sizes={sizes} srcSet={anchos.map((a) => `${url(a)} ${a}w`).join(", ")}
         src={url(anchos.includes(800) ? 800 : anchos[anchos.length - 1])} width={w} height={h} alt={alt}
         style={{ width: "100%", height: "100%", objectFit: "cover", ...style }} />
  );
};
