'use strict';
// Minimale, abhängigkeitsfreie WebSocket-Implementierung (RFC 6455)
const crypto = require('node:crypto');
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX = 64 * 1024;

function encode(payload, opcode = 1) {
  const p = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  const len = p.length;
  let h;
  if (len < 126) { h = Buffer.alloc(2); h[1] = len; }
  else if (len < 65536) { h = Buffer.alloc(4); h[1] = 126; h.writeUInt16BE(len, 2); }
  else { h = Buffer.alloc(10); h[1] = 127; h.writeBigUInt64BE(BigInt(len), 2); }
  h[0] = 0x80 | opcode;
  return Buffer.concat([h, p]);
}

class Conn {
  constructor(socket, handlers) {
    this.socket = socket; this.h = handlers; this.buf = Buffer.alloc(0); this.frag = []; this.fragLen = 0;
    this.alive = true; this.closed = false; this.tokens = 30; this.lastRefill = Date.now();
    socket.setNoDelay(true);
    socket.on('data', (d) => { this.buf = Buffer.concat([this.buf, d]); try { this.parse(); } catch { this.terminate(); } });
    socket.on('close', () => this.onClose());
    socket.on('error', () => this.terminate());
  }
  send(obj) { if (!this.closed) this.socket.write(encode(JSON.stringify(obj))); }
  ping() { if (!this.closed) this.socket.write(encode('', 9)); }
  terminate() { if (!this.closed) { this.socket.destroy(); this.onClose(); } }
  close(code = 1000) {
    if (this.closed) return;
    const b = Buffer.alloc(2); b.writeUInt16BE(code);
    this.socket.write(encode(b, 8)); this.socket.end();
  }
  onClose() { if (this.closed) return; this.closed = true; this.h.close?.(this); }
  allow() { // Rate-Limit: ~15 Nachrichten/s, Burst 30
    const now = Date.now();
    this.tokens = Math.min(30, this.tokens + ((now - this.lastRefill) / 1000) * 15);
    this.lastRefill = now;
    if (this.tokens < 1) return false;
    t
