import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const TARGET_PACKAGE = process.env.UNIHOME_ANDROID_PACKAGE || "mx.unihome.app";
const API_HEALTH_URL =
  "https://unihome-api.agreeablesky-4cd63e24.eastus.azurecontainerapps.io/health/live";
const EVIDENCE_DIR = path.resolve(process.cwd(), "test-results", "device-e2e");

function findAdbExecutable() {
  const candidates = [
    process.env.ADB_PATH,
    "adb",
    process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, "Android", "Sdk", "platform-tools", "adb.exe")
      : null,
    process.env.ANDROID_HOME
      ? path.join(process.env.ANDROID_HOME, "platform-tools", "adb.exe")
      : null,
    process.env.ANDROID_SDK_ROOT
      ? path.join(process.env.ANDROID_SDK_ROOT, "platform-tools", "adb.exe")
      : null,
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      execFileSync(candidate, ["version"], { stdio: "ignore" });
      return candidate;
    } catch {
      // Prueba siguiente ruta candidata
    }
  }
  throw new Error("No se encontró adb.exe en PATH ni en Android Sdk/platform-tools.");
}

function runAdb(adbPath, serial, args, encoding = "utf8") {
  const fullArgs = serial ? ["-s", serial, ...args] : args;
  return execFileSync(adbPath, fullArgs, { encoding, maxBuffer: 20 * 1024 * 1024 });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function decodeXmlEntities(value) {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

function parseBounds(boundsStr) {
  const match = boundsStr.match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
  if (!match) return null;
  const x1 = Number(match[1]);
  const y1 = Number(match[2]);
  const x2 = Number(match[3]);
  const y2 = Number(match[4]);
  return {
    x1,
    y1,
    x2,
    y2,
    cx: Math.round((x1 + x2) / 2),
    cy: Math.round((y1 + y2) / 2),
  };
}

function dumpUiNodes(adbPath, serial) {
  runAdb(adbPath, serial, ["shell", "uiautomator", "dump", "/sdcard/unihome_ui.xml"]);
  const xml = runAdb(adbPath, serial, ["exec-out", "cat", "/sdcard/unihome_ui.xml"]);
  const nodes = [];
  const nodeRegex = /<node\b([^>]+)\/?>/g;
  let m;
  while ((m = nodeRegex.exec(xml)) !== null) {
    const attrs = m[1];
    const getAttr = (name) => {
      const am = attrs.match(new RegExp(`${name}="([^"]*)"`));
      return am ? decodeXmlEntities(am[1]) : "";
    };
    const bounds = parseBounds(getAttr("bounds"));
    nodes.push({
      text: getAttr("text"),
      contentDesc: getAttr("content-desc"),
      resourceId: getAttr("resource-id"),
      className: getAttr("class"),
      clickable: getAttr("clickable") === "true",
      bounds,
    });
  }
  return { xml, nodes };
}

function findNodeByText(nodes, pattern) {
  const regex = pattern instanceof RegExp ? pattern : new RegExp(pattern, "i");
  return nodes.find((n) => n.bounds && (regex.test(n.text) || regex.test(n.contentDesc)));
}

async function waitForNode(adbPath, serial, pattern, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const { nodes } = dumpUiNodes(adbPath, serial);
      const found = findNodeByText(nodes, pattern);
      if (found) {
        return { found, nodes };
      }
    } catch {
      // Reintenta mientras termina transición de pantalla
    }
    await sleep(900);
  }
  return { found: null, nodes: [] };
}

function tapNode(adbPath, serial, node) {
  assert(node?.bounds, "El nodo objetivo no tiene coordenadas táctiles válidas.");
  runAdb(adbPath, serial, [
    "shell",
    "input",
    "tap",
    String(node.bounds.cx),
    String(node.bounds.cy),
  ]);
}

function saveScreenshot(adbPath, serial, fileName) {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  const buffer = runAdb(adbPath, serial, ["exec-out", "screencap", "-p"], "buffer");
  const outPath = path.join(EVIDENCE_DIR, fileName);
  fs.writeFileSync(outPath, buffer);
  return outPath;
}

async function main() {
  console.log("=== UniHome · Pruebas Automatizadas en Dispositivo Físico Android (ADB) ===");

  const adbPath = findAdbExecutable();
  console.log(`[1/6] ADB detectado: ${adbPath}`);

  const devicesRaw = runAdb(adbPath, null, ["devices"]);
  const onlineDevices = devicesRaw
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.trim())
    .filter((line) => /\tdevice$/.test(line))
    .map((line) => line.split(/\t/)[0]);

  assert(
    onlineDevices.length > 0,
    "No hay ningún teléfono Android conectado y autorizado por USB. Activa Depuración USB y acepta la huella RSA en tu celular.",
  );
  const serial = onlineDevices[0];
  const model = runAdb(adbPath, serial, ["shell", "getprop", "ro.product.model"]).trim();
  const androidVer = runAdb(adbPath, serial, [
    "shell",
    "getprop",
    "ro.build.version.release",
  ]).trim();
  console.log(`[2/6] Dispositivo conectado: ${model} (Android ${androidVer}, serial ${serial})`);

  const pkgCheck = runAdb(adbPath, serial, ["shell", "pm", "path", TARGET_PACKAGE]).trim();
  assert(
    pkgCheck.includes("package:"),
    `La app ${TARGET_PACKAGE} no está instalada en el dispositivo. Instala el APK de UniHome primero.`,
  );
  console.log(`[3/6] Paquete instalado verificado: ${TARGET_PACKAGE}`);

  const healthResp = await fetch(API_HEALTH_URL);
  assert.equal(
    healthResp.status,
    200,
    "El backend en Azure no respondió HTTP 200 en /health/live.",
  );
  console.log("[4/6] Backend en Azure saludable (GET /health/live -> 200)");

  try {
    runAdb(adbPath, serial, ["reverse", "tcp:8081", "tcp:8081"]);
  } catch {
    // No bloquea si se ejecuta contra APK release standalone
  }

  runAdb(adbPath, serial, ["logcat", "-c"]);
  runAdb(adbPath, serial, ["shell", "am", "force-stop", TARGET_PACKAGE]);
  runAdb(adbPath, serial, [
    "shell",
    "monkey",
    "-p",
    TARGET_PACKAGE,
    "-c",
    "android.intent.category.LAUNCHER",
    "1",
  ]);
  await sleep(3500);

  const entryWait = await waitForNode(
    adbPath,
    serial,
    /Explorar alojamientos|Explorar sin cuenta|¿Dónde vas a estudiar\?|Cambiar|Explorar|Iniciar sesión/i,
    18000,
  );
  assert(
    entryWait.found,
    "La pantalla inicial de UniHome no se renderizó dentro del tiempo esperado.",
  );
  saveScreenshot(adbPath, serial, "01-inicio.png");
  console.log(
    `[5/6] App iniciada correctamente (pantalla detectada: "${entryWait.found.text || entryWait.found.contentDesc}")`,
  );

  // Si aparece pantalla de bienvenida, entrar a Explorar alojamientos (modo invitado)
  const guestBtn = findNodeByText(entryWait.nodes, /Explorar alojamientos|Explorar sin cuenta/i);
  if (guestBtn) {
    tapNode(adbPath, serial, guestBtn);
    await sleep(2200);
  }

  // Si aparece selector de universidad, elegir un campus desde los chips de distancia real o buscador
  const uniScreen = await waitForNode(
    adbPath,
    serial,
    /¿Dónde vas a estudiar\?|Busca tu universidad|ITP ·|Cambiar/i,
    12000,
  );
  if (uniScreen.found && !/^Cambiar$/i.test(uniScreen.found.text || "")) {
    const chipUni = findNodeByText(uniScreen.nodes, /ITP ·|UPP ·|UPMH ·|ITSOEH ·/i);
    if (chipUni) {
      tapNode(adbPath, serial, chipUni);
      await sleep(2500);
    } else {
      const searchInput = findNodeByText(uniScreen.nodes, /Busca tu universidad/i);
      if (searchInput) {
        tapNode(adbPath, serial, searchInput);
        await sleep(600);
        runAdb(adbPath, serial, ["shell", "input", "text", "UTTT"]);
        await sleep(1400);
        const dropdownWait = await waitForNode(adbPath, serial, /Tula-Tepeji|UTTT/i, 6000);
        if (dropdownWait.found) {
          tapNode(adbPath, serial, dropdownWait.found);
          await sleep(2500);
        }
      }
    }
  }

  // Verificar vista de Explorar (Mapa / Lista) y alternar entre ambas
  const exploreWait = await waitForNode(adbPath, serial, /^Mapa$|^Lista$|^Cambiar$/i, 14000);
  assert(exploreWait.found, "No se detectaron los controles de Explorar (Mapa / Lista).");
  saveScreenshot(adbPath, serial, "02-explorar-mapa.png");

  const listTab = findNodeByText(exploreWait.nodes, /^Lista$/i);
  if (listTab) {
    tapNode(adbPath, serial, listTab);
    await sleep(1800);
    saveScreenshot(adbPath, serial, "03-explorar-lista.png");
  }

  const logcat = runAdb(adbPath, serial, ["logcat", "-d", "-t", "200"]);
  const hasFatalCrash = /FATAL EXCEPTION|ReactNativeJS.*Unhandled/i.test(logcat);
  assert.equal(
    hasFatalCrash,
    false,
    "Se detectó una excepción fatal en logcat durante la ejecución en el dispositivo.",
  );

  console.log(
    `[6/6] Flujo E2E en dispositivo físico COMPLETADO SIN ERRORES. Evidencias guardadas en: ${EVIDENCE_DIR}`,
  );
}

main().catch((err) => {
  console.error("ERROR en prueba automatizada de dispositivo:", err.message || err);
  process.exit(1);
});
