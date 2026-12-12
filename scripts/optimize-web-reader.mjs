import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const webDir = resolve("dist/book/web");
const scheduleMarker = "md2book: coalesce reader layout requests";

function optimizeReaderScript(path) {
  let source = readFileSync(path, "utf8");
  if (source.includes(scheduleMarker)) return false;

  const measureDeclaration = "  function measure() {";
  if (!source.includes(measureDeclaration)) {
    throw new Error(`Reader script is missing measure(): ${path}`);
  }

  source = source.replace(
    measureDeclaration,
    `  // ${scheduleMarker}; font and load events otherwise trigger duplicate full-book layouts.
  let measureFrame = 0;
  function scheduleMeasure() {
    if (measureFrame) return;
    measureFrame = requestAnimationFrame(() => {
      measureFrame = 0;
      measure();
    });
  }

${measureDeclaration}`,
  );
  source = source.replace(
    "window.clearTimeout(resizeTimer);\n    resizeTimer = window.setTimeout(measure, 100);",
    "window.clearTimeout(resizeTimer);\n    resizeTimer = window.setTimeout(scheduleMeasure, 100);",
  );
  source = source.replace(
    "window.addEventListener(\"load\", measure);\n  document.fonts?.ready.then(measure);",
    "window.addEventListener(\"load\", scheduleMeasure);\n  document.fonts?.ready.then(scheduleMeasure);",
  );

  writeFileSync(path, source);
  return true;
}

const readerScripts = readdirSync(webDir).filter((name) => /^reader\..+\.js$/.test(name));
if (readerScripts.length !== 1) {
  throw new Error(`Expected one generated reader script, found ${readerScripts.length}`);
}

const changed = optimizeReaderScript(join(webDir, readerScripts[0]));
console.log(
  changed
    ? "Optimized reader layout scheduling without removing chapter content."
    : "Reader layout scheduling was already optimized.",
);
