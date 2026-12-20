// Las 5 habitaciones de la posada, tomadas de la web (project/data.jsx).
// Se cargan solas en la base de datos la primera vez que arranca el servidor.
export const HABITACIONES_INICIALES = [
  { _id: 'sextuple', nombre: 'Habitación Séxtuple', capacidad: 6, camas: '2 matrimoniales + 2 individuales aéreas', notas: 'Baño privado · Aire acondicionado', activa: true, orden: 1 },
  { _id: 'quintuple', nombre: 'Habitación Quíntuple', capacidad: 5, camas: '1 matrimonial + 1 individual + 1 litera', notas: 'Baño privado · Aire acondicionado', activa: true, orden: 2 },
  { _id: 'cuadruple', nombre: 'Habitación Cuádruple', capacidad: 4, camas: '2 matrimoniales', notas: 'Baño privado externo · Aire acondicionado', activa: true, orden: 3 },
  { _id: 'triple', nombre: 'Habitación Triple', capacidad: 3, camas: '1 matrimonial + 1 individual', notas: 'Baño privado · Aire acondicionado', activa: true, orden: 4 },
  { _id: 'matrimonial', nombre: 'Habitación Matrimonial', capacidad: 2, camas: '1 cama matrimonial', notas: 'Baño privado · Nevera ejecutiva', activa: true, orden: 5 },
];
