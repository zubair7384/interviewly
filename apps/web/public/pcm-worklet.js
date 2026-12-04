// Audio thread: forwards each 128-sample block of the first input channel to the capture window.
// The AudioContext runs at 16 kHz, so no resampling is needed here.
class PcmTap extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch && ch.length) this.port.postMessage(ch.slice(0));
    return true;
  }
}
registerProcessor('pcm-tap', PcmTap);
