/* 印刷用データの書き出し（受注管理 staff.html で使う）
   ・複数のファイルを1つのZIPにまとめる（ブラウザの中だけで作る。外部には送らない）
   ・印刷用データを「ケースの形（角の丸み・カメラの穴）に切り抜いた透明PNG」にする
   ・注文内容の文字から、スマホの機種を見つける */
(function(){
  const T = []; for(let n = 0; n < 256; n++){ let c = n; for(let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; }
  const crc32 = u8 => { let c = 0xFFFFFFFF; for(let i = 0; i < u8.length; i++) c = T[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };

  /* ZIP（圧縮なし）。files＝[{name, data: Uint8Array}] */
  function makeZip(files){
    const enc = new TextEncoder(), parts = [], cd = []; let off = 0;
    const dt = new Date(), time = (dt.getHours() << 11) | (dt.getMinutes() << 5) | (dt.getSeconds() >> 1), date = ((dt.getFullYear() - 1980) << 9) | ((dt.getMonth() + 1) << 5) | dt.getDate();
    files.forEach(f => {
      const nm = enc.encode(f.name), crc = crc32(f.data), sz = f.data.length;
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true); h.setUint32(18, sz, true); h.setUint32(22, sz, true);
      h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), nm, f.data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true); c.setUint32(20, sz, true); c.setUint32(24, sz, true);
      c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      cd.push(new Uint8Array(c.buffer), nm); off += 30 + nm.length + sz;
    });
    const cdSize = cd.reduce((a, b) => a + b.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cdSize, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...cd, new Uint8Array(e.buffer)], { type: "application/zip" });
  }

  /* 注文内容の文字（例：スマホケース｜iPhone 16 Pro｜透明）から機種を見つける（長い名前を先に） */
  function modelOf(text){
    const M = window.LICO_MODELS; if(!M) return null;
    const all = []; (M.groups || []).forEach(g => (g.subs || []).forEach(s => (s.models || []).forEach(m => all.push(m))));
    all.sort((a, b) => b.n.length - a.n.length);
    const t = String(text || "").replace(/\s+/g, "").toLowerCase();
    return all.find(m => t.includes(m.n.replace(/\s+/g, "").toLowerCase())) || null;
  }

  /* 印刷用データを、ケースの形に切り抜いた透明PNGにする（角の丸み・カメラの穴は透明）。model＝modelOfの結果 */
  async function maskToCase(blob, model){
    const bmp = await createImageBitmap(blob), W = bmp.width, H = bmp.height, k = W / 1092;
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const c = cv.getContext("2d");
    const holes = (((window.LICO_MODELS || {}).shapes || {})[model && model.s] || []).map(([x, y, w, h, r]) => [x * 1092 * k, y * 1092 * k, w * 1092 * k, h * 1092 * k, r * 1092 * k]);
    c.beginPath(); c.roundRect(0, 0, W, H, 150 * k);
    holes.forEach(([x, y, w, h, r]) => c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)));
    c.clip("evenodd");
    c.drawImage(bmp, 0, 0);
    return await new Promise(res => cv.toBlob(res, "image/png"));
  }

  const safe = s => String(s || "").replace(/[\\/:*?"<>|\s]+/g, "_").slice(0, 60);
  const toU8 = async blob => new Uint8Array(await blob.arrayBuffer());
  const b64ToU8 = b64 => { const bin = atob(b64), u = new Uint8Array(bin.length); for(let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  function saveBlob(blob, name){
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }

  window.LICO_PRINT = { makeZip, crc32, modelOf, maskToCase, safe, toU8, b64ToU8, saveBlob };
})();
