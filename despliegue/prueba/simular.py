#!/usr/bin/env python3
"""Simulador de carga del entorno de prueba (solo librería estándar de Python 3).

Entra con i0001..iN, consulta /mis-mesas y envía participación (12:00, 14:00, 16:00 y 18:00) y/o escrutinio autonómico y municipal con datos coherentes (votantes <= censo, escrutinios cuadrados con todas las
candidaturas de su elección; las municipales son las del concejo de cada mesa).

Fases de la jornada (además de las de datos):
  constitucion  cada interventor con mesa confirma la constitución entre las 8:30 y las 9:30 simuladas (~1 % "no constituida" con observación).
  incidencias   ~4 % de las mesas abren una incidencia (categoría y gravedad aleatorias); parte con una foto JPEG
                pequeña generada en memoria (documento INCIDENCIA). Con --coordinacion-clave, coordinación pasa una
                parte a EN_GESTION o RESUELTA con una nota.
  documentos    algunas fotos del acta de constitución (y de "otros documentos").
`--fase todo` las ejecuta en el orden de la jornada: constitución, documentos, participación de las 12, incidencias,
participación de las 14, 16 y 18, escrutinio autonómico y municipal. Con --coordinacion-clave el resumen final
incluye constituidas, incidencias por estado y cobertura del panel.

Ejemplo:
  python3 simular.py --url http://192.168.1.129:8099/api --clave "$CLAVE_PRUEBA" \
      --interventores 200 --hilos 20 --fase todo --coordinacion-clave "$CLAVE_COORDINACION"
"""
import argparse
import base64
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
# Lo que ha generado la simulación de jornada: constituciones, incidencias, fotos...
hechos = Counter()


def peticion(url, metodo="GET", cuerpo=None, token=None, reintentos_503=5, crudo=None, tipo_contenido=None):
    """Hace una petición y devuelve (código HTTP, JSON o None). Reintenta los 503 con el mismo cuerpo.

    `cuerpo` se manda como JSON; `crudo` (bytes) con su `tipo_contenido` sirve para multipart.
    """
    datos = crudo if crudo is not None else (json.dumps(cuerpo).encode() if cuerpo is not None else None)
    for intento in range(reintentos_503 + 1):
        req = urllib.request.Request(url, data=datos, method=metodo)
        req.add_header("Content-Type", tipo_contenido or "application/json")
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
    "participacion12": (12, (0.12, 0.18)),
    "participacion14": (14, (0.31, 0.41)),
    "participacion16": (16, (0.42, 0.52)),
    "participacion18": (18, (0.48, 0.56)),
}
FASES = ["participacion12", "participacion14", "participacion16", "participacion18", "escrutinio",
         "escrutinio_municipal", "constitucion", "incidencias", "documentos"]
# Orden de `--fase todo`: la constitución va antes de la participación de las 12 h.
ORDEN_TODO = ["constitucion", "documentos", "participacion12", "incidencias", "participacion14", "participacion16",
              "participacion18", "escrutinio", "escrutinio_municipal"]

PROB_NO_CONSTITUIDA = 0.01
PROB_INCIDENCIA = 0.04
PROB_FOTO_INCIDENCIA = 0.5
PROB_FOTO_CONSTITUCION = 0.10
PROB_OTRO_DOCUMENTO = 0.02
CATEGORIAS = ["APERTURA_RETRASADA", "FALTA_MIEMBROS_MESA", "FALTA_PAPELETAS_SOBRES", "CABINA_ACCESIBILIDAD",
              "PROPAGANDA_COACCION", "ALTERCADO", "INTERVENTOR_IMPEDIDO", "CENSO_IDENTIFICACION",
              "RECLAMACION_PROTESTA", "OTRA"]
DESCRIPCIONES = {
    "APERTURA_RETRASADA": "La mesa no ha abierto a la hora.",
    "FALTA_MIEMBROS_MESA": "Falta un vocal de la mesa.",
    "FALTA_PAPELETAS_SOBRES": "Se han acabado las papeletas de una candidatura.",
    "CABINA_ACCESIBILIDAD": "La cabina no es accesible para sillas de ruedas.",
    "PROPAGANDA_COACCION": "Propaganda a menos de 100 metros del colegio.",
    "ALTERCADO": "Discusión entre votantes en la cola.",
    "INTERVENTOR_IMPEDIDO": "No dejan entrar al interventor.",
    "CENSO_IDENTIFICACION": "Votante que no aparece en el censo.",
    "RECLAMACION_PROTESTA": "Reclamación de un apoderado de otra candidatura.",
    "OTRA": "Incidencia de prueba.",
}

# JPEG de 32x24 (797 bytes). A cada foto se le añade un comentario aleatorio para que no haya dos iguales.
JPEG_BASE = base64.b64decode(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCAAYACADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwCT/kK/9MvK/wCBZz+XpR/yFf8Apl5X/As5/L0o/wCQr/0y8r/gWc/l6Uf8hX/pl5X/AALOfy9KkoP+Qr/0y8r/AIFnP5elH/IV/wCmXlf8Czn8vSj/AJCv/TLyv+BZz+XpR/yFf+mXlf8AAs5/L0oAP+Qr/wBMvK/4FnP5elH/ACFf+mXlf8Czn8vSiigA/wCQr/0y8r/gWc/l6Uf8hX/pl5X/AALOfy9KKKAP/9k="
)


def foto_jpeg(rnd):
    """JPEG pequeño y válido generado en memoria: la imagen base con un comentario aleatorio tras la cabecera."""
    comentario = bytes(rnd.randrange(256) for _ in range(24))
    return JPEG_BASE[:2] + b"\xff\xfe" + (len(comentario) + 2).to_bytes(2, "big") + comentario + JPEG_BASE[2:]


def multipart(campos, nombre_archivo, contenido):
    """Cuerpo multipart/form-data con los campos de texto y un archivo `foto`. Devuelve (bytes, content-type)."""
    frontera = "----simulador" + uuid.uuid4().hex
    trozos = []
    for nombre, valor in campos.items():
        trozos.append(('--%s\r\nContent-Disposition: form-data; name="%s"\r\n\r\n%s\r\n' % (frontera, nombre, valor)).encode())
    trozos.append(('--%s\r\nContent-Disposition: form-data; name="foto"; filename="%s"\r\nContent-Type: image/jpeg\r\n\r\n'
                   % (frontera, nombre_archivo)).encode())
    trozos.append(contenido)
    trozos.append(("\r\n--%s--\r\n" % frontera).encode())
    return b"".join(trozos), "multipart/form-data; boundary=" + frontera


def subir_foto(base, token, rnd, mesa, tipo, ahora, incidencia=None, descripcion=None):
    """POST /actas con una foto generada; devuelve el código HTTP."""
    campos = {"uuidCliente": str(uuid.uuid4()), "mesa": mesa, "tipo": tipo, "creadoEnMovil": ahora}
    if incidencia:
        campos["incidencia"] = incidencia
    if descripcion:
        campos["descripcion"] = descripcion
    cuerpo, tipo_contenido = multipart(campos, "foto.jpg", foto_jpeg(rnd))
    codigo, _ = peticion(base + "/actas", "POST", token=token, crudo=cuerpo, tipo_contenido=tipo_contenido)
    return codigo


def jornada(base, token, rnd, mesa, fase, ahora):
    """Constitución, incidencias y documentos de una mesa (un interventor con su mesa)."""
    if fase == "constitucion":
        no = rnd.random() < PROB_NO_CONSTITUIDA
        cuerpo = {"uuidCliente": str(uuid.uuid4()), "mesa": mesa, "constituida": not no, "creadoEnMovil": ahora}
        if no:
            cuerpo["observaciones"] = "No se ha podido constituir: faltan miembros de la mesa."
        else:
            minuto = rnd.randint(8 * 60 + 30, 9 * 60 + 30)
            cuerpo["hora"] = "%02d:%02d" % divmod(minuto, 60)
            cuerpo["observaciones"] = ""
        codigo, _ = peticion(base + "/constitucion", "POST", cuerpo, token)
        if codigo in (200, 201):
            hechos["constituidas" if not no else "no_constituidas"] += 1
    elif fase == "incidencias":
        if rnd.random() >= PROB_INCIDENCIA:
            return
        categoria = rnd.choice(CATEGORIAS)
        gravedad = rnd.choices(["BAJA", "MEDIA", "ALTA"], weights=[5, 4, 1])[0]
        identificador = str(uuid.uuid4())
        cuerpo = {"uuidCliente": identificador, "mesa": mesa, "categoria": categoria, "gravedad": gravedad,
                  "descripcion": DESCRIPCIONES[categoria], "creadoEnMovil": ahora}
        codigo, _ = peticion(base + "/incidencias", "POST", cuerpo, token)
        if codigo not in (200, 201):
            return
        hechos["incidencias"] += 1
        if rnd.random() < PROB_FOTO_INCIDENCIA and subir_foto(base, token, rnd, mesa, "INCIDENCIA", ahora, incidencia=identificador) in (200, 201):
            hechos["fotos_incidencia"] += 1
    elif fase == "documentos":
        if rnd.random() < PROB_FOTO_CONSTITUCION and subir_foto(base, token, rnd, mesa, "CONSTITUCION", ahora) in (200, 201):
            hechos["fotos_constitucion"] += 1
        if rnd.random() < PROB_OTRO_DOCUMENTO and subir_foto(base, token, rnd, mesa, "OTRO", ahora, descripcion="Documento de prueba") in (200, 201):
            hechos["fotos_otro"] += 1


def gestionar_incidencias(base, token, rnd):
    """Coordinación atiende una parte de las incidencias: EN_GESTION, o EN_GESTION y luego RESUELTA, con nota."""
    codigo, lista = peticion(base + "/coordinacion/incidencias", token=token)
    if codigo != 200 or not isinstance(lista, list):
        print("No se pudieron leer las incidencias (HTTP %s)" % codigo)
        return
    for i in lista:
        r = rnd.random()
        pasos = []
        if r < 0.25:
            pasos = [("EN_GESTION", "Recibido, estamos llamando a la mesa.")]
        elif r < 0.55:
            pasos = [("EN_GESTION", "Recibido, estamos en ello."), ("RESUELTA", "Resuelto, sin más novedades.")]
        for estado, nota in pasos:
            codigo, _ = peticion("%s/coordinacion/incidencias/%s" % (base, i["id"]), "PUT", {"estado": estado, "nota": nota}, token)
            if codigo == 200:
                hechos["gestionadas_" + estado.lower()] += 1


def resumen_panel(base, token):
    """Constituidas, incidencias por estado y cobertura de Asturias según GET /coordinacion/panel."""
    codigo, panel = peticion(base + "/coordinacion/panel", token=token)
    print("\nGET /coordinacion/panel -> HTTP", codigo)
    if not isinstance(panel, dict) or "asturias" not in panel:
        return
    a = panel["asturias"]
    c = a.get("constitucion") or {}
    print("  constitución: %s constituidas, %s no constituidas, %s sin dato" % (
        c.get("constituidas"), c.get("noConstituidas"), c.get("sinDato")))
    inc = a.get("incidencias") or {}
    por_estado = inc.get("porEstado") or {}
    print("  incidencias: %s en total (%s abiertas sin resolver); por estado: %s" % (
        inc.get("total"), inc.get("abiertas"), ", ".join("%s %s" % (k, v) for k, v in por_estado.items())))
    cob = a.get("cobertura") or {}
    print("  cobertura: verde %s, ámbar %s, rojo %s" % (cob.get("verde"), cob.get("ambar"), cob.get("rojo")))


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
    fases = ORDEN_TODO if args.fase == "todo" else [args.fase]
    votantes_autonomico = {}
    for mesa in mm["mesas"]:
        censo = mesa["censo"]
        for fase in fases:
            if fase in ("constitucion", "incidencias", "documentos"):
                jornada(base, token, rnd, mesa["codigo"], fase, ahora)
                continue
            envio = {"uuidCliente": str(uuid.uuid4()), "mesa": mesa["codigo"], "creadoEnMovil": ahora}
            if fase in PARTICIPACION:
                hora, (minimo, maximo) = PARTICIPACION[fase]
                envio.update(tipo="PARTICIPACION_%d" % hora, votantes=int(censo * rnd.uniform(minimo, maximo)))
            elif fase == "escrutinio_municipal":
                siglas_m = [c["siglas"] for c in mesa.get("candidaturasMunicipales", [])]
                if not siglas_m:
                    continue
                # Votantes parecidos a los del escrutinio autonómico (±2 %), sin pasar del censo.
                base_v = votantes_autonomico.get(mesa["codigo"]) or int(censo * rnd.uniform(0.60, 0.70))
                votantes = min(censo, max(0, int(base_v * rnd.uniform(0.98, 1.02))))
                blancos = min(votantes, rnd.randint(0, max(1, votantes // 50)))
                nulos = min(votantes - blancos, rnd.randint(0, max(1, votantes // 80)))
                votos = repartir(votantes - blancos - nulos, [rnd.random() + 0.05 for _ in siglas_m])
                envio.update(tipo="ESCRUTINIO_MUNICIPAL", votantes=votantes, votosBlancos=blancos, votosNulos=nulos,
                             votosCandidaturas=dict(zip(siglas_m, votos)), observaciones="")
            else:
                votantes = int(censo * rnd.uniform(0.60, 0.70))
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
    ap.add_argument("--coordinacion-clave", help="Si se indica, coordinación atiende parte de las incidencias y al final se muestra "
                    "un resumen de GET /resultados y del panel (constitución, incidencias y cobertura)")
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

    if hechos:
        print("Jornada simulada:", ", ".join("%s: %d" % (k, v) for k, v in sorted(hechos.items())))

    if args.coordinacion_clave:
        codigo, tk = peticion(base + "/auth/login", "POST", {"usuario": "coordinacion", "password": args.coordinacion_clave})
        if codigo != 200:
            print("No se pudo entrar como coordinacion (HTTP %s)" % codigo)
            return
        if args.fase in ("todo", "incidencias"):
            gestionar_incidencias(base, tk["token"], random.Random(2026))
            print("Incidencias atendidas por coordinación:", ", ".join(
                "%s: %d" % (k.replace("gestionadas_", ""), v) for k, v in sorted(hechos.items()) if k.startswith("gestionadas_")) or "ninguna")
        time.sleep(3)  # margen para que el consumidor de Kafka guarde los últimos envíos y se recalcule el panel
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
        resumen_panel(base, tk["token"])


if __name__ == "__main__":
    main()
