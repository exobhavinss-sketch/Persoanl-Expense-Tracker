import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = process.cwd();

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const target = path.join(repoRoot, "src", `${specifier.slice(2)}.ts`);
      return { shortCircuit: true, url: pathToFileURL(target).href };
    }

    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      !path.extname(specifier) &&
      context.parentURL &&
      !context.parentURL.includes("/node_modules/")
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const target = path.join(parentDir, `${specifier}.ts`);
      return { shortCircuit: true, url: pathToFileURL(target).href };
    }

    return nextResolve(specifier, context);
  },
});

const {
  applyGrayscaleAndContrast,
  buildLocalTesseractWorkerOptions,
  calculateScaledDimensions,
  classifyOcrRuntimeError,
  LOCAL_TESSERACT_CORE_FILES,
  LOCAL_TESSERACT_CORE_PATH,
  LOCAL_TESSERACT_LANG_FILE,
  LOCAL_TESSERACT_LANG_PATH,
  LOCAL_TESSERACT_WORKER_PATH,
  mapTesseractStatusToProgress,
  MAX_RECEIPT_FILE_SIZE_BYTES,
  runReceiptOcr,
  TESSERACT_OEM_LSTM_ONLY,
  validateReceiptImageFile,
} = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/receipts/ocr/index.ts")).href
);

let passed = 0;
async function check(name, fn) {
  await fn();
  passed += 1;
}

function makeFakeFile(type, size, name = "receipt.png") {
  return { type, size, name };
}

// 1. Supported MIME types
await check("Supported MIME types (png, jpeg, jpg, webp) pass validation", () => {
  for (const mime of ["image/png", "image/jpeg", "image/jpg", "image/webp"]) {
    const res = validateReceiptImageFile(makeFakeFile(mime, 1024));
    assert.equal(res.ok, true, `Expected ${mime} to succeed`);
    assert.equal(res.mimeType, mime);
  }
  const uppercase = validateReceiptImageFile(makeFakeFile("IMAGE/PNG", 2048));
  assert.equal(uppercase.ok, true);
  assert.equal(uppercase.mimeType, "image/png");
});

// 2. Unsupported MIME types (PDF, SVG, GIF, empty)
await check("Unsupported MIME types (application/pdf, gif, svg, empty) are rejected cleanly", () => {
  for (const mime of ["application/pdf", "image/gif", "image/svg+xml", "text/plain", ""]) {
    const res = validateReceiptImageFile(makeFakeFile(mime, 2048));
    assert.equal(res.ok, false, `Expected ${mime} to fail`);
    assert.equal(res.error.code, "UNSUPPORTED_MIME_TYPE");
  }
});

// 3. File size validation (0 bytes, exact 10MB allowed, 10MB + 1 rejected)
await check("File size boundaries enforce >0 and <= 10 MB limit", () => {
  const emptyRes = validateReceiptImageFile(makeFakeFile("image/png", 0));
  assert.equal(emptyRes.ok, false);
  assert.equal(emptyRes.error.code, "EMPTY_FILE");

  const exactMax = validateReceiptImageFile(
    makeFakeFile("image/jpeg", MAX_RECEIPT_FILE_SIZE_BYTES),
  );
  assert.equal(exactMax.ok, true);

  const overMax = validateReceiptImageFile(
    makeFakeFile("image/jpeg", MAX_RECEIPT_FILE_SIZE_BYTES + 1),
  );
  assert.equal(overMax.ok, false);
  assert.equal(overMax.error.code, "FILE_TOO_LARGE");
});

// 4. Image scaling & proportions
await check("calculateScaledDimensions preserves proportions, caps width/height, and never upscales", () => {
  const small = calculateScaledDimensions(900, 1200);
  assert.deepEqual(small, { width: 900, height: 1200, wasResized: false });

  const wide = calculateScaledDimensions(3600, 2400, 1800, 3200);
  assert.equal(wide.width, 1800);
  assert.equal(wide.height, 1200);
  assert.equal(wide.wasResized, true);

  const ultraTall = calculateScaledDimensions(1800, 6400, 1800, 3200);
  assert.equal(ultraTall.width, 900);
  assert.equal(ultraTall.height, 3200);
  assert.equal(ultraTall.wasResized, true);

  assert.throws(() => calculateScaledDimensions(0, 100));
});

// 5. Image preprocessing pixel filter
await check("applyGrayscaleAndContrast converts RGBA pixels to BT.601 grayscale with contrast", () => {
  const pixels = new Uint8ClampedArray([255, 0, 0, 255, 240, 240, 240, 255]);
  applyGrayscaleAndContrast(pixels, 1.2);
  // First pixel (red) becomes grayscale (R === G === B) and darker than 128; alpha preserved
  assert.equal(pixels[0], pixels[1]);
  assert.equal(pixels[1], pixels[2]);
  assert.equal(pixels[3], 255);
  assert.ok(pixels[0] < 128);
  // Bright near-white gray shifts closer to white and remains clamped <= 255
  assert.equal(pixels[4], pixels[5]);
  assert.ok(pixels[4] > 240 && pixels[4] <= 255);
});

// 6. Local worker config & zero external CDN strings
await check("Worker configuration points exclusively to same-origin local paths and disables blobs/CDNs", () => {
  const opts = buildLocalTesseractWorkerOptions("http://localhost:3000");
  assert.equal(opts.workerPath, "http://localhost:3000/tesseract/worker.min.js");
  assert.equal(opts.corePath, "http://localhost:3000/tesseract/core");
  assert.equal(opts.langPath, "http://localhost:3000/tesseract/lang");
  assert.equal(opts.workerBlobURL, false);
  assert.equal(opts.gzip, true);
  assert.equal(opts.legacyCore, false);
  assert.equal(opts.legacyLang, false);
  assert.equal(opts.cacheMethod, "none");

  const rel = buildLocalTesseractWorkerOptions();
  assert.equal(rel.workerPath, LOCAL_TESSERACT_WORKER_PATH);
  assert.equal(rel.corePath, LOCAL_TESSERACT_CORE_PATH);
  assert.equal(rel.langPath, LOCAL_TESSERACT_LANG_PATH);

  const ocrSrcFiles = ["index.ts", "worker-config.ts", "image-preprocessor.ts", "types.ts"];
  for (const fname of ocrSrcFiles) {
    const content = fs.readFileSync(
      path.join(repoRoot, "src/lib/receipts/ocr", fname),
      "utf8",
    );
    assert.ok(!/cdn\.jsdelivr|unpkg\.com|cdnjs|tessdata/i.test(content), `Unexpected CDN ref in ${fname}`);
  }
});

// 7. Physical local asset verification in public/tesseract
await check("All self-hosted worker, core WASM.JS, and eng.traineddata.gz files exist cleanly in public/", () => {
  const workerFile = path.join(repoRoot, "public", LOCAL_TESSERACT_WORKER_PATH);
  assert.ok(fs.statSync(workerFile).size > 50_000, "worker.min.js should exist and be non-trivial");

  for (const coreName of LOCAL_TESSERACT_CORE_FILES) {
    const coreFile = path.join(repoRoot, "public", LOCAL_TESSERACT_CORE_PATH, coreName);
    assert.ok(fs.statSync(coreFile).size > 1_000_000, `${coreName} should exist and be > 1MB`);
  }

  const langFile = path.join(repoRoot, "public", LOCAL_TESSERACT_LANG_FILE);
  const langBuf = fs.readFileSync(langFile);
  assert.ok(langBuf.length > 1_000_000, "eng.traineddata.gz should be > 1MB");
  assert.equal(langBuf[0], 0x1f);
  assert.equal(langBuf[1], 0x8b);
});

// 8. Progress mapping & error classification
await check("Progress mapping and runtime error classification cover expected stages cleanly", () => {
  assert.equal(
    mapTesseractStatusToProgress({ status: "loading tesseract core", progress: 0.4 }).stage,
    "initializing_worker",
  );
  assert.equal(
    mapTesseractStatusToProgress({ status: "loading language traineddata", progress: 0.5 }).stage,
    "loading_language",
  );
  assert.equal(
    mapTesseractStatusToProgress({ status: "recognizing text", progress: 0.75 }).stage,
    "recognizing",
  );

  assert.equal(
    classifyOcrRuntimeError(new Error("Network error /tesseract/lang/eng.traineddata.gz"), "init").code,
    "MISSING_LANGUAGE_DATA",
  );
  assert.equal(
    classifyOcrRuntimeError(new Error("Failed to load TesseractCore WASM"), "init").code,
    "WASM_LOAD_FAILED",
  );
  assert.equal(
    classifyOcrRuntimeError(new Error("worker error"), "init").code,
    "WORKER_INIT_FAILED",
  );
  assert.equal(
    classifyOcrRuntimeError(new Error("unexpected fail"), "recognize").code,
    "RECOGNITION_FAILED",
  );
});

// 9. Browser-environment guard in Node.js (never runs server-side OCR)
await check("runReceiptOcr refuses execution in Node/Server environment cleanly", async () => {
  const res = await runReceiptOcr(makeFakeFile("image/png", 512));
  assert.equal(res.ok, false);
  assert.equal(res.error.code, "BROWSER_UNSUPPORTED");
});

// 10. Full mocked browser flow: progress, objectURL cleanup, canvas cleanup, worker terminate
function setupMockBrowserDom({ failImage = false } = {}) {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevImage = globalThis.Image;
  const prevCreateObjectUrl = URL.createObjectURL;
  const prevRevokeObjectUrl = URL.revokeObjectURL;

  const createdUrls = [];
  const revokedUrls = [];
  let createdCanvas = null;

  globalThis.window = { location: { origin: "http://localhost:3000" } };
  URL.createObjectURL = () => {
    const url = "blob:mock-receipt";
    createdUrls.push(url);
    return url;
  };
  URL.revokeObjectURL = (url) => {
    revokedUrls.push(url);
  };

  class MockImage {
    set src(_val) {
      queueMicrotask(() => {
        if (failImage) {
          this.onerror?.();
        } else {
          this.naturalWidth = 2400;
          this.naturalHeight = 3200;
          this.onload?.();
        }
      });
    }
  }
  globalThis.Image = MockImage;

  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, "canvas");
      createdCanvas = {
        width: 0,
        height: 0,
        getContext() {
          return {
            drawImage() {},
            getImageData(x, y, w, h) {
              return { data: new Uint8ClampedArray(w * h * 4) };
            },
            putImageData() {},
          };
        },
      };
      return createdCanvas;
    },
  };

  return {
    getUrls: () => ({ createdUrls, revokedUrls, createdCanvas }),
    restore() {
      globalThis.window = prevWindow;
      globalThis.document = prevDocument;
      globalThis.Image = prevImage;
      URL.createObjectURL = prevCreateObjectUrl;
      URL.revokeObjectURL = prevRevokeObjectUrl;
    },
  };
}

await check("Mocked browser OCR runs cleanly, emits progress, terminates worker, and revokes URL/canvas", async () => {
  const dom = setupMockBrowserDom();
  let terminateCalls = 0;
  let capturedOptions = null;
  let capturedOem = null;
  const stages = [];

  try {
    const res = await runReceiptOcr(makeFakeFile("image/png", 1024), {
      resolveOrigin: () => "http://localhost:3000",
      onProgress: (p) => stages.push(p.stage),
      workerFactory: async (lang, oem, opts) => {
        assert.equal(lang, "eng");
        capturedOem = oem;
        capturedOptions = opts;
        opts.logger?.({ status: "loading tesseract core", progress: 1 });
        opts.logger?.({ status: "loading language traineddata", progress: 1 });
        return {
          async recognize() {
            opts.logger?.({ status: "recognizing text", progress: 1 });
            return {
              data: {
                text: "MERCHANT: TEST STORE\nDATE: 18/12/2026\nTOTAL: INR 150.00",
                confidence: 92.4,
              },
            };
          },
          async terminate() {
            terminateCalls += 1;
          },
        };
      },
    });

    assert.equal(res.ok, true);
    assert.equal(res.confidence, 92.4);
    assert.equal(res.lineCount, 3);
    assert.equal(res.wordCount, 8);
    assert.equal(res.imageMeta.originalWidth, 2400);
    assert.equal(res.imageMeta.processedWidth, 1800);
    assert.equal(res.imageMeta.wasResized, true);
    assert.equal(capturedOem, TESSERACT_OEM_LSTM_ONLY);
    assert.equal(capturedOptions.workerPath, "http://localhost:3000/tesseract/worker.min.js");
    assert.equal(terminateCalls, 1);
    assert.deepEqual(dom.getUrls().revokedUrls, ["blob:mock-receipt"]);
    assert.equal(dom.getUrls().createdCanvas.width, 0);
    assert.equal(dom.getUrls().createdCanvas.height, 0);
    assert.ok(stages.includes("validating"));
    assert.ok(stages.includes("preprocessing"));
    assert.ok(stages.includes("initializing_worker"));
    assert.ok(stages.includes("loading_language"));
    assert.ok(stages.includes("recognizing"));
    assert.ok(stages.includes("completed"));
  } finally {
    dom.restore();
  }
});

// 11. Cancellation & corrupted image handling
await check("Cancellation aborts cleanly, terminates worker, and corrupted images return CORRUPTED_IMAGE", async () => {
  const dom = setupMockBrowserDom();
  let terminateCalls = 0;

  try {
    const controller = new AbortController();
    const resPromise = runReceiptOcr(makeFakeFile("image/png", 1024), {
      signal: controller.signal,
      workerFactory: async () => ({
        recognize: () =>
          new Promise((resolve) => {
            setTimeout(() => {
              resolve({ data: { text: "late", confidence: 50 } });
            }, 40);
          }),
        async terminate() {
          terminateCalls += 1;
        },
      }),
    });

    setTimeout(() => controller.abort(), 5);
    const cancelled = await resPromise;
    assert.equal(cancelled.ok, false);
    assert.equal(cancelled.error.code, "CANCELLED");
    assert.ok(terminateCalls >= 1);
  } finally {
    dom.restore();
  }

  const badDom = setupMockBrowserDom({ failImage: true });
  try {
    const corrupt = await runReceiptOcr(makeFakeFile("image/png", 1024));
    assert.equal(corrupt.ok, false);
    assert.equal(corrupt.error.code, "CORRUPTED_IMAGE");
    assert.deepEqual(badDom.getUrls().revokedUrls, ["blob:mock-receipt"]);
  } finally {
    badDom.restore();
  }
});

console.log(JSON.stringify({ passedTests: passed }));
