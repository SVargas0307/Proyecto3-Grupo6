
(function () {

    // Wheels Alpes - RFC3
    // Comparacion de conductores por universidad y zona.

    const wa = db.getSiblingDB("ISIS2304C09202620");

    // Universidad que queremos consultar.
    const universidadElegida = "Universidad Javeriana";

    // Datos de referencia obtenidos de Oracle APEX.
    const conductores = [
        // Universidad Distrital
        ["1000000005", "Universidad Distrital", "Zona de origen: Portal Americas"],
        ["1000000010", "Universidad Distrital", "Zona de origen: Portal Americas"],
        ["1000000015", "Universidad Distrital", "Zona de origen: Portal Americas"],
        ["1000000020", "Universidad Distrital", "Zona de origen: Portal Americas"],

        // Universidad Javeriana
        ["1000000003", "Universidad Javeriana", "Zona de origen: Parque de los Hippies"],
        ["1000000008", "Universidad Javeriana", "Zona de origen: Parque de los Hippies"],
        ["1000000013", "Universidad Javeriana", "Zona de origen: Parque de los Hippies"],
        ["1000000018", "Universidad Javeriana", "Zona de origen: Parque de los Hippies"],

        // Universidad Nacional
        ["1000000002", "Universidad Nacional", "Zona de origen: Portal Suba"],
        ["1000000007", "Universidad Nacional", "Zona de origen: Portal Suba"],
        ["1000000012", "Universidad Nacional", "Zona de origen: Portal Suba"],
        ["1000000017", "Universidad Nacional", "Zona de origen: Portal Suba"],

        // Universidad de los Andes
        ["1000000001", "Universidad de los Andes", "Zona de origen: Portal Norte"],
        ["1000000006", "Universidad de los Andes", "Zona de origen: Portal Norte"],
        ["1000000016", "Universidad de los Andes", "Zona de origen: Portal Norte"],

        // Universidad del Rosario
        ["1000000004", "Universidad del Rosario", "Zona de origen: Parque Simon Bolivar"],
        ["1000000009", "Universidad del Rosario", "Zona de origen: Parque Simon Bolivar"],
        ["1000000014", "Universidad del Rosario", "Zona de origen: Parque Simon Bolivar"],
        ["1000000019", "Universidad del Rosario", "Zona de origen: Parque Simon Bolivar"]
    ];

    // Guardar los datos de referencia en MongoDB.
    // Si existen, se actualizan. No se duplican.
    const referencia = wa.getCollection("conductores_referencia");

    referencia.bulkWrite(
        conductores.map(function (c) {
            return {
                updateOne: {
                    filter: { doc_conductor: c[0] },
                    update: {
                        $set: {
                            universidad: c[1],
                            zona_tarifaria: c[2]
                        }
                    },
                    upsert: true
                }
            };
        })
    );

    referencia.createIndex(
        { doc_conductor: 1 },
        { unique: true }
    );

    print("Conductores de referencia registrados: " +
          referencia.countDocuments({}));

    // Consulta RFC3.
    const pipeline = [

        // 1. Solo reseñas válidas.
        {
            $match: {
                estado: { $in: ["publicada", "destacada"] },
                calificacion: { $gte: 1, $lte: 5 }
            }
        },

        // 2. Relacionar reseñas con universidad y zona.
        {
            $lookup: {
                from: "conductores_referencia",
                localField: "doc_conductor",
                foreignField: "doc_conductor",
                as: "datos_conductor"
            }
        },

        {
            $unwind: "$datos_conductor"
        },

        // 3. Calcular estadísticas por conductor y por zona.
        {
            $facet: {

                conductores: [
                    {
                        $group: {
                            _id: "$doc_conductor",
                            nombre_conductor: {
                                $first: "$nombre_conductor"
                            },
                            universidad: {
                                $first: "$datos_conductor.universidad"
                            },
                            zona_tarifaria: {
                                $first: "$datos_conductor.zona_tarifaria"
                            },
                            promedio_exacto: {
                                $avg: "$calificacion"
                            },
                            total_resenas: {
                                $sum: 1
                            },
                            respondidas: {
                                $sum: {
                                    $cond: [
                                        {
                                            $ne: [
                                                {
                                                    $ifNull: [
                                                        "$respuesta.texto",
                                                        ""
                                                    ]
                                                },
                                                ""
                                            ]
                                        },
                                        1,
                                        0
                                    ]
                                }
                            }
                        }
                    }
                ],

                zonas: [
                    {
                        $group: {
                            _id: "$datos_conductor.zona_tarifaria",
                            promedio_zonal_exacto: {
                                $avg: "$calificacion"
                            }
                        }
                    },
                    {
                        $project: {
                            _id: 0,
                            zona_tarifaria: "$_id",
                            promedio_zonal_exacto: 1
                        }
                    }
                ]
            }
        },

        // 4. Buscar el promedio de la zona de cada conductor.
        {
            $unwind: "$conductores"
        },

        {
            $set: {
                "conductores.promedio_zonal_exacto": {
                    $let: {
                        vars: {
                            zona: {
                                $arrayElemAt: [
                                    {
                                        $filter: {
                                            input: "$zonas",
                                            as: "z",
                                            cond: {
                                                $eq: [
                                                    "$$z.zona_tarifaria",
                                                    "$conductores.zona_tarifaria"
                                                ]
                                            }
                                        }
                                    },
                                    0
                                ]
                            }
                        },
                        in: "$$zona.promedio_zonal_exacto"
                    }
                }
            }
        },

        {
            $replaceRoot: {
                newRoot: "$conductores"
            }
        },

        // 5. Filtrar por universidad seleccionada.
        {
            $match: {
                universidad: universidadElegida
            }
        },

        // 6. Mostrar indicadores y comparación zonal.
        {
            $project: {
                _id: 0,
                doc_conductor: "$_id",
                nombre_conductor: 1,
                universidad: 1,
                zona_tarifaria: 1,
                promedio: {
                    $round: ["$promedio_exacto", 2]
                },
                total_resenas: 1,
                respondidas: 1,
                porcentaje_respuestas: {
                    $round: [
                        {
                            $multiply: [
                                {
                                    $divide: [
                                        "$respondidas",
                                        "$total_resenas"
                                    ]
                                },
                                100
                            ]
                        },
                        2
                    ]
                },
                promedio_zonal: {
                    $round: ["$promedio_zonal_exacto", 2]
                },
                comparacion: {
                    $cond: [
                        {
                            $lt: [
                                "$promedio_exacto",
                                "$promedio_zonal_exacto"
                            ]
                        },
                        "Bajo promedio zonal",
                        "Igual o superior"
                    ]
                }
            }
        },

        {
            $sort: {
                nombre_conductor: 1
            }
        }
    ];

    print("\nRFC3 - COMPARACION POR UNIVERSIDAD");
    print("Universidad: " + universidadElegida);

    wa.getCollection("resenas_conductores")
        .aggregate(pipeline)
        .forEach(printjson);

})();
