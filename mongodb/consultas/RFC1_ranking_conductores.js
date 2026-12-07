
(function () {

    // Wheels Alpes - RFC1
    // Top 10 conductores mejor calificados.

    const wa = db.getSiblingDB("ISIS2304C09202620");

    // Periodo predeterminado: año 2026.
    const fechaInicio = ISODate("2026-01-01T00:00:00Z");
    const fechaFin = ISODate("2027-01-01T00:00:00Z");

    // Filtrar reseñas válidas y del periodo indicado.
    const filtro = {
        estado: { $in: ["publicada", "destacada"] },
        calificacion: { $gte: 1, $lte: 5 },
        doc_conductor: { $type: "string", $ne: "" },
        fecha_creacion: {
            $gte: fechaInicio,
            $lt: fechaFin
        }
    };

    const pipeline = [

        // Seleccionar las reseñas que cumplen los filtros.
        {
            $match: filtro
        },

        // Calcular el promedio de cada conductor.
        {
            $group: {
                _id: "$doc_conductor",
                nombre_conductor: {
                    $first: "$nombre_conductor"
                },
                promedio: {
                    $avg: "$calificacion"
                },
                total_resenas: {
                    $sum: 1
                }
            }
        },

        // Ordenar de mejor a peor.
        {
            $sort: {
                promedio: -1,
                total_resenas: -1,
                _id: 1
            }
        },

        // Mostrar únicamente los diez primeros.
        {
            $limit: 10
        },

        // Organizar los resultados.
        {
            $project: {
                _id: 0,
                doc_conductor: "$_id",
                nombre_conductor: 1,
                promedio: {
                    $round: ["$promedio", 2]
                },
                total_resenas: 1
            }
        }
    ];

    print("RFC1 - TOP 10 CONDUCTORES - AÑO 2026");

    wa.getCollection("resenas_conductores")
        .aggregate(pipeline)
        .forEach(printjson);

})();
