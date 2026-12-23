// Plays a short piece of a track at whatever speed the platter is turning, backwards too, which nothing built into a browser can do.
class Scratch extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'speed', defaultValue: 0, minValue: -8, maxValue: 8 }]; }

  constructor() {
    super();
    this.data = null;
    this.at = 0;
    this.port.onmessage = ({ data }) => { this.data = data; this.at = data.length / 2; };
  }

  process(_inputs, [out], { speed }) {
    const d = this.data, ch = out[0];
    if (!d) return true;
    for (let i = 0; i < ch.length; i++) {
      const v = speed.length > 1 ? speed[i] : speed[0];
      this.at = (this.at + v + d.length) % d.length;
      const k = Math.floor(this.at), next = d[(k + 1) % d.length];
      // A record is louder the faster it moves, and silent when it is held still.
      ch[i] = (d[k] + (next - d[k]) * (this.at - k)) * Math.min(1, Math.abs(v) * 1.5);
    }
    return true;
  }
}
registerProcessor('scratch', Scratch);
