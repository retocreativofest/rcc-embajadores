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
  { block: '115 - 120 min', activity: 'Cierre y Reporte / Sorteo', goal: 'Foto grupal y validación de asistencia (escaneo QR).' }
];

export const MONTHLY_CURRICULUM = {
  ene: {
    month: 'Enero',
    theme: 'Acrílicos y color expresivo',
    materials: 'Cartulina gruesa o papel para acrílico, 3 colores primarios + blanco y negro, 1 pincel plano mediano, vaso de agua y trapo.',
    sessions: [
      { code: 'S1', guided: 'Mezclar 3 secundarios limpios y 2 tonos quebrados; pintar 3 franjas horizontales de oscuro a claro.', challenge: 'Limón partido en 15 pinceladas: Pintar un «Limón partido» sobre un fondo contrastante aplicando máximo 15 pinceladas visibles sin detallar contornos finos.' },
      { code: 'S2', guided: 'Temperatura y complementarios: 1) mismo color, dos fondos; 2) pares complementarios; 3) luz cálida, sombra fría.', challenge: 'Paisaje en 2 colores sin rotar la hoja: Pintar un paisaje nocturno o atardecer usando solo un par de complementarios y blanco (sin negro), sin rotar ni mover la hoja durante los 20 minutos.' },
      { code: 'S3', guided: 'Color expresivo: misma ventana con planta pintada en versión calma (azules/verdes) y versión tensa (rojo/verde).', challenge: 'Autorretrato sin lavar el pincel: Pintar un autorretrato expresivo de cómo te sientes hoy usando máximo 3 colores y sin lavar el pincel ni una sola vez: cada mezcla ocurre directo sobre el papel.' }
    ]
  },
  feb: {
    month: 'Febrero',
    theme: 'Collage y composición',
    materials: 'Cartulina gruesa o papel para acrílico, revistas/papeles de colores/texturas, tijeras, pega en barra y colores.',
    sessions: [
      { code: 'S1', guided: 'Tríptico de equilibrio visual: recortar 9 formas geométricas u orgánicas y armar 3 composiciones en tarjetitas usando únicamente esos 9 recortes (simetría central, tensión diagonal y 70% fondo libre).', challenge: 'Rincón secreto en 3 recortes aprovechando el fondo para dar aire y lectura.' },
      { code: 'S2', guided: 'Jerarquía visual para portada: diseñar una portada con 3 niveles obligatorios de lectura (1.º protagonista dominante, 2.º título secundario y 3.º detalle de apoyo), probar 2 bocetos sin pegar (manda imagen vs. manda título) y validar con la «prueba de los 3 segundos» en mesa de revisión.', challenge: 'Afiche de festival imposible: cubrir casi todo el fondo con recortes y texturas (mínimo 8 piezas) y lograr que 1 solo protagonista y el título se lean al instante por contraste de tamaño, color o encuadre.' },
      { code: 'S3', guided: 'Diseño de 3 arcanos mayores (tarot simbólico) con símbolos y ritmo visual coherente.', challenge: 'Diseñar solo usando recortes un pastel que represente tu energía o estado de ánimo.' },
      { code: 'S4 (Integración)', guided: 'Encuentro de integración: Libro autobiográfico — diseñar la portada de tu libro autobiográfico integrando equilibrio visual, jerarquía clara en 3 niveles, espacio negativo intencional y un título rotulado o recortado a mano.', challenge: 'Cada participante presenta la portada de su libro autobiográfico frente al grupo (1–2 min), explicando qué elemento eligió como protagonista, cómo organizó la jerarquía visual y el espacio negativo, y qué cuenta esa composición sobre su historia.' }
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
      { code: 'S4 (Integración)', guided: 'Encuentro de integración: diseñar tu propia marca o firma ilustrada aplicando líneas guía, remates/sombras a 45° e integración letra-ícono.', challenge: 'Cada participante presenta su marca o firma ilustrada frente al grupo (1–2 min), explicando qué palabra e ícono eligió, cómo resolvió la estructura/grosor/sombra a 45° y cómo fusionó letra e ícono sin perder legibilidad.' }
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
      { code: 'S4 (Integración)', guided: 'Encuentro de integración: lámina doble de un objeto personal significativo — a un lado en trazo continuo gestual y al otro con volumen por tramas.', challenge: 'Cada participante presenta su lámina doble frente al grupo (1–2 min), explicando por qué eligió ese objeto, qué cambia entre la línea rápida y la trama construida, y qué decisiones de ritmo y dirección tomó.' }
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
      { code: 'S4 (Integración)', guided: 'Encuentro de integración: ilustrar una pieza natural o botánica compleja con escala tonal, degradados y ritmos de puntos sin contornos en tinta.', challenge: 'Cada participante presenta su pieza frente al grupo (1–2 min), explicando dónde aplicó mayor densidad de puntos, dónde dejó respirar el papel para construir la luz y qué ritmo usó para sugerir la textura.' }
    ]
  },
  jul: {
    month: 'Julio',
    theme: 'Acuarela y control del agua',
    materials: 'Papel de acuarela (mín. 200 g), pastillas o tubos básicos, pincel redondo mediano, 2 vasos de agua y servilleta.',
    sessions: [
      { code: 'S1', guided: '4 técnicas base en cuadrantes (plano, degradado, húmedo/húmedo, húmedo/seco) + forma botánica.', challenge: 'Medusa en húmedo con 2 colores expandiéndose sin retocar más de 3 veces.' },
      { code: 'S2', guided: 'Control de humedad y fusión cromática evitando encharcamientos.', challenge: 'Pez o coral dejando que dos colores se mezclen sobre la humedad del papel.' },
      { code: 'S3', guided: 'Veladuras y capas sobre seco respetando secado completo para ganar profundidad.', challenge: 'Hoja o rama en capas traslúcidas sucesivas de claro a oscuro.' },
      { code: 'S4 (Integración)', guided: 'Encuentro de integración: ilustración principal integrando fondo húmedo sobre húmedo, degradado controlado y detalles en veladuras sobre seco.', challenge: 'Cada participante presenta su acuarela frente al grupo (1–2 min), explicando el orden de capas y dónde reservó el blanco del papel, cómo gestionó los tiempos de secado y qué efecto espontáneo conservó.' }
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
      { code: 'S4 (Integración)', guided: 'Encuentro de integración: diseñar un personaje original propio desde línea de acción y bloques 3D con una postura emocional clara y silueta reconocible.', challenge: 'Cada participante presenta su personaje frente al grupo (1–2 min), explicando qué emoción buscaba transmitir, cómo usó hombros, torso y manos para contarla y qué proporción estilizada eligió para hacerlo reconocible.' }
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
      { code: 'S4 (Integración)', guided: 'Encuentro de integración: construir una escena íntima con iluminación lateral o focalizada diferenciando frontera de luz, sombra propia, proyectada y punto alto de luz.', challenge: 'Cada participante presenta su escena frente al grupo (1–2 min), explicando de dónde proviene la luz principal y qué atmósfera crea, cómo diferenció sombra propia/proyectada/punto alto y cómo jerarquizó los valores.' }
    ]
  },
  oct: {
    month: 'Octubre',
    theme: 'Narrativa visual, monstruos y fantasía',
    materials: 'Hojas blancas, lápiz, estilógrafo, marcadores de valores grises/negros.',
    sessions: [
      { code: 'S1', guided: '3 texturas orgánicas (corteza, escamas, humo/cristal) + hibridación animal.', challenge: 'Criatura de dos conceptos ("Llave + serpiente" o similar).' },
      { code: 'S2', guided: 'Diseño de objetos y reliquias fantásticas (amuleto, frasco, cerradura).', challenge: 'Objeto o reliquia de la criatura aplicando texturas del mes.' },
      { code: 'S3', guided: 'Entornos y espacios fantásticos en miniatura (primer plano, plano medio, fondo).', challenge: 'Hábitat de la criatura en 20 minutos con texturas orgánicas coherentes.' },
      { code: 'S4 (Integración)', guided: 'Encuentro de integración: lámina tipo página de guía ilustrada reuniendo tu criatura original, su reliquia mágica y un vistazo de su hábitat con texturas coherentes.', challenge: 'Cada participante presenta su página de guía frente al grupo (1–2 min), explicando cómo funciona su criatura y qué referencias reales usó, cómo se conecta con su reliquia y hábitat, y cómo organizó planos y texturas.' }
    ]
  },
  nov: {
    month: 'Noviembre',
    theme: 'Creación de portafolios y marketing',
    materials: 'Selecciones impresas o digitales en tablet/laptop, hojas de boceto, bolígrafo/marcador para notas rápidas.',
    sessions: [
      { code: 'S1', guided: 'Síntesis de identidad y propuesta de valor conectando lo que dibujas con lo que ofreces.', challenge: 'Tarjeta o bio de presentación en 20 minutos para redes o eventos.' },
      { code: 'S2', guided: 'Curaduría y ficha de 3 piezas del año (Problema, Solución visual, Resultado).', challenge: 'Ficha visual de proceso: Armar en 20 minutos una lámina comparativa de tu mejor pieza mostrando boceto o proceso, resultado final y su ficha de 3 líneas (encargo, solución y aprendizaje).' },
      { code: 'S3', guided: 'Estructura de presentación para clientes o redes en pocos segundos.', challenge: 'Lámina de venta o portafolio en 20 minutos con imagen, titular y CTA.' },
      { code: 'S4 (Integración)', guided: 'Encuentro de integración: armar tu mini-portafolio de presentación integrando propuesta de valor, tus 3 piezas curadas con ficha técnica y estructura para clientes/redes.', challenge: 'Cada participante presenta su mini-portafolio frente al grupo (1–2 min), explicando qué hace, cuál es su estilo y a quién le habla, por qué eligió esas 3 piezas y ese orden, y cuál es su llamado a la acción (CTA).' }
    ]
  }
};

// Compatibilidad con registros antiguos que usaban clave 'jun' antes de mover Acuarela a julio
Object.defineProperty(MONTHLY_CURRICULUM, 'jun', { value: MONTHLY_CURRICULUM.jul, enumerable: false });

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

export const ENCOUNTER_RESOURCES = {
    "mar-3":  {
                  "slides":  "https://drive.google.com/file/d/1E1WuR_pyQfOKBeeIIMmKkTkrAyzvvPbF/view",
                  "guide":  "https://drive.google.com/file/d/17VDpzExEar41ikGu7Co-1tTJg7r9sbOz/view"
              },
    "sep-3":  {
                  "slides":  "https://drive.google.com/file/d/1GZBnLrdffB6vxfUsNUGfCfcP84cgLGcf/view",
                  "guide":  "https://drive.google.com/file/d/1TKS3k3_whPGKe2TcUo2q5SaVxicxu5Vy/view"
              },
    "nov-3":  {
                  "slides":  "https://drive.google.com/file/d/1h-5ubK6TqiSAe-OhGacV56_Z_vyvFCDM/view",
                  "guide":  "https://drive.google.com/file/d/12cvoa0f-FrUEODuYifZLi4jLYYSt-zxW/view"
              },
    "jul-0":  {
                  "slides":  "https://drive.google.com/file/d/1VS-nBM0_LNQlXdsxYVCJC-sz-XAQip4J/view",
                  "guide":  "https://drive.google.com/file/d/1KNF-A6VIS39aYEk1lTKrQznDi8JyJEnu/view"
              },
    "abr-1":  {
                  "slides":  "https://drive.google.com/file/d/1jAbav2peKPLo8ySgOZvjhNk_HcQA9FXT/view",
                  "guide":  "https://drive.google.com/file/d/1RyplbqZKd-s6AYZt_9s3y-T4cfzxISID/view"
              },
    "oct-0":  {
                  "slides":  "https://drive.google.com/file/d/17aEvLqoJ1th27fH9xlHXRuqXOlQItbbk/view",
                  "guide":  "https://drive.google.com/file/d/1UVrW-Ld-juhaBHp2sieL_KKJKaA22uFt/view"
              },
    "jul-1":  {
                  "slides":  "https://drive.google.com/file/d/1AgeRw4ebMI7l62jNWoIM2TQ6oV4WB1Ov/view",
                  "guide":  "https://drive.google.com/file/d/1J1biHU9RVyUJWwGlf8sOyqJLLNRVqyCV/view"
              },
    "mar-1":  {
                  "slides":  "https://drive.google.com/file/d/1uYM7l2vF4aIziReUSSTODBCBlXt2P0jk/view",
                  "guide":  "https://drive.google.com/file/d/14ByEv9_QmxVwjjyHadw4vHpTPTTxJ_qq/view"
              },
    "feb-3":  {
                  "slides":  "https://drive.google.com/file/d/1gokmb2NWxIdXnJ0vlP-3rKxqX9CKymsp/view",
                  "guide":  "https://drive.google.com/file/d/1eISkcxJkrpvlldVC-cPraQn3OowUJ97T/view"
              },
    "ago-2":  {
                  "slides":  "https://drive.google.com/file/d/1vz2ILD8s3YrWxUseuAhipA3WxbRTloUC/view",
                  "guide":  "https://drive.google.com/file/d/1AMLOH07bNnKarFDH4nWZ1cROgiwUrW2o/view"
              },
    "oct-1":  {
                  "slides":  "https://drive.google.com/file/d/1WcR9v-dM_X8QhjwTpEZz66R1MMoU0KlF/view",
                  "guide":  "https://drive.google.com/file/d/179EjtyBK1Wgnm_M6qnKBlkw6NPPOiu0O/view"
              },
    "ago-1":  {
                  "slides":  "https://drive.google.com/file/d/16_sZuoKvKswRCFmfeRu9uvj7WhOKUtFD/view",
                  "guide":  "https://drive.google.com/file/d/1uZ3YNjzLQHIBUQWo6_AODfuVmHk_03d1/view"
              },
    "ene-1":  {
                  "slides":  "https://drive.google.com/file/d/1Ru-vr6OmxTnC8ytunDzbOe0_6pgwifSN/view",
                  "guide":  "https://drive.google.com/file/d/1PnYHn1twhSfTSMj5gGwz6l_9CMQLGbFV/view"
              },
    "nov-2":  {
                  "slides":  "https://drive.google.com/file/d/1RvUcGZH6yHkhPLMjDyHPtTsiljRE7Vlj/view",
                  "guide":  "https://drive.google.com/file/d/1S0YHRJnUA3Ss9u9Kb8f9wHNI3Ea3EFF0/view"
              },
    "mar-0":  {
                  "slides":  "https://drive.google.com/file/d/17MojrDBi2EG1s-OUZJDSxhw8_8x2QBll/view",
                  "guide":  "https://drive.google.com/file/d/1-Q9hujMBEPwQA9vvj8m6wXFtxYe7aHG2/view"
              },
    "jul-2":  {
                  "slides":  "https://drive.google.com/file/d/1F40thmRLC3uiC5-V2K5ackHQ_N65vZ0G/view",
                  "guide":  "https://drive.google.com/file/d/1EsUi8nuO60yJecBbhdeOTm4AM1tZYVgn/view"
              },
    "abr-2":  {
                  "slides":  "https://drive.google.com/file/d/1aPHB9bsUPQlj6y8vNDGw6HaGHuKdwO2h/view",
                  "guide":  "https://drive.google.com/file/d/17y5iwK4XFlLFMm1bQRxhFAb4KFNOrmip/view"
              },
    "may-0":  {
                  "slides":  "https://drive.google.com/file/d/16Fzpgclvl6fipRAQ3QAt74vDuXUTApdx/view",
                  "guide":  "https://drive.google.com/file/d/1vslnKKXvdmGN5RGEEhe5Dep4ckTTkm5j/view"
              },
    "oct-3":  {
                  "slides":  "https://drive.google.com/file/d/1Vxyz5uJNniU7M0goEU_-_ShgLfDB8B2l/view",
                  "guide":  "https://drive.google.com/file/d/1IHLECbneYLIK8dy2o4EiLjsN0QWOaFBk/view"
              },
    "mar-2":  {
                  "slides":  "https://drive.google.com/file/d/1H1FWJZlNPgh2bKHLKiZqfhS9TS7OV5uu/view",
                  "guide":  "https://drive.google.com/file/d/1fhyVs04rw2WfXWTKJyePAg_V0jsCUKYC/view"
              },
    "may-1":  {
                  "slides":  "https://drive.google.com/file/d/14C0B2aGBBd5dfQSoYzeTDlMvR8Fh1AZr/view",
                  "guide":  "https://drive.google.com/file/d/1mpGQXDRaUOmc9WtBpCqe04RlYPTjhtB8/view"
              },
    "ago-0":  {
                  "slides":  "https://drive.google.com/file/d/1HbjBXSa0BsdGSR4CeJ3Xg-0h5upmgSFd/view",
                  "guide":  "https://drive.google.com/file/d/1tgzgK_oS8vT258G0-wMXpVimVlIL2Z_Z/view"
              },
    "ene-0":  {
                  "slides":  "https://drive.google.com/file/d/17Xy1XOh768GSmiczuhNhYXzbKHS2cm2G/view",
                  "guide":  "https://drive.google.com/file/d/1aLMZeT7vg1B7ZlSP7XGnEE-tbxkUXpIL/view"
              },
    "sep-1":  {
                  "slides":  "https://drive.google.com/file/d/1hC_go9Oko--1WlbW2JfMnQ7y-j_sg6Z0/view",
                  "guide":  "https://drive.google.com/file/d/1m8mCbiLxsIXnk4Tc57pP9KvURCTgg_Wb/view"
              },
    "feb-2":  {
                  "slides":  "https://drive.google.com/file/d/1afJ87ZtSbSWYlm3dy4EAWDnhj5qRgvvK/view",
                  "guide":  "https://drive.google.com/file/d/1O9B1sBb7EaXX3BxJDwEbky5evC7kT2zp/view"
              },
    "feb-0":  {
                  "slides":  "https://drive.google.com/file/d/1yPxR0CD3v-wyXxihYSODeyC7Gr2qfuNK/view",
                  "guide":  "https://drive.google.com/file/d/1T4uV46npAOSvbUEdKm0_BC9Z-qLdlF0S/view"
              },
    "sep-0":  {
                  "slides":  "https://drive.google.com/file/d/1G9zNtCcurh8GANFiDAKP-4dghgN9Ygmd/view",
                  "guide":  "https://drive.google.com/file/d/1d-5GtrupnxqOc-4F1sQj7bbO73SQpa8d/view"
              },
    "feb-1":  {
                  "slides":  "https://drive.google.com/file/d/1ocMoImbApEWX9pgncg3UJUil2G8jY2NG/view",
                  "guide":  "https://drive.google.com/file/d/1Qz5YN0urIYSEpaIJ-GBPVxz17vNiYDTI/view"
              },
    "may-3":  {
                  "slides":  "https://drive.google.com/file/d/1CS-5Aa9ZZdra6ee53prLvkpWPPnKBVP9/view",
                  "guide":  "https://drive.google.com/file/d/19PaXShSPOkdT1MnVyMPJp36mTQIxCcgJ/view"
              },
    "sep-2":  {
                  "slides":  "https://drive.google.com/file/d/1qmyJi8SMA9gZxq4EN9LnA8C6A8yEyxYt/view",
                  "guide":  "https://drive.google.com/file/d/1PWP39zPifcJcl6E1qPKiX0FnAjMh9dhO/view"
              },
    "ene-2":  {
                  "slides":  "https://drive.google.com/file/d/1zEI7_WQX7aoCtmEYtWm0ICNtOZETvpnQ/view",
                  "guide":  "https://drive.google.com/file/d/1FLpiyBHbrZWrKjwtg2ayTB-Lv_r_g5zf/view"
              },
    "nov-1":  {
                  "slides":  "https://drive.google.com/file/d/1KLQPTUsbyuuwmQYHAW_2VdpeZKXHcfxA/view",
                  "guide":  "https://drive.google.com/file/d/1_aBFOlhKWF31AfaOvQO_N5nICbO5tRw5/view"
              },
    "abr-0":  {
                  "slides":  "https://drive.google.com/file/d/1DkwQvHlipplaOhOwSMBh2KS4OMNy5A0n/view",
                  "guide":  "https://drive.google.com/file/d/1dKPP025OKnRsIfe6GjOZgWi4gyi3ENVx/view"
              },
    "abr-3":  {
                  "slides":  "https://drive.google.com/file/d/1b1m0QmUTBs67NKXblszoOzAsFbQkAIgn/view",
                  "guide":  "https://drive.google.com/file/d/1_iDYnhOVH-GgapbRd5JH12bznJl869d8/view"
              },
    "jul-3":  {
                  "slides":  "https://drive.google.com/file/d/1dx3U27BqfHfvSeELAYyUClzJAoyJA_72/view",
                  "guide":  "https://drive.google.com/file/d/1d59rnMmgpySmiax0p5ysBd41tOCf8Jht/view"
              },
    "oct-2":  {
                  "slides":  "https://drive.google.com/file/d/1f9OJG7Lszz2bjKMeu1uNCWImatkYGBak/view",
                  "guide":  "https://drive.google.com/file/d/1hPXucCYTFk9M4dc8E-j1Q7WbHVl-vWaA/view"
              },
    "may-2":  {
                  "slides":  "https://drive.google.com/file/d/1_XJVRWu6zKxfOIw3bJed-zmHOwdDLfCt/view",
                  "guide":  "https://drive.google.com/file/d/148AFdn-XOxIg-ALpAujWYbaqlz3XmVnA/view"
              },
    "ago-3":  {
                  "slides":  "https://drive.google.com/file/d/1V5baKy91vJuwWVz5COVRORZ9pzvZAZVl/view",
                  "guide":  "https://drive.google.com/file/d/1SBSOVefxZfFcABOFVQg8Oxy_JJkkNX58/view"
              },
    "nov-0":  {
                  "slides":  "https://drive.google.com/file/d/1lgNIoC5MWs-yz5Qe2yvTQHQmHv9cq_sG/view",
                  "guide":  "https://drive.google.com/file/d/1j19nVFh35AehmdcWfzOmTcZs3CF1V0o-/view"
              }
};

export function getEncounterResources(monthKey, sessionIndex = 0) {
  const mk = monthKey === 'jun' ? 'jul' : (monthKey || 'ene');
  const idx = Number(sessionIndex) || 0;
  return ENCOUNTER_RESOURCES[`${mk}-${idx}`] || null;
}