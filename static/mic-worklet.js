// Runs in the browser's audio thread and passes the sound straight on to the engine, 256 samples at a time, about 5 milliseconds.
registerProcessor('pass-on', class extends AudioWorkletProcessor {
  constructor() {
    super();
    this.piece = new Float32Array(256);
    this.at = 0;
    this.port.onmessage = ({ ports }) => { [this.engine] = ports; };
  }
  process([[sound]]) {
    for (const v of sound ?? []) {
      this.piece[this.at++] = v;
      if (this.at === this.piece.length) { this.engine?.postMessage(this.piece); this.at = 0; }
    }
    return true;
  }
});
