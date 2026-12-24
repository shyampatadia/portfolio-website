import { useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";

const PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/";
const file = `${import.meta.env.BASE_URL}resume.pdf`;
let loading = null;

// PDF.js is fetched only when someone switches to the classic view.
function loadPdf() {
  loading ||= new Promise((done, fail) => {
    if (window.pdfjsLib) return done();
    const script = Object.assign(document.createElement("script"), { src: `${PDFJS}pdf.min.js`, onload: done, onerror: fail });
    document.head.append(script);
  }).then(() => {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = `${PDFJS}pdf.worker.min.js`;
    return window.pdfjsLib.getDocument(file).promise;
  }).catch((error) => { loading = null; throw error; });
  return loading;
}

// The classic view: the pages of public/resume.pdf as they are, with their links working.
export function Paper() {
  const box = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [state, setState] = useState("loading");
  const [width, setWidth] = useState(0);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let timer;
    const watch = new ResizeObserver(([entry]) => { clearTimeout(timer); timer = setTimeout(() => setWidth(Math.min(900, Math.floor(entry.contentRect.width))), 120); });
    watch.observe(box.current);
    return () => { clearTimeout(timer); watch.disconnect(); };
  }, []);

  useEffect(() => {
    if (!width) return undefined;
    let stale = false;
    (async () => {
      try {
        const pdf = await loadPdf(), pages = [];
        for (let n = 1; n <= pdf.numPages; n++) {
          const page = await pdf.getPage(n);
          const view = page.getViewport({ scale: (width * zoom) / page.getViewport({ scale: 1 }).width });
          const sharp = Math.min(3, window.devicePixelRatio || 1), canvas = document.createElement("canvas"), sheet = document.createElement("div");
          canvas.width = view.width * sharp; canvas.height = view.height * sharp;
          canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", `Resume, page ${n} of ${pdf.numPages}. The PDF download has the text.`);
          sheet.className = "rs-sheet"; sheet.style.width = `${view.width}px`; sheet.append(canvas);
          await page.render({ canvasContext: canvas.getContext("2d"), viewport: view, transform: [sharp, 0, 0, sharp, 0, 0] }).promise;
          for (const note of await page.getAnnotations()) {
            if (!/^(https?|mailto):/i.test(note.url || "")) continue;
            const [x1, y1, x2, y2] = view.convertToViewportRectangle(note.rect), link = document.createElement("a");
            Object.assign(link, { href: note.url, target: "_blank", rel: "noreferrer" });
            link.setAttribute("aria-label", note.url.replace(/^mailto:/, "Email "));
            link.style.cssText = `left:${Math.min(x1, x2)}px;top:${Math.min(y1, y2)}px;width:${Math.abs(x2 - x1)}px;height:${Math.abs(y2 - y1)}px`;
            sheet.append(link);
          }
          if (stale) return;
          pages.push(sheet);
        }
        box.current.replaceChildren(...pages);
        setState("ready");
      } catch { if (!stale) setState("failed"); }
    })();
    return () => { stale = true; };
  }, [width, zoom, attempt]);

  return <section className="rs-paper" aria-label="Classic resume">
    {state === "ready" && <p className="rs-zoom">
      <button type="button" aria-label="Zoom out" disabled={zoom <= .75} onClick={() => setZoom(zoom - .25)}><Minus size={16} aria-hidden="true" /></button>
      <span aria-live="polite">{Math.round(zoom * 100)}%</span>
      <button type="button" aria-label="Zoom in" disabled={zoom >= 2.5} onClick={() => setZoom(zoom + .25)}><Plus size={16} aria-hidden="true" /></button>
    </p>}
    {state === "loading" && <p role="status">Loading the resume</p>}
    {state === "failed" && <p role="alert">The resume could not be shown here. <a href={file}>Open the PDF</a> or <button type="button" onClick={() => { setState("loading"); setAttempt(attempt + 1); }}>try again</button>.</p>}
    <div className="rs-sheets" ref={box} />
  </section>;
}
