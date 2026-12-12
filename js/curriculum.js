export const OFFICIAL_REGIONS = [
  {
    id: 'fucsia',
    name: 'Fucsia',
    label: 'Región Fucsia',
    states: 'Caracas, La Guaira y Miranda',
    hex: '#F0479B',
    textColor: '#FFFFFF'
  },
  {
    id: 'naranja',
    name: 'Naranja',
    label: 'Región Naranja',
    states: 'Guárico, Cojedes, Portuguesa, Barinas, Yaracuy, Carabobo y Aragua',
    hex: '#F97316',
    textColor: '#FFFFFF'
  },
  {
    id: 'amarilla',
    name: 'Amarilla',
    label: 'Región Amarilla',
    states: 'Zulia, Falcón y Lara',
    hex: '#FFD60A',
    textColor: '#0B0B0F'
  },
  {
    id: 'verde',
    name: 'Verde',
    label: 'Región Verde',
    states: 'Apure, Amazonas, Bolívar y Delta Amacuro',
    hex: '#22C55E',
    textColor: '#FFFFFF'
  },
  {
    id: 'azul',
    name: 'Azul',
    label: 'Región Azul',
    states: 'Anzoátegui, Nueva Esparta, Sucre y Monagas',
    hex: '#3B82F6',
    textColor: '#FFFFFF'
  },
  {
    id: 'morada',
    name: 'Morada',
    label: 'Región Morada',
    states: 'Mérida, Táchira y Trujillo',
    hex: '#AA57F7',
    textColor: '#FFFFFF'
  }
];

export const ENCOUNTER_STRUCTURE_120 = [
  { block: '00 - 15 min', activity: 'Bienvenida', goal: 'Presentación del grupo, conexión con el reto semanal activo en la App, entrega de guías impresas y reglas.' },
  { block: '15 - 55 min', activity: 'Práctica Guiada', goal: 'Ejercicio técnico sobre el reto del mes trabajando sobre la guía impresa.' },
  { block: '55 - 95 min', activity: 'Mesa de revisión', goal: 'Retroalimentación constructiva sobre el dibujo y mejora del portafolio.' },
  { block: '95 - 115 min', activity: 'Reto contrarreloj', goal: 'Dinámica cronometrada de 20 minutos aplicando el reto de la semana.' },
  { block: '110 - 120 min', activity: 'Cierre y Reporte / Sorteo', goal: 'Foto grupal y validación de asistencia (escaneo QR).' }
];

export const MONTHLY_CURRICULUM = {
  ene: {
    month: 'Enero',
    theme: 'Acrílicos y color expresivo',
    materials: 'Cartulina gruesa o papel para acrílico, 3 colores primarios + blanco y negro, 1 pincel plano mediano, vaso de agua y trapo.',
    sessions: [
      { code: 'S1', guided: 'Mezclar 3 secundarios limpios y 2 tonos quebrados; pintar 3 franjas horizontales de oscuro a claro.', challenge: 'Bodegón en 15 pinceladas: Pintar un "Limón partido" sobre fondo contrastante.' },
      { code: 'S2', guided: 'Temperatura y complementarios: 1) mismo color, dos fondos; 2) pares complementarios; 3) luz cálida, sombra fría.', challenge: 'Bodegón en 15 pinceladas: Pintar un "Limón partido" sin detallar contornos finos.' },
      { code: 'S3', guided: 'Color expresivo: misma ventana con planta pintada en versión calma (azules/verdes) y versión tensa (rojo/verde).', challenge: 'Bodegón en 15 pinceladas: Pintar un "Limón partido" aplicando máximo 15 pinceladas.' }
    ]
  },
  feb: {
    month: 'Febrero',
    theme: 'Collage y composición',
    materials: 'Cartulina gruesa o papel para acrílico, revistas/papeles de colores/texturas, tijeras, pega en barra y colores.',
    sessions: [
      { code: 'S1', guided: 'Tríptico de equilibrio visual: 9 formas en 3 micro-composiciones (simetría, tensión diagonal y 70% fondo libre).', challenge: 'Rincón secreto en 3 recortes aprovechando el fondo para dar aire y lectura.' },
      { code: 'S2', guided: 'Jerarquía visual para portada: organizar formas, texturas y títulos en borrador antes de pegar.', challenge: 'Portada de libro imaginario ("El recetario mágico") con 3 recortes y 1 título corto.' },
      { code: 'S3', guided: 'Diseño de 3 arcanos mayores (tarot simbólico) con símbolos y ritmo visual coherente.', challenge: 'Diseñar solo usando recortes un pastel que represente tu energía o estado de ánimo.' },
      { code: 'S4', guided: 'Coherencia de serie y contraportada enlazando las piezas del mes.', challenge: 'Armar en 20 minutos la contraportada o página final de cierre.' }
    ]
  },
  mar: {
    month: 'Marzo',
    theme: 'Lettering y tipografía ilustrada',
    materials: 'Hoja cuadriculada o con pautas, lápiz, regla, marcador punta cónica o pincel, marcador fino negro.',
    sessions: [
      { code: 'S1', guided: 'Estructura y esqueleto en líneas guía (línea base, altura x y ascendente) con la palabra "ARTE".', challenge: 'Palabra en expansión ("IMPULSO"): letras que crecen o se proyectan hacia afuera.' },
      { code: 'S2', guided: 'Engrosamiento de trazos descendentes, remates o bloques y sombra paralela a 45°.', challenge: 'Dibujar la palabra "EXPLOSIÓN" deformando su estructura para encarnar su significado.' },
      { code: 'S3', guided: 'Integración de letra e ícono sin que parezca pegote aislado (logotipos de marca).', challenge: 'Palabra + ícono integrado dentro de las letras. Ejemplo: "Espacio Creativo".' },
      { code: 'S4', guided: 'Combinación de dos estilos tipográficos distintos cuidando jerarquía y legibilidad.', challenge: 'Frase corta con contrastes tipográficos y sombra coherente en 20 min (ej. "MUCHO ARTE").' }
    ]
  },
  abr: {
    month: 'Abril',
    theme: 'Tinta y línea gestual',
    materials: 'Hoja cuadriculada o con pautas, lápiz, regla, marcador punta cónica o pincel, marcador fino negro.',
    sessions: [
      { code: 'S1', guided: 'Líneas paralelas, curvas y ondas alternando trazo fino/grueso y 3 objetos cotidianos en 3 versiones.', challenge: 'Gesto sin levantar el trazo (máx. 2 levantadas del lápiz o marcador).' },
      { code: 'S2', guided: 'Velocidad y ritmo en trazo continuo variando la mano sin borrar.', challenge: 'Trazo continuo orgánico (planta, rama o enredadera) modulando el ritmo.' },
      { code: 'S3', guided: 'Tramas paralelas y cruzadas para sugerir curvatura y sombra sin rellenos sólidos.', challenge: 'Volumen solo con líneas (tetera, casco o bota) sin rellenos sólidos.' },
      { code: 'S4', guided: 'Líneas de acción rápidas y bocetos de postura para captar impulso y peso.', challenge: 'Movimiento en secuencia (salto, giro o caída) con trazos ágiles.' },
      { code: 'S5', guided: 'Precisión y economía de línea para resolver detalles pequeños sin repasar.', challenge: 'Duelo de precisión en 1 solo trazo (llave, cámara o reloj) sin borrador.' }
    ]
  },
  may: {
    month: 'Mayo',
    theme: 'Puntillismo y ritmo visual',
    materials: 'Hoja blanca media carta, marcador fino negro (0.3–0.5 mm), lápiz HB para boceto suave.',
    sessions: [
      { code: 'S1', guided: 'Trazar 5 cuadros de 4x4 cm con densidad creciente de puntos y aplicar en esfera o cilindro.', challenge: 'Copa sin contornos de tinta: volumen solo con puntos sobre boceto borrable.' },
      { code: 'S2', guided: 'Degradado suave de puntos de claro a oscuro sin cortes bruscos.', challenge: 'Fruta o piedra solo con densidad de puntos, sin líneas de contorno.' },
      { code: 'S3', guided: 'Ritmos y patrones con puntos (hileras, racimos, dispersiones) para texturas.', challenge: 'Textura natural en puntos (concha, piña o panal) sin bordes duros.' },
      { code: 'S4', guided: 'Planificación de zonas de luz, sombra y textura en boceto suave.', challenge: 'Objeto compuesto en puntillismo (lámpara, florero o tetera).' }
    ]
  },
  jun: {
    month: 'Jun-lio',
    theme: 'Acuarela y control del agua',
    materials: 'Papel de acuarela (mín. 200 g), pastillas o tubos básicos, pincel redondo mediano, 2 vasos de agua y servilleta.',
    sessions: [
      { code: 'S1', guided: '4 técnicas base en cuadrantes (plano, degradado, húmedo/húmedo, húmedo/seco) + forma botánica.', challenge: 'Medusa en húmedo con 2 colores expandiéndose sin retocar más de 3 veces.' },
      { code: 'S2', guided: 'Control de humedad y fusión cromática evitando encharcamientos.', challenge: 'Pez o coral dejando que dos colores se mezclen sobre la humedad del papel.' },
      { code: 'S3', guided: 'Veladuras y capas sobre seco respetando secado completo para ganar profundidad.', challenge: 'Hoja o rama en capas traslúcidas sucesivas de claro a oscuro.' },
      { code: 'S4', guided: 'Degradados atmosféricos y lavados amplios para cielos o brumas.', challenge: 'Cielo o neblina en 20 minutos con agua abundante y degradados suaves.' },
      { code: 'S5', guided: 'Planificación de capas en escena (qué va en fondo húmedo y qué va definido al final).', challenge: 'Escena acuática o atmosférica completa combinando fondo fluido y elemento principal.' }
    ]
  },
  ago: {
    month: 'Agosto',
    theme: 'Anatomía expresiva y proporción estilizada',
    materials: 'Hojas blancas, lápiz rojo/azul de boceto, grafito 2B.',
    sessions: [
      { code: 'S1', guided: 'Maniquí de cajas, cilindros y 6 líneas de acción en 3 poses (de pie, sentado, movimiento).', challenge: 'Vigilante de edificio por silueta en negro sólido y detalles internos.' },
      { code: 'S2', guided: 'Línea de acción, inclinación del torso y centro de gravedad en poses dinámicas.', challenge: 'Personaje en pose de impacto (saltando, empujando o esquivando).' },
      { code: 'S3', guided: 'Expresión corporal y lenguaje de hombros, cuello, torso y manos.', challenge: 'Postura con emoción clara (cansado, alerta o sorprendido).' },
      { code: 'S4', guided: 'Contraste de proporciones y estilización para diferenciar arquetipos.', challenge: 'Dúo contrastante en silueta y pose (uno ágil y otro pesado).' }
    ]
  },
  sep: {
    month: 'Septiembre',
    theme: 'Luz, sombra y claroscuro',
    materials: 'Papel de tono medio (gris o kraft), papel blanco, lápiz 4B/6B o carboncillo, lápiz blanco o borrador moldeable.',
    sessions: [
      { code: 'S1', guided: 'Mapeo de 3 valores tonales en cubo y cilindro con luz arriba-izquierda.', challenge: 'Rostro frente a una pantalla dejando al menos 70% en sombra.' },
      { code: 'S2', guided: 'Caída de la luz alrededor de un foco cercano a medida que se aleja.', challenge: 'Escena con luz cálida focalizada (vela, lámpara o linterna) en la oscuridad.' },
      { code: 'S3', guided: 'Luz lateral diferenciando sombra propia sobre el objeto y sombra proyectada.', challenge: 'Bodegón con luz lateral marcada definiendo sombra propia, proyectada y luces.' },
      { code: 'S4', guided: 'Contraluz y bordes iluminados sin perder lectura de la figura.', challenge: 'Contraluz dramático manteniendo el frente en sombra controlada.' }
    ]
  },
  oct: {
    month: 'Octubre',
    theme: 'Monstruos y fantasía',
    materials: 'Hojas blancas, lápiz, estilógrafo, marcadores de valores grises/negros.',
    sessions: [
      { code: 'S1', guided: '3 texturas orgánicas (corteza, escamas, humo/cristal) + hibridación animal.', challenge: 'Criatura de dos conceptos ("Llave + serpiente" o similar).' },
      { code: 'S2', guided: 'Diseño de objetos y reliquias fantásticas (amuleto, frasco, cerradura).', challenge: 'Objeto o reliquia de la criatura aplicando texturas del mes.' },
      { code: 'S3', guided: 'Entornos y espacios fantásticos en miniatura (primer plano, plano medio, fondo).', challenge: 'Hábitat de la criatura en 20 minutos con texturas orgánicas coherentes.' },
      { code: 'S4', guided: 'Variaciones anatómicas y criaturas híbridas con siluetas reconocibles.', challenge: 'Dibuja a la familia de tu criatura (papá, mamá, hermana, hermano).' },
      { code: 'S5', guided: 'Composición narrativa reuniendo criatura, objeto/hábitat y punto focal.', challenge: 'Escena fantástica de cierre en 20 minutos lista para portafolio.' }
    ]
  },
  nov: {
    month: 'Noviembre',
    theme: 'Creación de portafolios y marketing',
    materials: 'Selecciones impresas o digitales en tablet/laptop, hojas de boceto, bolígrafo/marcador para notas rápidas.',
    sessions: [
      { code: 'S1', guided: 'Síntesis de identidad y propuesta de valor conectando lo que dibujas con lo que ofreces.', challenge: 'Tarjeta o bio de presentación en 20 minutos para redes o eventos.' },
      { code: 'S2', guided: 'Curaduría y ficha de 3 piezas del año (Problema, Solución visual, Resultado).', challenge: 'Lámina de pieza destacada en 20 min con 1 imagen, 1 titular y 1 CTA.' },
      { code: 'S3', guided: 'Estructura de presentación para clientes o redes en pocos segundos.', challenge: 'Lámina de venta o portafolio en 20 minutos con imagen, titular y CTA.' }
    ]
  }
};

export function getRegionById(regionId) {
  return OFFICIAL_REGIONS.find((r) => r.id === regionId) || OFFICIAL_REGIONS[0];
}

export function buildSedeName(regionId, adjective) {
  const region = getRegionById(regionId);
  const cleanAdj = String(adjective || '').trim();
  return cleanAdj ? `${region.name} ${cleanAdj}` : region.name;
}

export function slugifySede(sedeName) {
  return String(sedeName || 'sede')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'sede';
}

export const LOCATION_CATALOG = {
  fucsia: {
    'Caracas': ['El Paraíso', 'Chacao', 'Altamira', 'Las Mercedes', 'Sabana Grande', 'La Candelaria', 'El Hatillo', 'Baruta', 'Bello Monte', 'Los Palos Grandes'],
    'La Guaira': ['Macuto', 'Caraballeda', 'Maiquetía', 'Catia La Mar'],
    'Los Teques / Miranda': ['Los Teques', 'San Antonio de los Altos', 'Guarenas', 'Guatire']
  },
  naranja: {
    'Valencia': ['Prebo', 'El Viñedo', 'Trigaleña', 'Naguanagua', 'San Diego'],
    'Maracay': ['Las Delicias', 'La Soledad', 'El Limón', 'Base Aragua'],
    'San Juan / San Felipe / Acarigua': ['San Juan de los Morros', 'San Felipe', 'Acarigua', 'Barinas Centro']
  },
  amarilla: {
    'Maracaibo': ['Bella Vista', '5 de Julio', 'Tierra Negra', 'La Lago', 'Delicias'],
    'Barquisimeto': ['Nueva Segovia (Este)', 'El Cardenalito', 'Centro', 'Cabudare'],
    'Coro / Punto Fijo': ['Puerta Maraven', 'Centro de Coro', 'Comunidad Cardón']
  },
  verde: {
    'Puerto Ordaz': ['Alta Vista', 'Villa Brasil', 'Chilemex', 'Unare'],
    'Ciudad Bolívar': ['Paseo Orinoco', 'Vista Hermosa'],
    'San Fernando / Tucupita / Pto. Ayacucho': ['Centro San Fernando', 'Centro Tucupita', 'Centro Puerto Ayacucho']
  },
  azul: {
    'Lechería / Barcelona': ['Lechería', 'El Morro', 'Nueva Barcelona', 'Puerto La Cruz'],
    'Porlamar / Pampatar': ['Pampatar', 'Costa Azul', 'Playa El Ángel', 'Juan Griego'],
    'Maturín / Cumaná': ['Tipuro', 'Las Avenidas', 'Centro Cumaná']
  },
  morada: {
    'Mérida': ['La Parroquia', 'Los Próceres', 'El Llano', 'Las Américas'],
    'San Cristóbal': ['Barrio Obrero', 'Pueblo Nuevo', 'La Concordia'],
    'Valera / Trujillo': ['Plata I', 'Las Acacias', 'Centro Trujillo']
  }
};

export const VENEZUELA_BANKS = [
  '0102 - Banco de Venezuela',
  '0134 - Banesco',
  '0105 - Mercantil',
  '0108 - Provincial',
  '0191 - BNC',
  '0172 - Bancamiga',
  '0114 - Bancaribe',
  '0115 - Exterior',
  '0163 - Banco del Tesoro',
  '0175 - Bicentenario'
];
