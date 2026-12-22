import test from 'node:test';
import assert from 'node:assert/strict';
import {connectLive, subscribeLive} from './live.js';

test('single socket, no polling when ready, reconnect, visibility and logout', t => {
  const sockets = [], events = [];
  let expired = 0;
  const keys = ['window', 'document', 'WebSocket'];
  const original = keys.map(key => Object.getOwnPropertyDescriptor(globalThis, key));
  const restore = () => keys.forEach((key, index) => {
    if (original[index]) Object.defineProperty(globalThis, key, original[index]);
    else delete globalThis[key];
  });
  globalThis.window = Object.assign(new EventTarget(), {location:{href:'https://test.example/path'}});
  globalThis.document = Object.assign(new EventTarget(), {hidden:false});
  globalThis.WebSocket = class {
    constructor(url) { this.url = url; sockets.push(this); }
    send(data) { this.frame = JSON.parse(data); }
    message(type, topics) { this.onmessage({data:JSON.stringify({type, topics})}); }
    close(code = 1006) { this.onclose({code}); }
  };
  t.mock.timers.enable({apis:['setTimeout','setInterval']});
  const unsubscribe = subscribeLive(topics => events.push(topics));
  const stop = connectLive('', 'secret', () => expired++);
  t.after(() => {stop(); unsubscribe(); restore();});
  const first = sockets[0];
  assert.equal(first.url, 'wss://test.example/api/live');
  first.onopen();
  assert.deepEqual(first.frame, {token:'secret'});
  first.message('ready');
  for (let i=0; i<5; i++) {
    t.mock.timers.tick(20000);
    first.message('heartbeat');
  }
  assert.deepEqual(events, [['sync']]);
  assert.equal(sockets.length, 1);
  document.hidden = true;
  first.message('change', ['sdlc']);
  assert.equal(events.length, 1);
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  first.message('change', ['tasks']);
  assert.deepEqual(events.at(-1), ['tasks']);
  first.close();
  t.mock.timers.tick(1600);
  assert.equal(sockets.length, 2);
  sockets[1].message('ready');
  assert.deepEqual(events.at(-1), ['sync']);
  sockets[1].close(4401);
  t.mock.timers.tick(60000);
  assert.equal(expired, 1);
  assert.equal(sockets.length, 2);
});
