export function escapePrint(value: unknown) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
}

export const printScript =
  "document.getElementById('print').addEventListener('click',()=>window.print());";

export function printDocument({
  language,
  title,
  printLabel,
  content,
}: {
  language: string;
  title: string;
  printLabel: string;
  /** HTML built by an exporter that escapes all interpolated data. */
  content: string;
}) {
  return `<!doctype html><html lang="${escapePrint(language)}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapePrint(title)}</title><style>body{font:15px/1.6 system-ui;max-width:850px;margin:32px auto;padding:0 20px;color:#173e36}h1{font-size:28px}h2{font-size:20px}article{border-top:1px solid #bbb;padding:20px 0;break-inside:avoid;overflow-wrap:anywhere}a{color:inherit;overflow-wrap:anywhere}p{margin:8px 0}button{padding:12px 20px;cursor:pointer}.small{font-size:12px} @media print{button{display:none}body{margin:0;max-width:none;padding:0;font-size:12px;line-height:1.4}h1{font-size:19px}h2{font-size:15px}p{margin:3px 0}article{padding:10px 0}}</style><body><button id="print">${escapePrint(printLabel)}</button><h1>${escapePrint(title)}</h1>${content}<script>${printScript}</script></body></html>`;
}
