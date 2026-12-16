// Reuse each canvas PNG's compressed scanlines. APNG adds frame timing and
// sequence numbers but does not alter the sampled canvas pixels.
const createAPNG = (() => {
  const crcTable = Uint32Array.from({length:256}, (_, n) => {
    for (let i = 0; i < 8; i++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1;
    return n;
  });

  function chunk(name, data) {
    const bytes = new Uint8Array(data.length + 12);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, data.length);
    for (let i = 0; i < 4; i++) bytes[i + 4] = name.charCodeAt(i);
    bytes.set(data, 8);
    let crc = 0xffffffff;
    for (let i = 4; i < bytes.length - 4; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ bytes[i]) & 255];
    view.setUint32(bytes.length - 4, ~crc);
    return bytes;
  }

  return (canvas, count) => {
    const parts = [];
    let sequence = 0;
    async function frame(delay) {
      const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!png) throw new Error('无法编码 PNG 帧，请调低画质后重试');
      const buffer = await png.arrayBuffer();
      const view = new DataView(buffer);
      const bytes = new Uint8Array(buffer);
      const first = sequence === 0;
      const chunks = [];
      if (first) {
        chunks.push(bytes.subarray(0, 33)); // PNG signature and IHDR
        const animation = new Uint8Array(8);
        new DataView(animation.buffer).setUint32(0, count); // zero plays means infinite
        chunks.push(chunk('acTL', animation));
      }
      const control = new Uint8Array(26);
      const fields = new DataView(control.buffer);
      fields.setUint32(0, sequence++);
      fields.setUint32(4, canvas.width);
      fields.setUint32(8, canvas.height);
      fields.setUint16(20, delay);
      fields.setUint16(22, 100);
      chunks.push(chunk('fcTL', control));
      for (let offset = 33; offset < bytes.length;) {
        const len = view.getUint32(offset);
        const end = offset + 12 + len;
        if (view.getUint32(offset + 4) === 0x49444154) { // IDAT
          if (first) chunks.push(bytes.subarray(offset, end));
          else {
            const data = new Uint8Array(len + 4);
            new DataView(data.buffer).setUint32(0, sequence++);
            data.set(bytes.subarray(offset + 8, end - 4), 4);
            chunks.push(chunk('fdAT', data));
          }
        }
        offset = end;
      }
      parts.push(new Blob(chunks));
    }
    return {
      frame,
      finish:() => new Blob([...parts, chunk('IEND', new Uint8Array())], {type:'image/apng'})
    };
  };
})();
