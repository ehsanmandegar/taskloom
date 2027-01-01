import React, {useEffect, useRef, useState} from 'react';
import {Search, Folder, ClipboardList, X} from 'lucide-react';
import {authJson} from './auth.js';
import {ModalShell} from './ui.jsx';

const normalize = value => value.toLowerCase().replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\s\u200c]+/g,' ');

export function CommandPalette({groups, searchData, onProject, onTask, onClose, t}) {
  const [query,setQuery] = useState('');
  const [cursor,setCursor] = useState(0);
  const [data,setData] = useState(null);
  const list = useRef(null);
  const term = normalize(query).trim();
  const load = Boolean(term && searchData && !data);
  useEffect(() => {
    if (!load) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const results = await Promise.allSettled(['/api/task-discovery/projects','/api/sdlc/tasks']
        .map(url => authJson(url,{signal:controller.signal})));
      if (controller.signal.aborted) return;
      const [projects,tasks] = results.map(result => Array.isArray(result.value) ? result.value : []);
      setData({projects,tasks,error:results.some(result => !Array.isArray(result.value))});
    },180);
    return () => {clearTimeout(timer); controller.abort()};
  },[load]);
  const options = groups.flatMap(group => group.items.map(item => ({...item,group:group.label})))
    .filter(item => normalize(item.label+' '+item.group).includes(term));
  if (term && data && searchData) {
    for (const project of data.projects) {
      if (normalize(project.name+' '+project.id).includes(term))
        options.push({id:'project-'+project.id,group:t('projects'),Icon:Folder,label:project.name,onSelect:()=>onProject(project.id)});
    }
    for (const task of data.tasks) {
      const id = task.base_task?.task_id;
      const name = task.title || task.base_task?.session_name || id;
      if (id && normalize(id+' '+name+' '+(task.project_config_id||'')).includes(term))
        options.push({id:'task-'+id,group:id,Icon:ClipboardList,label:name,onSelect:()=>onTask({taskId:id,projectId:task.project_config_id})});
    }
  }
  useEffect(()=>{list.current?.children[cursor]?.scrollIntoView?.({block:'nearest'})},[cursor]);
  function choose(item) {
    if (!item) return;
    onClose();
    item.onSelect();
  }
  function handleKey(event) {
    if (event.nativeEvent.isComposing || !options.length) return;
    if (event.key==='Enter') choose(options[cursor]);
    if (['ArrowDown','ArrowUp'].includes(event.key)) {
      event.preventDefault();
      setCursor(i=>(i+(event.key==='ArrowDown'?1:-1)+options.length)%options.length);
    }
  }
  return <ModalShell label={t('cmd_search')} onClose={onClose}>
    <div className="tl-command">
      <div className="tl-command-field"><Search size={18}/>
        <input role="combobox" aria-expanded="true" aria-controls="cmd-results" aria-activedescendant={options[cursor]?'cmd-'+cursor:undefined}
          aria-label={t('cmd_search')} placeholder={t('cmd_search')} value={query} onKeyDown={handleKey}
          onChange={event=>{setQuery(event.target.value);setCursor(0)}}/>
        <button className="tl-icon-btn" onClick={onClose} aria-label={t('dialog_cancel_button')}><X size={16}/></button>
      </div>
      <div role="listbox" id="cmd-results" ref={list}>
        {options.map(({id,Icon,label,group},i)=><button type="button" role="option" key={id} id={'cmd-'+i} tabIndex={-1}
          aria-selected={cursor===i} onClick={()=>choose(options[i])}><Icon size={16}/><bdi>{label}</bdi><small>{group}</small></button>)}
      </div>
      {load?<p role="status">{t('cmd_loading')}</p>:data?.error?<p role="alert">{t('cmd_error')}</p>:!options.length&&<p role="status">{t('cmd_empty')}</p>}
    </div>
  </ModalShell>;
}
