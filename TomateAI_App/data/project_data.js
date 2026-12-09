// Datos verificados del Proyecto Tomate Grupo 4 (UTMACH · Laboro Tomato)
// Autocontenidos para ejecución independiente sin acceso a las carpetas originales del proyecto.

window.PROJECT_DATA = {
  meta: {
    titulo: "TomateAI · Segmentación y Mapa de Madurez",
    proyecto: "Proyecto Tomate Grupo 4 · UTMACH",
    asignatura: "Procesamiento Digital de Imágenes / Ingeniería Agropecuaria",
    dataset: "Laboro Tomato (CC BY-NC-SA 4.0)",
    resolucionEntrada: 640,
    rellenoLetterbox: 114,
    clasesTotales: 7,
    clasesFruto: 6,
    umbralConfDefault: 0.25,
    umbralNmsDefault: 0.70,
    maxDet: 300
  },

  clases: [
    { id: 0, code: "fondo", nombre: "Fondo", grupo: "Fondo", madurez: "Fondo", color: "#334155", rgb: [51, 65, 85] },
    { id: 1, code: "b_green", nombre: "Grande verde", grupo: "Grande", madurez: "Verde", color: "#22c55e", rgb: [34, 197, 94] },
    { id: 2, code: "b_half_ripened", nombre: "Grande semimaduro", grupo: "Grande", madurez: "Semimaduro", color: "#f59e0b", rgb: [245, 158, 11] },
    { id: 3, code: "b_fully_ripened", nombre: "Grande maduro", grupo: "Grande", madurez: "Maduro", color: "#ef4444", rgb: [239, 68, 68] },
    { id: 4, code: "l_green", nombre: "Cherry verde", grupo: "Cherry", madurez: "Verde", color: "#10b981", rgb: [16, 185, 129] },
    { id: 5, code: "l_half_ripened", nombre: "Cherry semimaduro", grupo: "Cherry", madurez: "Semimaduro", color: "#fb923c", rgb: [251, 146, 60] },
    { id: 6, code: "l_fully_ripened", nombre: "Cherry maduro", grupo: "Cherry", madurez: "Maduro", color: "#dc2626", rgb: [220, 38, 38] }
  ],

  madurezEtapas: [
    { id: 1, nombre: "Verde", color: "#22c55e", desc: "Fruto inmaduro. Mantener en planta y continuar monitoreo fisiológico." },
    { id: 2, nombre: "Semimaduro", color: "#f59e0b", desc: "En transición (pintón). Programar próxima revisión o cosecha para transporte largo." },
    { id: 3, nombre: "Maduro", color: "#ef4444", desc: "Madurez visual óptima de consumo/comercialización inmediata." }
  ],

  eda: {
    particiones: [
      { particion: "Train (entrenamiento)", imagenes: 514, anotaciones: 6205, porcentajeImg: 63.9 },
      { particion: "Val (validación)", imagenes: 129, anotaciones: 1576, porcentajeImg: 16.0 },
      { particion: "Test (evaluación final)", imagenes: 161, anotaciones: 1996, porcentajeImg: 20.0 }
    ],
    totales: { imagenes: 804, anotaciones: 9777, duplicadosTrainTest: 0, exifCorregidos: 305 },
    clasesTrainVal: [
      { code: "l_green", nombre: "Cherry verde", madurez: "Verde", tipo: "Cherry", anotaciones: 3667, areaMediana: 0.00565, vertices: 14 },
      { code: "b_green", nombre: "Grande verde", madurez: "Verde", tipo: "Grande", anotaciones: 1467, areaMediana: 0.01176, vertices: 18 },
      { code: "l_fully_ripened", nombre: "Cherry maduro", madurez: "Maduro", tipo: "Cherry", anotaciones: 982, areaMediana: 0.01047, vertices: 15 },
      { code: "l_half_ripened", nombre: "Cherry semimaduro", madurez: "Semimaduro", tipo: "Cherry", anotaciones: 797, areaMediana: 0.00819, vertices: 15 },
      { code: "b_half_ripened", nombre: "Grande semimaduro", madurez: "Semimaduro", tipo: "Grande", anotaciones: 520, areaMediana: 0.01329, vertices: 19 },
      { code: "b_fully_ripened", nombre: "Grande maduro", madurez: "Maduro", tipo: "Grande", anotaciones: 348, areaMediana: 0.01830, vertices: 21 }
    ],
    incidenciasOriginales: [
      { detalle: "Imágenes con orientación EXIF ≠ 1 (corregidas con exif_transpose)", train: 235, test: 70 },
      { detalle: "Polígonos/BBox originalmente fuera de JPEG sin rotar", train: 533, test: 160 }
    ]
  },

  modelos: [
    {
      nombre: "YOLO11n-seg",
      tipo: "Instancias proyectadas a semántica",
      enApp: true,
      parametros: 2843778,
      preentrenado: true,
      epocas: 50,
      tiempoTrainSeg: 951.36,
      miou6: 0.746792,
      dice6: 0.852480,
      miou7: 0.780788,
      precisionMacro: 0.849493,
      recallMacro: 0.862506,
      accuracyValidos: 0.978179,
      ic95Inf: 0.699919,
      ic95Sup: 0.790617,
      latenciaMedianaMs: 380.10,
      latenciaMediaMs: 431.14,
      latenciaP95Ms: 684.74,
      fpsCpu: 2.63,
      resumen: "Ganador estadístico en todas las métricas. Detecta y segmenta frutos individuales con pesos COCO preentrenados."
    },
    {
      nombre: "DeepLabV3",
      tipo: "Semántica (MobileNetV3-Large + ASPP)",
      enApp: false,
      parametros: 11021879,
      preentrenado: false,
      epocas: 50,
      tiempoTrainSeg: 1260.65,
      miou6: 0.611722,
      dice6: 0.757053,
      miou7: 0.662243,
      precisionMacro: 0.743793,
      recallMacro: 0.777632,
      accuracyValidos: 0.956549,
      ic95Inf: 0.566334,
      ic95Sup: 0.654997,
      latenciaMedianaMs: 848.34,
      latenciaMediaMs: 980.54,
      latenciaP95Ms: 1395.10,
      fpsCpu: 1.18,
      resumen: "Segundo lugar. Convoluciones dilatadas ASPP + GroupNorm(32) entrenado desde cero. Sus métricas oficiales están integradas en el comparador."
    },
    {
      nombre: "U-Net",
      tipo: "Semántica ligera desde cero (base=16)",
      enApp: true,
      parametros: 1942679,
      preentrenado: false,
      epocas: 50,
      tiempoTrainSeg: 1755.85,
      miou6: 0.488407,
      dice6: 0.653697,
      miou7: 0.556075,
      precisionMacro: 0.632385,
      recallMacro: 0.691447,
      accuracyValidos: 0.942564,
      ic95Inf: 0.449901,
      ic95Sup: 0.521260,
      latenciaMedianaMs: 1276.09,
      latenciaMediaMs: 1416.72,
      latenciaP95Ms: 1842.71,
      fpsCpu: 0.78,
      resumen: "Red ligera codificador-decodificador entrenada desde cero. Útil para comparar segmentación por píxel frente a instancias."
    },
    {
      nombre: "Solo fondo",
      tipo: "Línea base trivial",
      enApp: false,
      parametros: 0,
      preentrenado: false,
      epocas: 0,
      tiempoTrainSeg: 0,
      miou6: 0.0,
      dice6: 0.0,
      miou7: 0.125554,
      precisionMacro: 0.0,
      recallMacro: 0.0,
      accuracyValidos: 0.878881,
      ic95Inf: 0.0,
      ic95Sup: 0.0,
      latenciaMedianaMs: 0.0,
      latenciaMediaMs: 0.0,
      latenciaP95Ms: 0.0,
      fpsCpu: 0.0,
      resumen: "Demuestra que el 87.9% de los píxeles válidos son fondo; por eso accuracy global engaña y se usa mIoU de 6 frutos."
    }
  ],

  metricasPorClaseTest: {
    "YOLO11n-seg": [
      { id: 0, clase: "Fondo", iou: 0.984763, dice: 0.992323, precision: 0.993591, recall: 0.991058, pixeles: 43458135 },
      { id: 1, clase: "Grande verde", iou: 0.869363, dice: 0.930117, precision: 0.928625, recall: 0.931613, pixeles: 1733671 },
      { id: 2, clase: "Grande semimaduro", iou: 0.679301, dice: 0.809028, precision: 0.863471, recall: 0.761043, pixeles: 670770 },
      { id: 3, clase: "Grande maduro", iou: 0.673868, dice: 0.805162, precision: 0.714917, recall: 0.921483, pixeles: 510654 },
      { id: 4, clase: "Cherry verde", iou: 0.805885, dice: 0.892510, precision: 0.876115, recall: 0.909530, pixeles: 1568423 },
      { id: 5, clase: "Cherry semimaduro", iou: 0.648824, dice: 0.787015, precision: 0.846271, recall: 0.735513, pixeles: 570350 },
      { id: 6, clase: "Cherry maduro", iou: 0.803510, dice: 0.891051, precision: 0.867557, recall: 0.915854, pixeles: 935131 }
    ],
    "DeepLabV3": [
      { id: 0, clase: "Fondo", iou: 0.965370, dice: 0.982380, precision: 0.984988, recall: 0.979786, pixeles: 43458135 },
      { id: 1, clase: "Grande verde", iou: 0.727367, dice: 0.842168, precision: 0.852734, recall: 0.831861, pixeles: 1733671 },
      { id: 2, clase: "Grande semimaduro", iou: 0.540483, dice: 0.701706, precision: 0.737819, recall: 0.668963, pixeles: 670770 },
      { id: 3, clase: "Grande maduro", iou: 0.599189, dice: 0.749366, precision: 0.649755, recall: 0.885047, pixeles: 510654 },
      { id: 4, clase: "Cherry verde", iou: 0.595595, dice: 0.746549, precision: 0.714441, recall: 0.781679, pixeles: 1568423 },
      { id: 5, clase: "Cherry semimaduro", iou: 0.544041, dice: 0.704698, precision: 0.722154, recall: 0.688065, pixeles: 570350 },
      { id: 6, clase: "Cherry maduro", iou: 0.663657, dice: 0.797829, precision: 0.785853, recall: 0.810176, pixeles: 935131 }
    ],
    "U-Net": [
      { id: 0, clase: "Fondo", iou: 0.962077, dice: 0.980672, precision: 0.984200, recall: 0.977169, pixeles: 43458135 },
      { id: 1, clase: "Grande verde", iou: 0.629549, dice: 0.772666, precision: 0.827226, recall: 0.724858, pixeles: 1733671 },
      { id: 2, clase: "Grande semimaduro", iou: 0.465531, dice: 0.635307, precision: 0.651308, recall: 0.620074, pixeles: 670770 },
      { id: 3, clase: "Grande maduro", iou: 0.434613, dice: 0.605896, precision: 0.503702, recall: 0.760114, pixeles: 510654 },
      { id: 4, clase: "Cherry verde", iou: 0.506005, dice: 0.671983, precision: 0.651811, recall: 0.693443, pixeles: 1568423 },
      { id: 5, clase: "Cherry semimaduro", iou: 0.441659, dice: 0.612709, precision: 0.522928, recall: 0.739709, pixeles: 570350 },
      { id: 6, clase: "Cherry maduro", iou: 0.453088, dice: 0.623621, precision: 0.637337, recall: 0.610482, pixeles: 935131 }
    ]
  },

  metricasMadurezTest: {
    "YOLO11n-seg": [
      { clase: "Verde", iou: 0.852943, dice: 0.920636, precision: 0.911697, recall: 0.929752 },
      { clase: "Semimaduro", iou: 0.666726, dice: 0.800043, precision: 0.856800, recall: 0.750338 },
      { clase: "Maduro", iou: 0.793955, dice: 0.885145, precision: 0.831456, recall: 0.946247 },
      { clase: "Macro 3 madureces", iou: 0.771208, dice: 0.868608, precision: 0.866651, recall: 0.875446 }
    ],
    "DeepLabV3": [
      { clase: "Verde", iou: 0.699697, dice: 0.823320, precision: 0.810613, recall: 0.836432 },
      { clase: "Semimaduro", iou: 0.589312, dice: 0.741593, precision: 0.770418, recall: 0.714848 },
      { clase: "Maduro", iou: 0.722115, dice: 0.838637, precision: 0.784603, recall: 0.900664 },
      { clase: "Macro 3 madureces", iou: 0.670374, dice: 0.801183, precision: 0.788545, recall: 0.817314 }
    ],
    "U-Net": [
      { clase: "Verde", iou: 0.697979, dice: 0.822129, precision: 0.836877, recall: 0.807893 },
      { clase: "Semimaduro", iou: 0.580437, dice: 0.734527, precision: 0.682623, recall: 0.794974 },
      { clase: "Maduro", iou: 0.663603, dice: 0.797790, precision: 0.744994, recall: 0.858639 },
      { clase: "Macro 3 madureces", iou: 0.647340, dice: 0.784815, precision: 0.754831, recall: 0.820502 }
    ]
  },

  pruebasPareadas: [
    { modeloA: "YOLO11n-seg", modeloB: "U-Net", diff: 0.258384, icInf: 0.217894, icSup: 0.302866, pPerm: 0.0002, pHolm: 0.0006, sig: true },
    { modeloA: "YOLO11n-seg", modeloB: "DeepLabV3", diff: 0.135070, icInf: 0.103776, icSup: 0.167553, pPerm: 0.0002, pHolm: 0.0006, sig: true },
    { modeloA: "U-Net", modeloB: "DeepLabV3", diff: -0.123314, icInf: -0.163337, icSup: -0.087799, pPerm: 0.0002, pHolm: 0.0006, sig: true }
  ],

  matricesConfusion: {
    etiquetas: ["Fondo", "G. Verde", "G. Semi", "G. Maduro", "C. Verde", "C. Semi", "C. Maduro"],
    "YOLO11n-seg": [
      [43069540, 115972, 37919, 28105, 135144, 26351, 45104],
      [72828, 1615110, 16012, 1208, 28492, 0, 21],
      [28048, 5389, 510485, 126790, 49, 0, 9],
      [6979, 2173, 21415, 470559, 0, 0, 9528],
      [102979, 0, 30, 0, 1426528, 34979, 3907],
      [42119, 604, 1275, 0, 34675, 419500, 72177],
      [24855, 0, 4065, 31539, 3355, 14874, 856443]
    ],
    "DeepLabV3": [
      [42579673, 205367, 84316, 49012, 388371, 55592, 95804],
      [182562, 1442174, 29124, 4505, 75074, 44, 188],
      [47495, 21653, 448720, 115938, 233, 16861, 19870],
      [23587, 1137, 13869, 451953, 0, 584, 19524],
      [292520, 18724, 0, 0, 1226004, 22314, 8861],
      [61399, 2181, 29193, 1098, 21834, 392438, 62207],
      [41382, 0, 2949, 73068, 4517, 55594, 757621]
    ],
    "U-Net": [
      [42465945, 153885, 69200, 94478, 335789, 163628, 175210],
      [212415, 1256666, 27405, 1178, 233124, 1675, 1208],
      [38558, 17137, 415927, 64674, 4906, 95611, 33957],
      [18458, 106, 17326, 388155, 147, 11095, 75367],
      [338510, 90337, 27162, 433, 1087612, 19453, 4916],
      [38555, 1002, 53227, 14682, 6802, 421893, 34189],
      [35234, 0, 28356, 207005, 220, 93435, 570881]
    ]
  },

  muestrasTest: [
    {
      id: "test_000053",
      archivo: "assets/samples/test_000053.jpg",
      titulo: "Alta madurez (85.7% maduro)",
      descripcion: "Racimo predominantemente rojo listo para cosecha inmediata.",
      nb08: { total: 7, verde: 0, semimaduro: 1, maduro: 6, fraccion: 0.857 },
      nb07IoU: { yolo: 0.429, deeplab: 0.388, unet: 0.159 }
    },
    {
      id: "test_000145",
      archivo: "assets/samples/test_000145.jpg",
      titulo: "Cherry alta madurez (IoU 0.931)",
      descripcion: "Excelente separación entre tomates cherry maduros, pintones y verdes.",
      nb08: { total: 10, verde: 1, semimaduro: 2, maduro: 7, fraccion: 0.700 },
      nb07IoU: { yolo: 0.931, deeplab: 0.699, unet: 0.403 }
    },
    {
      id: "test_000013",
      archivo: "assets/samples/test_000013.jpg",
      titulo: "Tomate grande mixto (66.7% maduro)",
      descripcion: "Caso comparativo entre frutos grandes verdes y maduros.",
      nb08: { total: 6, verde: 2, semimaduro: 0, maduro: 4, fraccion: 0.667 },
      nb07IoU: { yolo: 0.472, deeplab: 0.802, unet: 0.230 }
    },
    {
      id: "test_000103",
      archivo: "assets/samples/test_000103.jpg",
      titulo: "Racimo denso (39 frutos)",
      descripcion: "Escena compleja con alta densidad de frutos y oclusiones parciales.",
      nb08: { total: 39, verde: 14, semimaduro: 5, maduro: 20, fraccion: 0.513 },
      nb07IoU: { yolo: 0.570, deeplab: 0.417, unet: 0.260 }
    },
    {
      id: "test_000121",
      archivo: "assets/samples/test_000121.jpg",
      titulo: "Transición mixta (41.7% maduro)",
      descripcion: "Distribución balanceada entre verde, semimaduro y maduro.",
      nb08: { total: 12, verde: 3, semimaduro: 4, maduro: 5, fraccion: 0.417 },
      nb07IoU: { yolo: 0.661, deeplab: 0.569, unet: 0.256 }
    },
    {
      id: "test_000059",
      archivo: "assets/samples/test_000059.jpg",
      titulo: "Racimo equilibrado (23 frutos)",
      descripcion: "Escena equilibrada ideal para mostrar los tres colores del mapa de madurez.",
      nb08: { total: 23, verde: 7, semimaduro: 8, maduro: 8, fraccion: 0.348 },
      nb07IoU: { yolo: 0.775, deeplab: 0.691, unet: 0.276 }
    },
    {
      id: "test_000159",
      archivo: "assets/samples/test_000159.jpg",
      titulo: "Predominio semimaduro (IoU 0.809)",
      descripcion: "Frutos grandes en etapa de transición (pintones) con alta precisión.",
      nb08: { total: 12, verde: 4, semimaduro: 6, maduro: 2, fraccion: 0.167 },
      nb07IoU: { yolo: 0.809, deeplab: 0.341, unet: 0.146 }
    },
    {
      id: "test_000005",
      archivo: "assets/samples/test_000005.jpg",
      titulo: "Etapa inicial verde (IoU 0.971)",
      descripcion: "Frutos grandes verdes; caso didáctico para observar contorno limpio.",
      nb08: { total: 2, verde: 2, semimaduro: 0, maduro: 0, fraccion: 0.000 },
      nb07IoU: { yolo: 0.971, deeplab: 0.931, unet: 0.290 }
    }
  ],

  limitaciones: [
    "El indicador de madurez corresponde a apariencia visual externa (color y forma), no a composición química (grados Brix, licopeno o firmeza).",
    "El dataset Laboro Tomato aún no cuenta con validación de campo en condiciones locales de Ecuador ni identificadores de planta/lote para independencia biológica estricta.",
    "Se ejecutó una corrida completa por arquitectura (diferentes semillas de inicialización, preentrenamiento COCO en YOLO vs entrenamiento desde cero en U-Net y DeepLabV3).",
    "YOLO11n-seg se proyectó a mapa semántico de 7 clases para compararse de forma justa mediante mIoU; no se compara mAP de instancias contra mIoU de píxeles."
  ]
};
