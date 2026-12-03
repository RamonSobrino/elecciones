#!/usr/bin/env python3
"""Simulador de carga del entorno de prueba (solo librería estándar de Python 3).

Entra con i0001..iN, consulta /mis-mesas y envía participación (12:00, 14:00, 16:00 y 18:00) y/o escrutinio autonómico y municipal con datos coherentes (votantes <= censo, escrutinios cuadrados con todas las
candidaturas de su elección; las municipales son las del concejo de cada mesa).

Ejemplo:
  python3 simular.py --url http://192.168.1.129:8099/api --clave "$CLAVE_PRUEBA" \
      --interventores 200 --hilos 20 --fase todo --coordinacion-clave "$CLAVE_COORDINACION"
"""
import argparse
import json
import random
import statistics
import threading
import time
import urllib.error
import urllib.request
import uuid
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

codigos = Counter()
tiempos = []
cerrojo = threading.Lock()


def peticion(url, metodo="GET", cuerpo=None, token=None, reintentos_503=5):
    """Hace una petición y devuelve (código HTTP, JSON o None). Reintenta los 503 con el mismo cuerpo."""
    datos = json.dumps(cuerpo).encode() if cuerpo is not None else None
    for intento in range(reintentos_503 + 1):
        req = urllib.request.Request(url, data=datos, method=metodo)
        req.add_header("Content-Type", "application/json")
        if token:
            req.add_header("Authorization", "Bearer " + token)
        inicio = time.perf_counter()
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                codigo, texto = r.status, r.read().decode()
        except urllib.error.HTTPError as e:
            codigo, texto = e.code, e.read().decode()
        except (urllib.error.URLError, TimeoutError, OSError):
            codigo, texto = 0, ""
        dt = time.perf_counter() - inicio
        with cerrojo:
            codigos[codigo] += 1
            tiempos.append(dt)
        if codigo in (503, 0) and intento < reintentos_503:
            time.sleep(min(2 ** intento * 0.5, 8))
            continue
        try:
            return codigo, json.loads(texto) if texto else None
        except ValueError:
            return codigo, None
    return codigo, None


def repartir(total, pesos):
    """Reparte un entero entre varias partes según pesos aleatorios; la suma es exactamente total."""
    suma = sum(pesos)
    partes = [int(total * p / suma) for p in pesos]
    partes[0] += total - sum(partes)
    return partes


# Porcentaje del censo que ha votado a cada hora (rangos que crecen con la hora); el escrutinio ronda el 58 %.
PARTICIPACION = {
    "participacion12": (12, (0.09, 0.15)),
    "participacion14": (14, (0.18, 0.26)),
    "participacion16": (16, (0.28, 0.38)),
    "participacion18": (18, (0.40, 0.50)),
}
FASES = ["participacion12", "participacion14", "participacion16", "participacion18", "escrutinio",
         "escrutinio_municipal"]


def simular_interventor(n, args, base):
    usuario = "i%04d" % n
    rnd = random.Random(n)
    codigo, r = peticion(base + "/auth/login", "POST", {"usuario": usuario, "password": args.clave})
    if codigo != 200 or not r:
        return
    token = r["token"]
    codigo, mm = peticion(base + "/mis-mesas", token=token)
    if codigo != 200 or not mm:
        return
    siglas = [c["siglas"] for c in mm["candidaturas"]]
    ahora = datetime.now(timezone(timedelta(hours=2))).isoformat(timespec="seconds")
    fases = FASES if args.fase == "todo" else [args.fase]
    votantes_autonomico = {}
    for mesa in mm["mesas"]:
        censo = mesa["censo"]
        for fase in fases:
            envio = {"uuidCliente": str(uuid.uuid4()), "mesa": mesa["codigo"], "creadoEnMovil": ahora}
            if fase in PARTICIPACION:
                hora, (minimo, maximo) = PARTICIPACION[fase]
                envio.update(tipo="PARTICIPACION_%d" % hora, votantes=int(censo * rnd.uniform(minimo, maximo)))
            elif fase == "escrutinio_municipal":
                siglas_m = [c["siglas"] for c in mesa.get("candidaturasMunicipales", [])]
                if not siglas_m:
                    continue
                # Votantes parecidos a los del escrutinio autonómico (±2 %), sin pasar del censo.
                base_v = votantes_autonomico.get(mesa["codigo"]) or int(censo * rnd.uniform(0.50, 0.66))
                votantes = min(censo, max(0, int(base_v * rnd.uniform(0.98, 1.02))))
                blancos = min(votantes, rnd.randint(0, max(1, votantes // 50)))
                nulos = min(votantes - blancos, rnd.randint(0, max(1, votantes // 80)))
                votos = repartir(votantes - blancos - nulos, [rnd.random() + 0.05 for _ in siglas_m])
                envio.update(tipo="ESCRUTINIO_MUNICIPAL", votantes=votantes, votosBlancos=blancos, votosNulos=nulos,
                             votosCandidaturas=dict(zip(siglas_m, votos)), observaciones="")
            else:
                votantes = int(censo * rnd.uniform(0.50, 0.66))
                blancos = min(votantes, rnd.randint(0, max(1, votantes // 50)))
                nulos = min(votantes - blancos, rnd.randint(0, max(1, votantes // 80)))
                votos = repartir(votantes - blancos - nulos, [rnd.random() + 0.05 for _ in siglas])
                envio.update(tipo="ESCRUTINIO", votantes=votantes, votosBlancos=blancos, votosNulos=nulos,
                             votosCandidaturas=dict(zip(siglas, votos)), observaciones="")
                votantes_autonomico[mesa["codigo"]] = votantes
            peticion(base + "/envios", "POST", envio, token)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--url", required=True, help="URL base de la API, p. ej. http://localhost:8099/api")
    ap.add_argument("--clave", required=True, help="Clave común de los interventores de prueba")
    ap.add_argument("--interventores", type=int, default=100)
    ap.add_argument("--hilos", type=int, default=10)
    ap.add_argument("--fase", choices=FASES + ["todo"], default="todo")
    ap.add_argument("--coordinacion-clave", help="Si se indica, al final muestra un resumen de GET /resultados")
    args = ap.parse_args()
    base = args.url.rstrip("/")

    inicio = time.perf_counter()
    with ThreadPoolExecutor(max_workers=args.hilos) as pool:
        list(pool.map(lambda n: simular_interventor(n, args, base), range(1, args.interventores + 1)))
    total = time.perf_counter() - inicio

    print("\nResumen: %d interventores, fase %s, %d hilos, %.1f s" % (args.interventores, args.fase, args.hilos, total))
    print("Códigos HTTP:", ", ".join("%s: %d" % (k or "sin respuesta", v) for k, v in sorted(codigos.items())))
    if tiempos:
        ts = sorted(tiempos)
        print("Peticiones: %d (%.1f/s). Tiempo medio %.0f ms, p95 %.0f ms, máximo %.0f ms" % (
            len(ts), len(ts) / total, statistics.mean(ts) * 1000, ts[int(len(ts) * 0.95) - 1] * 1000, ts[-1] * 1000))

    if args.coordinacion_clave:
        time.sleep(3)  # margen para que el consumidor de Kafka guarde los últimos envíos
        codigo, tk = peticion(base + "/auth/login", "POST", {"usuario": "coordinacion", "password": args.coordinacion_clave})
        if codigo != 200:
            print("No se pudo entrar como coordinacion (HTTP %s)" % codigo)
            return
        codigo, res = peticion(base + "/resultados", token=tk["token"])
        print("\nGET /resultados -> HTTP", codigo)
        if isinstance(res, dict):
            for clave, valor in res.items():
                if clave == "asturias":
                    print("  asturias:", json.dumps(valor, ensure_ascii=False))
                elif isinstance(valor, (list, dict)):
                    print("  %s: %d elementos" % (clave, len(valor)))
                else:
                    print("  %s: %s" % (clave, valor))


if __name__ == "__main__":
    main()
