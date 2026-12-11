package mx.gaabomx.binnirutas.chofer

// Generado de binnibus/routes.js: clave, recorrido
object Rutas {
    val lista = listOf(
        "RT-01" to "Yuroo Viguera – Yuroo Xoxocotlán",
        "RT-02" to "Yuroo Viguera – Ciudad Administrativa",
        "RA-01" to "San Isidro Monjas – Esquipulas – Centro",
        "RA-02" to "Santa María Atzompa – Guadalupe Victoria",
        "RA-03" to "Yuroo Parque del Amor – Huayápam Centro",
        "RA-04" to "Monumento a la Madre / Tecnológico – Estadio Yu'va – Santa Cruz Amilpas",
        "RA-05" to "Colonia Jardín – Anáhuac",
        "RA-06" to "San Martín Mexicapam – Primera Etapa",
        "RA-07" to "Guadalupe Victoria 2ª sección – Colonia Moctezuma",
        "RA-08" to "Agencia Donají – Colonia Satélite",
        "RA-09" to "Fraccionamiento Los Álamos – Panteón Jardín",
        "RA-10" to "La Cuevita – Fracc. El Rosario 5ª Etapa",
        "RA-11" to "Montoya – Colonia Jardín",
        "RA-12" to "Colonia La Soledad – Primera Etapa",
        "RA-14" to "Montoya – Fracc. El Rosario",
        "RA-15" to "Colonia Monte Albán – El Tule – Santo Domingo Tomaltepec",
        "RA-16" to "Colonia Guelaguetza – Plaza del Valle",
        "RA-17" to "Colonia Monte Albán – Base Símbolos Patrios",
        "RA-18" to "Yuroo Viguera – Centro de Rehabilitación DIF",
        "RA-19" to "Yuroo Viguera – Huitzo / Telixtlahuaca",
        "RC-01" to "Pueblo Nuevo «La Joya» – Agencia Donají",
        "RC-02" to "Viguera – Primera Etapa",
        "RC-03" to "San Felipe del Agua – Plaza del Valle",
        "RC-04" to "Santa Cruz Etla – Fracc. Benito Juárez / Esmeralda – La Experimental – Plaza del Valle",
        "RC-05" to "San Pablo Etla – Viguera – Los Ángeles – Centro (Jardín Madero)",
        "RC-06" to "San Jerónimo Yahuiche – San Jacinto Amilpas – Huayápam",
        "RC-07" to "Colonia Monte Bello – Centro",
        "RC-08" to "San Luis Beltrán – Colonia Jardín – Col. Heladio Ramírez López",
        "RC-09" to "Colonia Bugambilias – Fracc. El Rosario",
        "RC-10" to "Manzana L – Ánimas Trujano",
        "RC-11" to "La Raya / Aeropuerto – Módulo Azul",
        "RC-12" to "Tlalixtac de Cabrera – Yuroo Parque del Amor",
        "RC-13" to "Hospital ISSSTE – Base CRIT",
        "RC-14" to "Yuroo Viguera – San Sebastián Tutla",
        "RC-15" to "Hospital de la Mujer y la Niñez – Símbolos Patrios – Módulo Azul"
    )

    /** Los dos extremos del recorrido: opciones de letrero. */
    fun sentidos(recorrido: String): List<String> {
        val p = recorrido.split(" – ").map { it.trim() }.filter { it.isNotEmpty() }
        return if (p.size >= 2) listOf(p.last(), p.first()) else p
    }
}
