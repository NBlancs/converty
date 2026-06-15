import { app as _, BrowserWindow as U, ipcMain as j, dialog as Y, shell as I, Menu as Q } from "electron";
import { pathToFileURL as W, fileURLToPath as Z } from "node:url";
import p from "node:path";
import d from "node:fs";
import P from "p-queue";
import { PDFDocument as C } from "pdf-lib";
import ee from "sharp";
import { execFile as V } from "node:child_process";
import L from "mammoth";
import * as g from "xlsx";
import q from "fluent-ffmpeg";
import z from "ffmpeg-static";
import * as B from "archiver";
import te from "unzipper";
async function ie(i, s, a) {
  const e = await C.create();
  for (let t = 0; t < i.length; t++) {
    const l = i[t], o = await d.promises.readFile(l), c = await C.load(o);
    (await e.copyPages(c, c.getPageIndices())).forEach((f) => e.addPage(f)), a && a(Math.round((t + 1) / i.length * 100));
  }
  const r = await e.save();
  await d.promises.writeFile(s, r);
}
async function se(i, s, a = {}, e) {
  const r = await d.promises.readFile(i), t = await C.load(r), l = t.getPageCount(), o = [], c = p.basename(i, p.extname(i));
  let n = [];
  if (a.range) {
    const f = a.range.split(",");
    for (const u of f) {
      const m = u.trim();
      if (m.includes("-")) {
        const [w, y] = m.split("-"), v = parseInt(w, 10) - 1, E = parseInt(y, 10) - 1;
        for (let F = v; F <= E; F++)
          F >= 0 && F < l && n.push(F);
      } else {
        const w = parseInt(m, 10) - 1;
        w >= 0 && w < l && n.push(w);
      }
    }
  } else
    for (let f = 0; f < l; f++)
      n.push(f);
  if (n = Array.from(new Set(n)).sort((f, u) => f - u), a.range) {
    const f = await C.create();
    (await f.copyPages(t, n)).forEach((y) => f.addPage(y));
    const m = p.join(s, `${c}_extracted.pdf`), w = await f.save();
    await d.promises.writeFile(m, w), o.push(m), e && e(100);
  } else
    for (let f = 0; f < n.length; f++) {
      const u = n[f], m = await C.create(), [w] = await m.copyPages(t, [u]);
      m.addPage(w);
      const y = p.join(s, `${c}_page_${u + 1}.pdf`), v = await m.save();
      await d.promises.writeFile(y, v), o.push(y), e && e(Math.round((f + 1) / n.length * 100));
    }
  return o;
}
async function ne(i, s, a) {
  const e = await import("./pdf-B9LXqdED.js");
  e.GlobalWorkerOptions.workerSrc = W(
    p.join(process.env.APP_ROOT || "", "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs")
  ).toString();
  const r = new Uint8Array(await d.promises.readFile(i)), l = await e.getDocument({ data: r }).promise, o = l.numPages;
  let c = "";
  for (let n = 1; n <= o; n++) {
    const m = (await (await l.getPage(n)).getTextContent()).items.map((w) => w.str).join(" ");
    c += `--- Page ${n} ---
${m}

`, a && a(Math.round(n / o * 100));
  }
  await d.promises.writeFile(s, c, "utf8");
}
async function re(i, s, a) {
  const e = await import("./pdf-B9LXqdED.js");
  e.GlobalWorkerOptions.workerSrc = W(
    p.join(process.env.APP_ROOT || "", "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs")
  ).toString();
  const r = await import("docx"), { Document: t, Packer: l, Paragraph: o, TextRun: c } = r;
  a && a(5);
  const n = new Uint8Array(await d.promises.readFile(i)), u = await e.getDocument({ data: n }).promise, m = u.numPages;
  a && a(10);
  const w = [];
  for (let k = 1; k <= m; k++) {
    const H = await (await u.getPage(k)).getTextContent(), $ = {};
    for (const b of H.items)
      if (b.str) {
        const S = Math.round(b.transform[5]);
        $[S] || ($[S] = []), $[S].push(b.str);
      }
    const K = Object.keys($).map(Number).sort((b, S) => S - b);
    w.push(new o({
      children: [
        new c({
          text: `--- Page ${k} ---`,
          bold: !0,
          color: "666666",
          size: 20
        })
      ],
      spacing: { before: 240, after: 120 }
    }));
    for (const b of K) {
      const S = $[b].join(" ").trim();
      S && w.push(new o({
        children: [
          new c({
            text: S,
            size: 24
          })
        ],
        spacing: {
          after: 100
        }
      }));
    }
    a && a(10 + Math.round(k / m * 80));
  }
  const y = new t({
    sections: [{
      properties: {},
      children: w
    }]
  });
  a && a(92);
  const v = await l.toBuffer(y);
  a && a(96);
  const E = Buffer.isBuffer(v) ? v : Buffer.from(v);
  if (await d.promises.writeFile(s, E), (await d.promises.stat(s)).size < 100)
    throw new Error("Generated DOCX file appears to be empty or corrupt");
  a && a(100);
}
async function ae(i, s, a, e = {}, r) {
  let t = ee(i);
  r && r(20), (e.width || e.height) && (t = t.resize({
    width: e.width || void 0,
    height: e.height || void 0,
    fit: "inside",
    withoutEnlargement: !0
  })), r && r(40), e.keepMetadata && (t = t.keepMetadata());
  const l = a.toLowerCase(), o = e.quality !== void 0 ? e.quality : 80;
  switch (r && r(60), l) {
    case "jpg":
    case "jpeg":
      t = t.jpeg({ quality: o, mozjpeg: !0 });
      break;
    case "png":
      const c = Math.min(9, Math.max(0, Math.floor((100 - o) / 10)));
      t = t.png({ compressionLevel: c, palette: !0 });
      break;
    case "webp":
      t = t.webp({ quality: o });
      break;
    case "avif":
      t = t.avif({ quality: o, effort: 3 });
      break;
    case "tiff":
      t = t.tiff({ quality: o });
      break;
    case "gif":
      t = t.gif();
      break;
  }
  r && r(80), await t.toFile(s), r && r(100);
}
function oe() {
  return new Promise((i) => {
    V("soffice", ["--version"], (s) => {
      if (!s)
        i(!0);
      else {
        const e = [
          "C:\\Program Files\\LibreOffice\\program\\soffice.exe",
          "C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe"
        ].some((r) => d.existsSync(r));
        i(e);
      }
    });
  });
}
function ce(i, s, a) {
  return new Promise((e, r) => {
    let t = "soffice";
    const l = [
      "C:\\Program Files\\LibreOffice\\program\\soffice.exe",
      "C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe"
    ];
    for (const n of l)
      if (d.existsSync(n)) {
        t = n;
        break;
      }
    const o = p.basename(i, p.extname(i));
    V(t, [
      "--headless",
      "--convert-to",
      a,
      "--outdir",
      s,
      i
    ], (n) => {
      if (n)
        return r(n);
      const f = p.join(s, `${o}.${a}`);
      e(f);
    });
  });
}
async function fe(i, s, a, e) {
  const r = p.extname(i).toLowerCase(), t = a.toLowerCase(), l = p.dirname(s);
  if (e && e(10), ["xlsx", "csv", "json"].includes(t) && [".xlsx", ".csv", ".json"].includes(r)) {
    e && e(30);
    let c;
    if (r === ".json") {
      const n = await d.promises.readFile(i, "utf8"), f = JSON.parse(n);
      c = g.utils.book_new();
      const u = Array.isArray(f) ? g.utils.json_to_sheet(f) : g.utils.json_to_sheet([f]);
      g.utils.book_append_sheet(c, u, "Sheet1");
    } else
      c = g.readFile(i);
    if (e && e(60), t === "csv") {
      const n = c.SheetNames[0], f = c.Sheets[n], u = g.utils.sheet_to_csv(f);
      await d.promises.writeFile(s, u, "utf8");
    } else if (t === "json") {
      const n = c.SheetNames[0], f = c.Sheets[n], u = g.utils.sheet_to_json(f);
      await d.promises.writeFile(s, JSON.stringify(u, null, 2), "utf8");
    } else t === "xlsx" && g.writeFile(c, s);
    e && e(100);
    return;
  }
  if (r === ".docx" && ["html", "md", "txt"].includes(t)) {
    if (e && e(40), t === "html") {
      const c = await L.convertToHtml({ path: i });
      await d.promises.writeFile(s, c.value, "utf8");
    } else if (t === "md") {
      const c = await L.convertToMarkdown({ path: i });
      await d.promises.writeFile(s, c.value, "utf8");
    } else if (t === "txt") {
      const c = await L.extractRawText({ path: i });
      await d.promises.writeFile(s, c.value, "utf8");
    }
    e && e(100);
    return;
  }
  if ([".docx", ".odt", ".rtf", ".xlsx", ".pptx", ".txt"].includes(r) && t === "pdf") {
    if (!await oe())
      throw new Error("LibreOffice (soffice) is required on the system path to convert documents to PDF.");
    e && e(50);
    const n = await ce(i, l, "pdf");
    n !== s && d.existsSync(n) && await d.promises.rename(n, s), e && e(100);
    return;
  }
  throw new Error(`Unsupported document conversion: ${r} to ${t}`);
}
if (z) {
  const i = z.replace("app.asar", "app.asar.unpacked");
  q.setFfmpegPath(i);
}
const O = /* @__PURE__ */ new Map();
function le(i, s, a, e, r = {}, t) {
  return new Promise((l, o) => {
    const c = e.toLowerCase();
    let n = q(s);
    O.set(i, n), r.audioOnly || ["mp3", "wav", "ogg", "flac", "aac", "m4a"].includes(c) ? (n = n.noVideo(), r.bitrate && (n = n.audioBitrate(r.bitrate))) : (r.bitrate && (n = n.videoBitrate(r.bitrate)), r.fps && (n = n.fps(r.fps)), r.scale && (n = n.videoFilters(`scale=${r.scale}`))), c === "gif" && (n = n.outputOption("-vf", "fps=10,scale=480:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse")), n.output(a).on("start", (f) => {
      console.log(`Spawned FFmpeg with command: ${f}`), t && t(0);
    }).on("progress", (f) => {
      if (f.percent !== void 0 && t) {
        const u = Math.round(f.percent);
        t(Math.min(99, Math.max(0, u)));
      }
    }).on("end", () => {
      O.delete(i), t && t(100), l();
    }).on("error", (f) => {
      O.delete(i), f.message && f.message.includes("ffmpeg was killed with signal SIGKILL") ? o(new Error("Conversion was canceled by user.")) : o(f);
    }).run();
  });
}
function de(i) {
  const s = O.get(i);
  return s ? (s.kill("SIGKILL"), O.delete(i), !0) : !1;
}
function ue(i, s, a = "zip", e) {
  return new Promise((r, t) => {
    const l = d.createWriteStream(s), c = (B.default || B)(a, {
      zlib: { level: 9 }
      // Maximum compression
    });
    l.on("close", () => {
      e && e(100), r();
    }), c.on("warning", (n) => {
      n.code === "ENOENT" ? console.warn(n) : t(n);
    }), c.on("error", (n) => {
      t(n);
    }), c.on("progress", (n) => {
      if (e && n.entries.total > 0) {
        const f = Math.round(n.entries.processed / n.entries.total * 100);
        e(Math.min(99, Math.max(0, f)));
      }
    }), c.pipe(l);
    for (const n of i) {
      if (!d.existsSync(n)) continue;
      const f = d.statSync(n), u = p.basename(n);
      f.isDirectory() ? c.directory(n, u) : c.file(n, { name: u });
    }
    c.finalize();
  });
}
function pe(i, s, a) {
  return new Promise((e, r) => {
    a && a(10), d.existsSync(s) || d.mkdirSync(s, { recursive: !0 }), a && a(30), d.createReadStream(i).pipe(te.Extract({ path: s })).on("close", () => {
      a && a(100), e();
    }).on("error", (t) => {
      r(t);
    });
  });
}
function M(i, s = 0) {
  let a = "";
  const e = " ".repeat(s);
  if (Array.isArray(i))
    for (const r of i)
      if (typeof r == "object" && r !== null) {
        const t = M(r, s + 2).trimStart();
        a += `${e}- ${t}`;
      } else
        a += `${e}- ${r}
`;
  else if (typeof i == "object" && i !== null)
    for (const [r, t] of Object.entries(i))
      typeof t == "object" && t !== null ? a += `${e}${r}:
${M(t, s + 2)}` : a += `${e}${r}: ${t}
`;
  else
    a += `${e}${i}
`;
  return a;
}
function me(i) {
  const s = i.split(`
`), a = {}, e = [{ indent: -1, obj: a }];
  for (let r of s) {
    const t = r.trim();
    if (!t || t.startsWith("#")) continue;
    const l = r.length - r.trimStart().length;
    for (; e.length > 1 && e[e.length - 1].indent >= l; )
      e.pop();
    const o = e[e.length - 1].obj;
    if (t.startsWith("-")) {
      const c = t.slice(1).trim();
      if (!Array.isArray(o)) {
        const f = e[e.length - 1];
        f.key && !Array.isArray(f.obj[f.key]) && (f.obj[f.key] = []);
      }
      const n = e[e.length - 1].key ? e[e.length - 1].obj[e[e.length - 1].key] : o;
      if (c.includes(":")) {
        const [f, ...u] = c.split(":"), m = f.trim(), w = u.join(":").trim(), y = { [m]: w ? D(w) : {} };
        n.push(y), e.push({ indent: l, obj: y, key: m });
      } else
        n.push(D(c));
    } else if (t.includes(":")) {
      const [c, ...n] = t.split(":"), f = c.trim(), u = n.join(":").trim();
      u ? o[f] = D(u) : (o[f] = {}, e.push({ indent: l, obj: o, key: f }));
    }
  }
  return a;
}
function D(i) {
  if (i === "true") return !0;
  if (i === "false") return !1;
  if (i === "null") return null;
  const s = Number(i);
  return !isNaN(s) && i !== "" ? s : i.startsWith('"') && i.endsWith('"') || i.startsWith("'") && i.endsWith("'") ? i.slice(1, -1) : i;
}
async function we(i, s, a, e) {
  const r = p.extname(i).toLowerCase(), t = a.toLowerCase();
  e && e(20);
  let l;
  if (r === ".json") {
    const o = await d.promises.readFile(i, "utf8");
    l = JSON.parse(o);
  } else if (r === ".yaml" || r === ".yml") {
    const o = await d.promises.readFile(i, "utf8");
    l = me(o);
  } else if (r === ".csv") {
    const o = g.readFile(i), c = o.SheetNames[0];
    l = g.utils.sheet_to_json(o.Sheets[c]);
  } else
    throw new Error(`Unsupported data source format: ${r}`);
  if (e && e(60), t === "json")
    await d.promises.writeFile(s, JSON.stringify(l, null, 2), "utf8");
  else if (t === "yaml" || t === "yml") {
    const o = M(l);
    await d.promises.writeFile(s, o, "utf8");
  } else if (t === "csv") {
    const o = g.utils.book_new(), c = Array.isArray(l) ? g.utils.json_to_sheet(l) : g.utils.json_to_sheet([l]);
    g.utils.book_append_sheet(o, c, "Sheet1");
    const n = g.utils.sheet_to_csv(c);
    await d.promises.writeFile(s, n, "utf8");
  } else
    throw new Error(`Unsupported data target format: ${t}`);
  e && e(100);
}
const J = p.dirname(Z(import.meta.url));
process.env.APP_ROOT = p.join(J, "..");
const A = process.env.VITE_DEV_SERVER_URL, Ee = p.join(process.env.APP_ROOT, "dist-electron"), G = p.join(process.env.APP_ROOT, "dist");
process.env.VITE_PUBLIC = A ? p.join(process.env.APP_ROOT, "public") : G;
let h;
const he = new P({ concurrency: 2 }), N = p.join(_.getPath("userData"), "converty_settings.json");
let x = {
  outputFolder: "",
  history: []
};
function R() {
  try {
    if (x.outputFolder || (x.outputFolder = _.getPath("downloads")), d.existsSync(N)) {
      const i = d.readFileSync(N, "utf-8"), s = JSON.parse(i);
      x = { ...x, ...s };
    }
  } catch (i) {
    console.error("Failed to load settings:", i);
  }
}
function T() {
  try {
    d.writeFileSync(N, JSON.stringify(x, null, 2), "utf-8");
  } catch (i) {
    console.error("Failed to save settings:", i);
  }
}
function X() {
  R(), Q.setApplicationMenu(null), h = new U({
    width: 1e3,
    height: 700,
    minWidth: 800,
    minHeight: 600,
    icon: p.join(process.env.VITE_PUBLIC, "Converty.png"),
    webPreferences: {
      preload: p.join(J, "preload.mjs"),
      nodeIntegration: !1,
      contextIsolation: !0
    }
  }), h.webContents.on("did-finish-load", () => {
    h == null || h.webContents.send("main-process-message", (/* @__PURE__ */ new Date()).toLocaleString());
  }), A ? h.loadURL(A) : h.loadFile(p.join(G, "index.html"));
}
_.on("window-all-closed", () => {
  process.platform !== "darwin" && (_.quit(), h = null);
});
_.on("activate", () => {
  U.getAllWindows().length === 0 && X();
});
_.whenReady().then(X);
j.handle("select-output-folder", async () => {
  if (!h) return null;
  const i = await Y.showOpenDialog(h, {
    properties: ["openDirectory"]
  });
  return i.canceled || (x.outputFolder = i.filePaths[0], T()), x.outputFolder;
});
j.handle("get-output-folder", () => (R(), x.outputFolder));
j.handle("get-history", () => x.history);
j.handle("clear-history", () => (x.history = [], T(), !0));
j.handle("open-path", async (i, s) => {
  try {
    if (d.existsSync(s))
      return I.showItemInFolder(s), !0;
    const a = p.dirname(s);
    return d.existsSync(a) ? (await I.openPath(a), !0) : !1;
  } catch (a) {
    return console.error("Failed to open path:", a), !1;
  }
});
j.handle("cancel-conversion", async (i, s) => de(s));
j.handle("start-conversion", async (i, { jobId: s, filePath: a, targetFormat: e, options: r }) => {
  R();
  const t = p.extname(a).toLowerCase(), l = e.toLowerCase(), o = p.basename(a, t);
  let c = "";
  l === "extract" ? c = (r == null ? void 0 : r.extractDir) || p.join(x.outputFolder, `${o}_extracted`) : c = p.join(x.outputFolder, `${o}_converted.${l}`);
  const n = p.dirname(c);
  d.existsSync(n) || d.mkdirSync(n, { recursive: !0 });
  const f = async () => {
    try {
      console.log(`Starting job ${s} for ${a} -> ${e}`), await ye(s, a, l, r || {}, c, (w) => {
        h && !h.isDestroyed() && h.webContents.send("conversion-progress", { jobId: s, progress: w, status: "converting" });
      });
      const m = {
        id: s,
        fileName: p.basename(a),
        sourcePath: a,
        outputPath: c,
        targetFormat: e,
        status: "completed",
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      };
      return x.history.unshift(m), T(), h && !h.isDestroyed() && h.webContents.send("conversion-progress", { jobId: s, progress: 100, status: "completed", outputPath: c }), { success: !0, outputPath: c };
    } catch (u) {
      console.error(`Error in job ${s}:`, u);
      const m = {
        id: s,
        fileName: p.basename(a),
        sourcePath: a,
        outputPath: c,
        targetFormat: e,
        status: "failed",
        timestamp: (/* @__PURE__ */ new Date()).toISOString(),
        error: u.message || String(u)
      };
      return x.history.unshift(m), T(), h && !h.isDestroyed() && h.webContents.send("conversion-progress", { jobId: s, progress: 0, status: "failed", error: u.message || String(u) }), { success: !1, error: u.message || String(u) };
    }
  };
  return he.add(f), { success: !0, queued: !0 };
});
async function ye(i, s, a, e, r, t) {
  const l = p.extname(s).toLowerCase(), o = a.toLowerCase(), c = l === ".jpeg" ? ".jpg" : l, n = o === "jpeg" ? ".jpg" : `.${o}`;
  if (c === n)
    throw new Error(`Cannot convert ${l} to the same format (${o})`);
  if (l === ".pdf") {
    if (o === "txt")
      return ne(s, r, t);
    if (o === "docx")
      return re(s, r, t);
    if (o === "pdf") {
      if (e.merge) {
        const v = e.filesToMerge || [s];
        return ie(v, r, t);
      }
      const y = p.dirname(r);
      return se(s, y, { range: e.range }, t);
    }
  }
  const f = [".png", ".jpg", ".jpeg", ".webp", ".avif", ".tiff", ".gif", ".bmp", ".heic"];
  if (f.includes(l) && f.includes(`.${o}`))
    return ae(s, r, o, e, t);
  if ([".docx", ".odt", ".rtf", ".xlsx", ".csv", ".json", ".pptx", ".txt"].includes(l) && ["xlsx", "csv", "json", "html", "md", "txt", "pdf"].includes(o))
    return fe(s, r, o, t);
  const m = [".mp4", ".mkv", ".webm", ".mov", ".avi", ".mp3", ".wav", ".ogg", ".flac", ".aac", ".m4a", ".gif"];
  if (m.includes(l) && m.includes(`.${o}`))
    return le(i, s, r, o, e, t);
  if (o === "zip" || o === "tar") {
    const y = e.filesToCompress || [s];
    return ue(y, r, o, t);
  }
  if (l === ".zip" && o === "extract") {
    const y = e.extractDir || p.join(p.dirname(r), `${p.basename(s, ".zip")}_extracted`);
    return pe(s, y, t);
  }
  if ([".json", ".yaml", ".yml", ".csv"].includes(l) && ["json", "yaml", "yml", "csv"].includes(o))
    return we(s, r, o, t);
  throw new Error(`Unsupported conversion from ${l} to ${a}`);
}
export {
  Ee as MAIN_DIST,
  G as RENDERER_DIST,
  A as VITE_DEV_SERVER_URL
};
