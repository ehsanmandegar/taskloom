import {useEffect, useRef} from 'react';
import {subscribeLive} from './live.js';

// Batch bursts, retaining a trailing refresh if a change arrives during a request.
export function useLive(topics, refresh, enabled = true, project = '', delay = 450) {
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    if (!enabled) return;
    const wanted = topics.split(' ');
    const pending = new Set();
    let timer, running = false, disposed = false, retried = false;
    function schedule() {
      if (!disposed && !running && !timer && pending.size) timer = setTimeout(flush, delay);
    }
    async function flush() {
      timer = null;
      if (disposed || document.hidden) return;
      const changes = new Set(pending);
      pending.clear();
      running = true;
      try {
        await latest.current(changes, () => !disposed);
      } catch {
        if (!disposed && !retried) {
          retried = true;
          pending.add('sync');
          timer = setTimeout(flush, 15000);
        }
      } finally {
        running = false;
        schedule();
      }
    }
    const unsubscribe = subscribeLive((incoming, projects) => {
      const all = incoming.includes('sync') || incoming.includes('access');
      if (!all && project && !projects.includes(project)) return;
      if (!all && !incoming.some(topic => wanted.includes(topic))) return;
      if (retried) {
        clearTimeout(timer);
        timer = null;
        retried = false;
      }
      for (const topic of incoming) if (all || wanted.includes(topic)) pending.add(topic);
      schedule();
    });
    return () => {
      disposed = true;
      clearTimeout(timer);
      unsubscribe();
    };
  }, [topics, enabled, project, delay]);
}
