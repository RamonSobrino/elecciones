#!/usr/bin/env python3
"""Extrae las mesas de Asturias (provincia 33) del fichero oficial 09xxxxxx.DAT de infoelectoral.

Uso:
    python3 herramientas/mesas_infoelectoral.py 09042305.DAT > servidor/src/main/resources/prueba/mesas-asturias.csv

Escribe por la salida estándar el CSV "ine;distrito;seccion;mesa;censo" (ine = provincia + municipio, 5 cifras).
El fichero es de ancho fijo y latin-1; posiciones (1-based): provincia 12-13, municipio 14-16, distrito 17-18,
sección 19-21, letra de mesa 23, censo de escrutinio 31-37.
"""
import sys


def main(ruta):
    print("ine;distrito;seccion;mesa;censo")
    with open(ruta, encoding="latin-1") as f:
        for linea in f:
            linea = linea.rstrip("\r\n")
            if len(linea) < 37 or linea[11:13] != "33":
                continue
            ine = linea[11:13] + linea[13:16]
            distrito = linea[16:18]
            seccion = linea[18:21]
            mesa = linea[22:23].strip()
            censo = int(linea[30:37])
            print(f"{ine};{distrito};{seccion};{mesa};{censo}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
