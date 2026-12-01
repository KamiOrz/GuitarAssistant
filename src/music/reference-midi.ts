import { noteOffMessage, noteOnMessage } from './note-reference.ts';

export function createReferenceMidi(onPorts: (outputs: MIDIOutput[], inputCount: number) => void,
  onNote: (note: number, held: boolean, input: string) => void) {
  const inputs = new Set<MIDIInput>();
  const held = new Map<string, Set<number>>();
  let access: MIDIAccess | undefined;
  let output: MIDIOutput | undefined;
  let request = 0;
  const sent = new Set<number>();

  function message(event: MIDIMessageEvent) {
    const port = event.currentTarget as MIDIInput;
    const data = event.data;
    if (!data) return;
    const on = noteOnMessage(data);
    const off = noteOffMessage(data);
    if (!on && !off) return;
    const { number, channel } = (on ?? off)!;
    const source = `${port.id}:${channel}`;
    const active = held.get(source) ?? new Set<number>();
    if (on) { active.add(number); held.set(source, active); }
    else {
      active.delete(number);
      if (!active.size) held.delete(source);
    }
    onNote(number, !!on, source);
  }

  function panic() {
    if (output) {
      try { for (const pitch of sent) output.send([0x80, pitch, 0]); } catch { /* port went away */ }
    }
    sent.clear();
  }

  function ports() {
    const incoming = new Set<MIDIInput>();
    access?.inputs.forEach((port) => {
      if (port.state !== 'connected') return;
      incoming.add(port);
      if (!inputs.has(port)) port.addEventListener('midimessage', message);
    });
    inputs.forEach((port) => {
      if (incoming.has(port)) return;
      port.removeEventListener('midimessage', message);
      held.forEach((active, source) => {
        if (!source.startsWith(port.id + ':')) return;
        active.forEach((note) => onNote(note, false, source));
        held.delete(source);
      });
      inputs.delete(port);
      void port.close().catch(() => {});
    });
    incoming.forEach((port) => inputs.add(port));
    const outputs: MIDIOutput[] = [];
    access?.outputs.forEach((port) => { if (port.state === 'connected') outputs.push(port); });
    if (output && !outputs.includes(output)) { panic(); output = undefined; }
    onPorts(outputs, inputs.size);
  }

  function disconnect() {
    request++;
    access?.removeEventListener('statechange', ports);
    access = undefined;
    const previous = output;
    panic();
    output = undefined;
    if (previous) void previous.close().catch(() => {});
    ports();
  }

  async function connect() {
    const version = ++request;
    let device;
    try {
      device = await navigator.requestMIDIAccess({ sysex: false });
    } catch (error) {
      if (version === request) throw error;
      return false;
    }
    if (version !== request) return false;
    access?.removeEventListener('statechange', ports);
    access = device;
    access.addEventListener('statechange', ports);
    ports();
    return true;
  }

  function selectOutput(id: string) {
    const next = access?.outputs.get(id);
    if (next === output) return;
    const previous = output;
    panic();
    output = next;
    if (previous) void previous.close().catch(() => {});
  }

  function send(number: number, pressed: boolean) {
    if (!output || number < 0 || number > 127) return;
    try {
      output.send([pressed ? 0x90 : 0x80, number, pressed ? 88 : 0]);
      if (pressed) sent.add(number);
      else sent.delete(number);
    } catch { panic(); output = undefined; }
  }
  return { connect, disconnect, selectOutput, send };
}
