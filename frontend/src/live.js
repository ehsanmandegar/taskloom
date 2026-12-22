const listeners = new Set();

export function subscribeLive(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit(topics, projects = []) {
  if (!document.hidden) listeners.forEach(listener => listener(topics, projects));
}

export function connectLive(api, token, unauthorized) {
  const url = new URL(api + '/api/live', window.location.href);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  let socket, retry, watchdog, fallback;
  let stopped = false, attempts = 0;

  function armFallback() {
    if (!fallback) fallback = setInterval(() => emit(['sync']), 30000);
  }
  function reconnect() {
    clearTimeout(watchdog);
    if (stopped) return;
    armFallback();
    retry = setTimeout(open, Math.min(30000, 1000 * 2 ** attempts++) + Math.random() * 500);
  }
  function checkConnection(ms) {
    clearTimeout(watchdog);
    watchdog = setTimeout(() => {
      const dead = socket;
      socket = null;
      dead?.close();
      reconnect();
    }, ms);
  }
  function open() {
    if (stopped || socket) return;
    let current;
    try {
      current = socket = new WebSocket(url.href);
    } catch {
      reconnect();
      return;
    }
    checkConnection(12000);
    current.onopen = () => {
      if (current === socket) current.send(JSON.stringify({token}));
    };
    current.onmessage = event => {
      if (current !== socket) return;
      const frame = JSON.parse(event.data);
      checkConnection(55000);
      if (frame.type === 'ready') {
        attempts = 0;
        clearInterval(fallback);
        fallback = null;
        emit(['sync']);
      } else if (frame.type === 'change') {
        emit(frame.topics, frame.projects);
      }
    };
    current.onclose = ({code}) => {
      if (current !== socket) return;
      socket = null;
      if (code === 4401) {
        stop();
        unauthorized();
      } else reconnect();
    };
  }
  function resume() {
    if (document.hidden) return;
    if (!socket) {
      clearTimeout(retry);
      open();
    } else emit(['sync']);
  }
  function stop() {
    stopped = true;
    clearTimeout(retry);
    clearTimeout(watchdog);
    clearInterval(fallback);
    document.removeEventListener('visibilitychange', resume);
    window.removeEventListener('online', resume);
    const old = socket;
    socket = null;
    old?.close();
  }
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('online', resume);
  armFallback();
  open();
  return stop;
}
