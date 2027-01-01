import MyProfile from './personal_git.jsx';
import Skeleton from './skeleton.jsx';
import {connectLive} from './live.js';
import {useLive} from './use_live.jsx';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import ConversationHistory from './conversation_history.jsx';
import { UiTag } from './ui_tag';
import {createRoot} from 'react-dom/client';
import {Activity, Bell, Search, Settings, Palette, Bot, GitBranch, GitPullRequest, Play, CheckCircle2, XCircle, FileCode2, Code2, Eye, Terminal, GitCommit, Upload, Sparkles, Moon, Sun, Save, Trash2, MessageCircle, Send, Square, Copy, Plus, X, Folder, FolderOpen, File, ChevronLeft, RefreshCw, Menu, LayoutDashboard, ClipboardList, Users, BarChart3, ShieldCheck, LogOut, UserRound} from 'lucide-react';
import '@fontsource/vazirmatn/400.css';
import '@fontsource/vazirmatn/500.css';
import '@fontsource/vazirmatn/600.css';
import '@fontsource/vazirmatn/700.css';
import '@radix-ui/themes/styles.css';
import {Theme} from '@radix-ui/themes';
import * as Dialog from '@radix-ui/react-dialog';
import {DirectionProvider} from '@radix-ui/react-direction';
import {TranslationProvider, useTranslation} from './translation_context';
import {LanguageSelector} from './language_selector';
import { initializeLanguage, t, tf } from "./i18n";
import './styles.css';
import './design.css';
import './scrollbars.css';
import './selects.css';
import {confirmDialog, promptDialog, DialogHost, ModalShell} from './ui.jsx';
import {formatTime} from './timer.js';
import {getInitialTheme, nextTheme} from './theme.js';
import MarkdownPreview, {PrivateAsset} from './markdown.jsx';
import DashboardOverview from './dashboard.jsx';
import SdlcRoles from './sdlc_roles.jsx';
import GitTaskList from './git_tasks.jsx';
import ReleaseManagement, {GitPanel} from './release_management.jsx';
import {GitMerge, Package} from 'lucide-react';
import {KeyRound, Link2} from 'lucide-react';
import {storedAdminHeaders} from './releases.js';
import SDLCDashboard from './sdlc_dashboard.jsx';
import NotificationsBell from './notifications.jsx';
import ExecutionsPage from './executions.jsx';
import ProjectsPage from './projects.jsx';
import SettingsPage from './settings.jsx';
import ShortcutHelp from './shortcut_help.jsx';
import CreateTaskPage from './create_task.jsx';
import TeamAdminPanel, {AdminLoginModal} from './team_admin.jsx';
import {authHeaders, authJson, clearSession, hasAnyPermission, isSuperAdmin, isTeamAdmin, loadSession, revokeSession, saveSession} from './auth.js';

import './responsive.css';
import './controls.css';
import './task_detail.css';
import './design_tokens.css';
import './ui_kit.css';
import './shell.css';
import './pages.css';
import {CommandPalette} from './command_palette.jsx';
import {Badge, Kbd, SectionLabel, StatusDot, ToastProvider, Tooltip} from './ui_kit.jsx';

// Initialize language on app load
initializeLanguage();

const API = import.meta.env.VITE_API_URL || '';
const initial = {project_path:'', guide_paths:'', task_id:'', session_name:'', request:'', base_branch:'main', test_command:'', test_working_directory:'', test_setup_enabled:false, confirm_dirty_worktree:false, auto_commit:false, auto_generate_commit_message:false, auto_push:false, auto_merge_request:false, mcp_server_name:'', mcp_failure_mode:'warning', git_provider:'gitlab', agent_type:'codex'};
const agentLabelFor=value=>value==='claude'?'Claude':'Codex';
const defaultBaseBranch=path=>/(^|[\\/])dws[\\/]?$/i.test(path.trim())?'sandbox':'main';
const taskIdForBranch=value=>value.trim().replace(/^tasks\//,'');
const taskBranchFor=value=>taskIdForBranch(value); // the branch is named exactly like the task (DWS-1001)
const isTaskBranch=name=>/^tasks\//.test(name)||/^[A-Za-z][A-Za-z0-9]*-\d+$/.test(name);
const localDateTimeValue=(date=new Date())=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}T${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;
const scheduledTime=(value,language='fa')=>new Date(value).toLocaleString(language==='fa'?'fa-IR-u-nu-latn':'en-US',{dateStyle:'medium',timeStyle:'short'});
const workspaceStorageKey=()=> 'taskloom-workspaces-v2-'+(loadSession()?.user?.id || 'guest');
const newWorkspace=(index=1)=>({id:`workspace-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,7)}`,title:tf('main_tab_title', index),status:''});
const loadWorkspaces=()=>{try{const saved=JSON.parse(localStorage.getItem(workspaceStorageKey())||'null');if(Array.isArray(saved)&&saved.length)return saved.map(item=>({id:String(item.id),title:String(item.title||t('main_new_task')),status:''}))}catch{}return [{id:'primary',title:t('main_new_task'),status:''}]};
const loadWorkspaceState=id=>{try{return JSON.parse(localStorage.getItem(`${workspaceStorageKey()}-${id}-state`)||'{}')}catch{return {}}};
const apiError=(detail,fallback)=>{
  if(typeof detail==='string'&&detail.trim())return detail;
  if(Array.isArray(detail))return detail.map(item=>{const field=Array.isArray(item?.loc)?item.loc.slice(1).join(' / '):t('main_input_field');return `${field}: ${item?.msg||t('main_invalid_value')}`}).join(' | ')||fallback;
  if(typeof detail?.message==='string')return detail.message;
  return fallback;
};

function Clock(){
  const { t, language } = useTranslation();
  const [now,setNow]=useState(()=>new Date());
  useEffect(()=>{const timer=setInterval(()=>setNow(new Date()),1000);return()=>clearInterval(timer)},[]);
  return <time className="clock" dateTime={now.toISOString()} aria-label={t('current_time')}><small>{t('current_time')}</small><b dir="ltr">{formatTime(now, language)}</b></time>;
}

function DirectionalOutput({text}){
  return String(text??'').split('\n').map((line,index)=><span className="output-line" dir="auto" key={index}>{line||'\u200b'}</span>);
}

function TodoPanel({task,sessions,todoDraft,setTodoDraft,todoTarget,setTodoTarget,todoScheduledFor,setTodoScheduledFor,addTodo,sendTodo,removeTodo,busy,running}){
  const {language}=useTranslation();
  if(!task)return <section className="todo-modal-card todo-empty"><div className="card-title"><span>{t('upcoming_tasks')}</span><em>0</em></div><div className="empty"><div><MessageCircle size={30}/></div><h3>{t('main_todo_queue_ready')}</h3><p>{t('main_todo_queue_empty_hint')}</p></div></section>;
  const pending=task.todos?.filter(todo=>todo.status==='pending').length||0;
  return <section className="todo-modal-card" aria-label={t('main_todo_queue')}><div className="card-title"><span>{t('upcoming_tasks')}</span><em>{pending}</em></div><p className="todo-intro">{t('main_todo_intro')}</p>
    {!!task.todos?.length&&<div className="todo-list">{task.todos.map(todo=><article key={todo.id} className={`todo-item ${todo.status}`}><div className="todo-content"><p dir="auto">{todo.content}</p>{todo.scheduled_for&&<time className="todo-scheduled" dateTime={todo.scheduled_for}>{t('main_todo_run_time')} {scheduledTime(todo.scheduled_for, language)}</time>}<small>{todo.project_path} · {todo.branch} · {todo.session_id||t('main_no_session')}</small>{todo.error&&<small className="todo-error">{todo.error}</small>}</div><div><button type="button" onClick={()=>sendTodo(todo.id)} disabled={busy||running||!task.codex_thread_id||todo.status!=='pending'}>{t('main_send_now')}</button><button className="todo-delete" type="button" onClick={()=>removeTodo(todo.id)} disabled={busy} aria-label={t('main_delete_note')}><Trash2 size={14}/></button></div></article>)}</div>}
    <form className="todo-composer" onSubmit={addTodo}><textarea aria-label={t('main_todo_note')} value={todoDraft} onChange={e=>setTodoDraft(e.target.value)} rows="3" placeholder={t('main_todo_placeholder')} disabled={busy}/><button type="submit" disabled={!todoDraft.trim()||busy}>{t('main_add_to_queue')}</button></form>
    <div className="todo-target"><label>{t('main_target_session')}<select value={todoTarget.session_id} onChange={e=>setTodoTarget(current=>({...current,session_id:e.target.value}))}><option value="">{t('main_no_specific_session')}</option>{sessions.map(item=><option key={item.id} value={item.id}>{item.session_name||item.task_id}</option>)}</select></label><label>{t('create_task_step_project')}<input value={todoTarget.project_path} onChange={e=>setTodoTarget(current=>({...current,project_path:e.target.value}))}/></label><label>{t('git_tasks_col_branch')}<input value={todoTarget.branch} onChange={e=>setTodoTarget(current=>({...current,branch:e.target.value}))}/></label><label className="todo-schedule">{t('main_run_date_time')} <small>{t('main_optional_local_time')}</small><input type="datetime-local" value={todoScheduledFor} min={localDateTimeValue()} step="60" onChange={e=>setTodoScheduledFor(e.target.value)}/></label></div>
    {running&&<small className="todo-hint">{t('main_todo_auto_continue_hint')}</small>}
  </section>;
}

const languageFor=path=>{const extension=path?.split('.').pop()?.toLowerCase();return ({js:'javascript',jsx:'javascript',ts:'typescript',tsx:'typescript',py:'python',html:'html',css:'css',scss:'css',json:'json',md:'markdown',yml:'yaml',yaml:'yaml',toml:'toml',sh:'shell',ps1:'powershell'})[extension]||extension||'text'};
const extensionFor=path=>path?.split('.').pop()?.toLowerCase()||'';
const previewKindForPath=path=>['avif','bmp','gif','ico','jpeg','jpg','png','svg','webp'].includes(extensionFor(path))?'image':extensionFor(path)==='pdf'?'pdf':['docx','docm','dotx'].includes(extensionFor(path))?'word':'';
const syntaxPattern=/(\/\/.*|#.*|<!--[\s\S]*?-->|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:async|await|break|case|catch|class|const|continue|def|delete|do|elif|else|except|export|extends|false|finally|for|from|function|if|import|in|interface|let|new|null|pass|raise|return|switch|throw|true|try|type|undefined|var|while|with|yield)\b|\b\d+(?:\.\d+)?\b|[{}()[\].,;:+*\/%=<>!?&|~-]+)/g;
function SyntaxLine({line}){
  const pieces=[],matches=[...line.matchAll(syntaxPattern)];let cursor=0;
  matches.forEach((match,index)=>{if(match.index>cursor)pieces.push(<React.Fragment key={`t-${index}`}>{line.slice(cursor,match.index)}</React.Fragment>);const token=match[0],kind=/^(\/\/|#|<!--)/.test(token)?'comment':/^["'`]/.test(token)?'string':/^\d/.test(token)?'number':/^\w/.test(token)?'keyword':'operator';pieces.push(<span className={`syntax-${kind}`} key={`s-${index}`}>{token}</span>);cursor=match.index+token.length});
  if(cursor<line.length)pieces.push(line.slice(cursor));return pieces.length?pieces:'\u200b';
}
const lineIsChanged=(index,ranges=[])=>ranges.some(([start,end])=>index>=start&&index<end);
function CodePane({content,label,tone='',changedRanges=[]}){
  const {language}=useTranslation();
  const lines=String(content??'').split('\n');
  return <section className={`code-pane ${tone}`} aria-label={label}><header>{label}<small>{lines.length.toLocaleString(language==='fa'?'fa-IR':'en-US')} {t('main_line_count')}</small></header><div className="code-lines" dir="ltr">{lines.map((line,index)=><div className={`code-line ${lineIsChanged(index,changedRanges)?'changed':''}`} key={index}><span className="line-number">{index+1}</span><code><SyntaxLine line={line}/></code></div>)}</div></section>;
}
function DiffViewer({before,after,beforeChanges=[],afterChanges=[]}){
  return <div className="diff-editor"><CodePane content={before} label={t('main_diff_before')} tone="before" changedRanges={beforeChanges}/><CodePane content={after} label={t('main_diff_after')} tone="after" changedRanges={afterChanges}/></div>;
}
function FilePreview({selection,rawUrlFor}){
  if(selection.kind==='image')return <div className="media-preview"><PrivateAsset src={rawUrlFor(selection.path)} alt={selection.path}/></div>;
  if(selection.kind==='pdf')return <div className="media-preview pdf-preview"><PrivateAsset pdf src={rawUrlFor(selection.path)} title={tf('main_preview_named', selection.path)}/></div>;
  if(selection.kind==='word')return <article className="word-preview" dir="auto"><h1>{selection.path.split('/').pop()}</h1>{String(selection.content||'').split(/\n{2,}/).filter(Boolean).map((paragraph,index)=><p key={index}>{paragraph}</p>)}</article>;
  if(extensionFor(selection.path)==='md'&&selection.view==='preview')return <MarkdownPreview content={selection.content} path={selection.path} rawUrlFor={rawUrlFor}/>;
  return <CodePane content={selection.content} label={selection.path}/>;
}
function TreeNode({node,onOpen,selectedPath,depth=0}){
  const [open,setOpen]=useState(depth===0),isDirectory=node.type==='directory';
  return <div className="tree-node"><button type="button" className={`tree-row ${selectedPath===node.path?'selected':''}`} style={{paddingLeft:`${8+depth*13}px`}} onClick={()=>isDirectory?setOpen(value=>!value):onOpen(node.path)} title={node.path}>{isDirectory?<ChevronLeft className={open?'open':''} size={13}/>:<span className="tree-spacer"/>}{isDirectory?(open?<FolderOpen size={15}/>:<Folder size={15}/>):<File size={14}/>}<span>{node.name}</span></button>{isDirectory&&open&&<div>{node.children?.length?node.children.map(child=><TreeNode key={child.path} node={child} onOpen={onOpen} selectedPath={selectedPath} depth={depth+1}/>):<small className="empty-folder">{t('main_folder_empty')}</small>}</div>}</div>;
}
function WorkspaceSidebar({projectPath,refreshKey,active}){
  const {direction}=useTranslation();
  const [previewPending,setPreviewPending]=useState(false);
  const [section,setSection]=useState('files'),[tree,setTree]=useState([]),[rootName,setRootName]=useState(''),[changes,setChanges]=useState([]),[selection,setSelection]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[collapsed,setCollapsed]=useState(()=>window.innerWidth<=1520);
  const [previewWidth,setPreviewWidth]=useState(null),resizeState=useRef(null);
  async function loadWorkspace(){const project=projectPath.trim();if(!project){setTree([]);setChanges([]);setRootName('');return}setLoading(true);setError('');try{const query=encodeURIComponent(project),[treeResponse,changesResponse]=await Promise.all([fetch(`${API}/api/workspace/tree?project_path=${query}`,{headers:authHeaders()}),fetch(`${API}/api/workspace/changes?project_path=${query}`,{headers:authHeaders()})]),treeData=await treeResponse.json(),changesData=await changesResponse.json();if(!treeResponse.ok)throw Error(apiError(treeData.detail,t('main_load_project_files_failed')));if(!changesResponse.ok)throw Error(apiError(changesData.detail,t('main_load_git_changes_failed')));setTree(treeData.tree||[]);setRootName(treeData.root||'PROJECT');setChanges(changesData.changes||[])}catch(err){setError(err.message)}finally{setLoading(false)}}
  useEffect(()=>{setSelection(null)},[projectPath]);
  useEffect(()=>{if(!active)return;const timer=setTimeout(loadWorkspace,350);return()=>clearTimeout(timer)},[active,projectPath,refreshKey]);
  async function openFile(path){setPreviewPending(true);setError('');try{const response=await fetch(`${API}/api/workspace/file?project_path=${encodeURIComponent(projectPath)}&path=${encodeURIComponent(path)}`,{headers:authHeaders()}),data=await response.json();if(!response.ok)throw Error(apiError(data.detail,t('main_load_file_failed')));setSelection({mode:'file',...data,view:extensionFor(data.path)==='md'?'preview':'code'})}catch(err){setError(err.message)}finally{setPreviewPending(false)}}
  async function openChange(change){if(previewKindForPath(change.path))return openFile(change.path);setPreviewPending(true);setError('');try{const previous=change.previous_path?`&previous_path=${encodeURIComponent(change.previous_path)}`:'',response=await fetch(`${API}/api/workspace/diff?project_path=${encodeURIComponent(projectPath)}&path=${encodeURIComponent(change.path)}${previous}`,{headers:authHeaders()}),data=await response.json();if(!response.ok)throw Error(apiError(data.detail,t('main_load_file_diff_failed')));setSelection({mode:'diff',path:data.path,before:data.before,after:data.after,beforeChanges:data.before_changes||[],afterChanges:data.after_changes||[],status:change.status})}catch(err){setError(err.message)}finally{setPreviewPending(false)}}
  const rawUrlFor=path=>`${API}/api/workspace/raw?project_path=${encodeURIComponent(projectPath)}&path=${encodeURIComponent(path)}`;
  const boundedPreviewWidth=value=>{const maximum=Math.max(320,window.innerWidth-8),minimum=Math.min(window.innerWidth<=720?320:760,maximum);return Math.min(maximum,Math.max(minimum,value))};
  function beginPreviewResize(event){const panel=event.currentTarget.closest('.project-sidebar');resizeState.current={clientX:event.clientX,width:panel.getBoundingClientRect().width};event.currentTarget.setPointerCapture(event.pointerId);event.preventDefault()}
  function dragPreviewResize(event){if(resizeState.current)setPreviewWidth(boundedPreviewWidth(resizeState.current.width+event.clientX-resizeState.current.clientX))}
  function endPreviewResize(event){if(!resizeState.current)return;resizeState.current=null;if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId)}
  function resizePreviewWithKeyboard(event){if(!['ArrowLeft','ArrowRight'].includes(event.key))return;event.preventDefault();const current=previewWidth||event.currentTarget.closest('.project-sidebar').getBoundingClientRect().width;setPreviewWidth(boundedPreviewWidth(current+(event.key==='ArrowRight'?40:-40)))}
  const statusLabel=status=>status.includes('?')?'U':status.includes('A')?'A':status.includes('D')?'D':status.includes('R')?'R':'M';
  return <aside className={`project-sidebar ${(selection||previewPending)?'preview-open':''} ${collapsed?'collapsed':''}`} dir="ltr" style={selection&&!collapsed&&previewWidth?{width:`${previewWidth}px`}:undefined}>
    <div className="sidebar-activity" aria-label={t('main_project_menu')}><button type="button" className={section==='files'?'active':''} onClick={()=>{setSection('files');setCollapsed(false)}} title={t('main_explorer')}><FileCode2 size={21}/></button><button type="button" className={section==='git'?'active':''} onClick={()=>{setSection('git');setCollapsed(false)}} title={t('main_git_changes')}><GitBranch size={21}/>{changes.length>0&&<b>{changes.length}</b>}</button><button type="button" onClick={()=>setCollapsed(value=>!value)} title={collapsed?t('open_menu'):t('close_menu')}><ChevronLeft className={collapsed?'collapsed-arrow':''} size={20}/></button></div>
    {!collapsed&&<div className="sidebar-explorer"><div className="sidebar-title"><span>{section==='files'?t('main_explorer_title'):t('main_source_control_title')}</span><button type="button" onClick={loadWorkspace} disabled={loading||!projectPath.trim()} title={t('update')}><RefreshCw className={loading?'spin':''} size={14}/></button></div><div className="sidebar-root"><b>{rootName||t('main_no_project')}</b><small title={projectPath}>{projectPath||t('main_enter_project_path_first')}</small></div>{error&&<div className="sidebar-error" dir={direction}>{error}</div>}{loading?<Skeleton count={6}/>:section==='files'?<div className="file-tree">{tree.map(node=><TreeNode key={node.path} node={node} onOpen={openFile} selectedPath={selection?.path}/>)}</div>:<div className="git-changes"><div className="changes-heading"><span>{t('main_uncommitted_changes')}</span><b>{changes.length}</b></div>{changes.length?changes.map(change=><button type="button" className={selection?.path===change.path?'selected':''} onClick={()=>openChange(change)} key={`${change.path}-${change.previous_path||''}`} title={change.path}><span>{change.path}</span><em className={`git-status status-${statusLabel(change.status).toLowerCase()}`}>{statusLabel(change.status)}</em></button>):<div className="clean-worktree" dir={direction}><CheckCircle2 size={24}/><span>{t('main_all_changes_committed')}</span></div>}</div>}</div>}
    {previewPending&&!collapsed?<div className="code-preview"><Skeleton variant="chart" count={12}/></div>:selection&&!collapsed&&<div className="code-preview"><div className="editor-tabs"><div className="editor-tab"><FileCode2 size={14}/><span>{selection.path}</span><small>{languageFor(selection.path)}</small></div><div className="editor-tab-actions">{selection.mode==='file'&&extensionFor(selection.path)==='md'&&<button type="button" className="preview-toggle" onClick={()=>setSelection(current=>({...current,view:current.view==='preview'?'code':'preview'}))} aria-label={selection.view==='preview'?t('main_show_markdown_code'):t('main_markdown_preview')} title={selection.view==='preview'?t('main_show_markdown_code'):t('main_markdown_preview')}>{selection.view==='preview'?<Code2 size={16}/>:<Eye size={16}/>}</button>}<button type="button" onClick={()=>setSelection(null)} aria-label={t('main_close_file_view')}><X size={16}/></button></div></div>{selection.mode==='diff'?<DiffViewer before={selection.before} after={selection.after} beforeChanges={selection.beforeChanges} afterChanges={selection.afterChanges}/>:<FilePreview selection={selection} rawUrlFor={rawUrlFor}/>}</div>}
    {selection&&!collapsed&&<div className="preview-resizer" role="separator" aria-orientation="vertical" aria-label={t('main_resize_git_preview')} tabIndex="0" onPointerDown={beginPreviewResize} onPointerMove={dragPreviewResize} onPointerUp={endPreviewResize} onPointerCancel={endPreviewResize} onKeyDown={resizePreviewWithKeyboard} onDoubleClick={()=>setPreviewWidth(null)} title={t('main_resize_git_preview_hint')}/>}
  </aside>;
}

function TaskWorkspace({workspaceId,onIdentityChange,active}){
  const {direction, language}=useTranslation();
  const restored=useRef(loadWorkspaceState(workspaceId)).current;
  const activeSessionStorageKey=`${workspaceStorageKey()}-${workspaceId}-active-session`;
  const taskBranchesId=`task-branches-${workspaceId}`;
  const [form,setForm]=useState(()=>restored.form||initial), [task,setTask]=useState(null), [busy,setBusy]=useState(false), [tab,setTab]=useState(()=>restored.tab||'changes'), [notice,setNotice]=useState(''), [commitRetry,setCommitRetry]=useState(null), [chatMessage,setChatMessage]=useState(()=>restored.chatMessage||''), [todoDraft,setTodoDraft]=useState(()=>restored.todoDraft||''), [todoTarget,setTodoTarget]=useState(()=>restored.todoTarget||{session_id:'',project_path:'',branch:''}), [todoScheduledFor,setTodoScheduledFor]=useState(()=>restored.todoScheduledFor||''), [showTodoModal,setShowTodoModal]=useState(false), [copiedMessage,setCopiedMessage]=useState('');
  const [profiles,setProfiles]=useState([]), [selectedProfile,setSelectedProfile]=useState(()=>restored.selectedProfile||''), [sessions,setSessions]=useState([]);
  const [branchData,setBranchData]=useState(()=>restored.branchData||{current:'',dirty:false,branches:[]}), [branchesLoading,setBranchesLoading]=useState(false);
  const [agentStatus,setAgentStatus]=useState(null), [agentStatusLoading,setAgentStatusLoading]=useState(false);
  const [startupDefaults,setStartupDefaults]=useState(initial);
  const [teamOptions,setTeamOptions]=useState(()=>{const saved=loadSession();return (saved?.memberships||[]).filter(item=>item?.team_id&&item.is_active!==false).map(item=>({id:item.team_id,name:item.team_name||item.slug||item.team_id}))});
  const [windowsNotifications,setWindowsNotifications]=useState(()=>localStorage.getItem('taskloom-windows-notifications')==='enabled'&&typeof Notification!=='undefined'&&Notification.permission==='granted');
  const outputRef=useRef(null);
  const notificationTaskRef=useRef(null);
  const update=e=>{const {name,value,type,checked}=e.target;const next=type==='checkbox'?checked:value;if(name==='project_path')setBranchData({current:'',dirty:false,branches:[]});if(name!=='project_path'||!startupDefaults.project_path||value===startupDefaults.project_path){setForm({...form,[name]:next,...(name==='project_path'||name==='task_id'?{confirm_dirty_worktree:false}:{})});return}setForm(current=>({...current,project_path:value,task_id:'',confirm_dirty_worktree:false,guide_paths:current.guide_paths===startupDefaults.guide_paths?'':current.guide_paths,base_branch:current.base_branch===startupDefaults.base_branch?defaultBaseBranch(value):current.base_branch,test_command:current.test_command===startupDefaults.test_command?'':current.test_command,test_working_directory:current.test_working_directory===startupDefaults.test_working_directory?'':current.test_working_directory,mcp_server_name:current.mcp_server_name===startupDefaults.mcp_server_name?'':current.mcp_server_name,mcp_failure_mode:current.mcp_failure_mode===startupDefaults.mcp_failure_mode?'warning':current.mcp_failure_mode}))};
  function rememberTask(next){setTask(next);setSessions(current=>[next,...current.filter(item=>item.id!==next.id)]);localStorage.setItem(activeSessionStorageKey,next.id)}
  const [defaultsPending,setDefaultsPending]=useState(!form.project_path);
  const [profilesPending,setProfilesPending]=useState(true);
  const [sessionsPending,setSessionsPending]=useState(true);
  useEffect(()=>{localStorage.setItem(`${workspaceStorageKey()}-${workspaceId}-state`,JSON.stringify({form,tab,chatMessage,todoDraft,todoTarget,todoScheduledFor,selectedProfile,branchData}))},[workspaceId,form,tab,chatMessage,todoDraft,todoTarget,todoScheduledFor,selectedProfile,branchData]);
  useEffect(()=>{onIdentityChange(task?.session_name||task?.task_id||form.session_name.trim()||form.task_id.trim()||t('main_new_task'),task?.status||'')},[task?.id,task?.session_name,task?.task_id,task?.status,form.session_name,form.task_id,onIdentityChange]);
  useEffect(()=>{if(!active)return;fetch(`${API}/api/defaults`).then(async r=>{if(!r.ok)throw Error(t('main_load_defaults_failed'));const defaults=await r.json();const loaded={...initial,project_path:defaults.project_path||'',guide_paths:(defaults.guide_paths||[]).join('\n'),base_branch:defaults.base_branch||'main',test_command:defaults.test_command||'',test_working_directory:defaults.test_working_directory||'',test_setup_enabled:!!defaults.test_setup_enabled,auto_commit:!!defaults.auto_commit,auto_generate_commit_message:!!defaults.auto_generate_commit_message,auto_push:!!defaults.auto_push,auto_merge_request:!!defaults.auto_merge_request,mcp_server_name:defaults.mcp_server_name||'',mcp_failure_mode:defaults.mcp_failure_mode||'warning',git_provider:defaults.git_provider||'gitlab',agent_type:defaults.agent_type||'codex'};setStartupDefaults(loaded);setForm(current=>current.project_path?current:{...current,...loaded});if(defaults.project_path)loadBranches(defaults.project_path,true)}).catch(e=>setNotice(e.message)).finally(()=>setDefaultsPending(false))},[active]);
  useEffect(()=>{if(!active)return;fetch(`${API}/api/profiles`,{headers:authHeaders()}).then(async r=>{if(!r.ok)throw Error(t('main_load_profiles_failed'));setProfiles(await r.json())}).catch(e=>setNotice(e.message)).finally(()=>setProfilesPending(false))},[active]);
  useEffect(()=>{if(active)refreshAgentStatus()},[active,form.agent_type]);
  useEffect(()=>{const saved=loadSession();if(!active||!saved?.user?.is_super_admin)return;let cancelled=false;authJson('/api/admin/teams').then(rows=>{if(!cancelled)setTeamOptions((rows||[]).filter(row=>row.is_active!==false).map(row=>({id:row.id,name:row.name||row.slug||row.id})))}).catch(()=>{});return()=>{cancelled=true}},[active]);
  useEffect(()=>{if(!active)return;fetch(`${API}/api/tasks`,{headers:authHeaders()}).then(async r=>{if(!r.ok)throw Error(t('main_load_sessions_failed'));const items=await r.json();setSessions(items);const savedId=localStorage.getItem(activeSessionStorageKey);const active=items.find(item=>item.id===savedId);setTask(active||null)}).catch(e=>setNotice(e.message)).finally(()=>setSessionsPending(false))},[active]);
  useLive('tasks output', async function refreshTasks(changes, current){
    if(changes.size===1 && changes.has('output')){
      if(!task || !['queued','running'].includes(task.status))return;
      const response=await fetch(API+'/api/tasks/'+task.id,{headers:authHeaders()});
      if(!response.ok)return;
      const next=await response.json();
      if(current())setTask(prev=>prev?.id===next.id && prev.status===task.status?next:prev);
      return;
    }
    const response=await fetch(API+'/api/tasks',{headers:authHeaders()});
    if(!response.ok)throw Error('Refresh failed');
    const items=await response.json();
    if(!current())return;
    setSessions(items);
    setTask(prev=>prev?items.find(item=>item.id===prev.id)||null:null);
  },active);
  useEffect(()=>{const panel=outputRef.current;if(panel&&task&&['queued','running'].includes(task.status))panel.scrollTop=panel.scrollHeight},[task?.live_output,task?.live_response]);
  useEffect(()=>{document.querySelectorAll('.chat-history').forEach(history=>history.scrollTo({top:history.scrollHeight,behavior:'smooth'}))},[task?.id,task?.messages?.length,task?.live_response,task?.status]);
  useEffect(()=>{if(task)setTodoTarget({session_id:task.id,project_path:task.project_path,branch:task.branch})},[task?.id]);
  useEffect(()=>{const previous=notificationTaskRef.current,terminal=['passed','failed','blocked','stopped'].includes(task?.status),sameTask=!!task&&previous?.id===task.id,newRun=sameTask&&['passed','failed','blocked','stopped'].includes(previous.status)&&!terminal,replyNotified=newRun?false:previous?.replyNotified,newMessages=task?.messages?.slice(sameTask?previous.messageCount:task?.messages?.length)||[],reply=[...newMessages].reverse().find(message=>message.role==='assistant'),finishedWithoutReply=sameTask&&!['passed','failed','blocked','stopped'].includes(previous.status)&&terminal&&!replyNotified,agent=agentLabelFor(task?.agent_type);if(windowsNotifications&&typeof Notification!=='undefined'&&Notification.permission==='granted'&&(reply||finishedWithoutReply)){const summary=(reply?.content||task.summary||task.error||task.step||tf('main_agent_reply_ready', agent)).replace(/\s+/g,' ').trim();new Notification(reply?tf('main_agent_reply_ready', agent):tf('main_agent_run_finished', agent),{body:summary.slice(0,260),tag:`taskloom-${task.id}`})}notificationTaskRef.current=task?{id:task.id,status:task.status,messageCount:task.messages.length,replyNotified:replyNotified||!!reply}:null},[task?.id,task?.status,task?.summary,task?.error,task?.messages?.length,task?.agent_type,windowsNotifications]);
  async function start(e){e.preventDefault();setBusy(true);setNotice('');try{const task_id=taskIdForBranch(form.task_id)||`session-${Date.now().toString(36)}`,session_name=form.session_name.trim()||task_id;const body={...form,task_id,session_name,guide_paths:form.guide_paths.split('\n').map(x=>x.trim()).filter(Boolean),test_command:form.test_command||null,test_working_directory:form.test_working_directory||null,mcp_server_name:form.mcp_server_name.trim()||null};const r=await fetch(`${API}/api/tasks`,{method:'POST',headers:authHeaders({'Content-Type':'application/json'}),body:JSON.stringify(body)});const d=await r.json();if(!r.ok){if(d.detail?.code==='dirty_worktree_confirmation_required')await loadBranches(form.project_path,true);throw Error(apiError(d.detail,t('main_start_task_failed')))}rememberTask(d)}catch(err){setNotice(err.message)}finally{setBusy(false)}}
  async function action(kind,body,retry=false){setBusy(true);setNotice(retry?t('main_commit_retry_in_progress'):'');try{const r=await fetch(`${API}/api/tasks/${task.id}/${kind}`,{method:'POST',headers:authHeaders({'Content-Type':'application/json'}),body:body?JSON.stringify(body):undefined});const d=await r.json();if(!r.ok)throw Error(apiError(d.detail,t('main_operation_failed')));rememberTask(d.task);if(kind==='commit')setCommitRetry(null);setNotice({commit:t('main_changes_committed'),push:t('main_branch_pushed'),'merge-request':t('main_merge_request_created')}[kind])}catch(e){if(kind==='commit'){setCommitRetry({taskId:task.id,message:body?.message||task.commit_message||'',error:e.message});setNotice(retry?tf('main_commit_retry_failed', e.message):t('main_commit_failed_retry_hint'))}else setNotice(e.message)}finally{setBusy(false)}}
  function retryCommit(){if(task)action('commit',{message:task.commit_message||commitRetry?.message||''},true)}
  async function runTestSetup(){if(!task)return;if(!await confirmDialog(t('main_test_db_reset_confirm')))return;setBusy(true);setNotice('');try{const r=await fetch(`${API}/api/test-setup`,{method:'POST',headers:authHeaders({'Content-Type':'application/json'}),body:JSON.stringify({project_path:task.project_path,confirm_test_database:true})});const d=await r.json();if(!r.ok)throw Error(apiError(d.detail,t('main_test_setup_failed')));setTask(current=>({...current,test_setup_output:d.output}));setTab('test-setup');setNotice(t('main_test_setup_succeeded'))}catch(e){setNotice(e.message)}finally{setBusy(false)}}
  async function approveTask(){if(!task)return;if(!await confirmDialog(tf('main_final_approve_confirm', task.task_id, task.branch)))return;setBusy(true);setNotice('');try{const r=await fetch(`${API}/api/tasks/${task.id}/approve`,{method:'POST',headers:authHeaders(storedAdminHeaders())});const d=await r.json();if(!r.ok)throw Error(apiError(d.detail,t('main_final_approval_failed')));rememberTask(d);setNotice(t('main_task_approved_merged'))}catch(e){setNotice(e.message)}finally{setBusy(false)}}
  async function generateCommitMessage(){if(!task?.codex_thread_id)return;setBusy(true);setNotice('');try{const r=await fetch(`${API}/api/tasks/${task.id}/commit-message`,{method:'POST',headers:authHeaders()});const d=await r.json();if(!r.ok)throw Error(apiError(d.detail,t('main_generate_commit_message_failed')));setTask(current=>({...current,commit_message:d.message}));setNotice(tf('main_commit_message_suggested', agentLabelFor(task.agent_type)))}catch(e){setNotice(e.message)}finally{setBusy(false)}}
  async function sendMessage(e){e.preventDefault();const message=chatMessage.trim();if(!message||!task?.codex_thread_id)return;setBusy(true);setNotice('');try{const r=await fetch(`${API}/api/tasks/${task.id}/messages`,{method:'POST',headers:authHeaders({'Content-Type':'application/json'}),body:JSON.stringify({message})});const d=await r.json();if(!r.ok)throw Error(apiError(d.detail,t('main_send_message_failed')));rememberTask(d);setChatMessage('');setTab('summary')}catch(err){setNotice(err.message)}finally{setBusy(false)}}
  async function addTodo(e){e.preventDefault();const content=todoDraft.trim();if(!content||!task)return;setBusy(true);setNotice('');try{const scheduled_for=todoScheduledFor?new Date(todoScheduledFor).toISOString():null;const r=await fetch(`${API}/api/tasks/${task.id}/todos`,{method:'POST',headers:authHeaders({'Content-Type':'application/json'}),body:JSON.stringify({content,...todoTarget,scheduled_for})});const d=await r.json();if(!r.ok)throw Error(apiError(d.detail,t('main_save_todo_failed')));rememberTask(d);setTodoDraft('');setTodoScheduledFor('')}catch(err){setNotice(err.message)}finally{setBusy(false)}}
  async function removeTodo(todoId){if(!task)return;setBusy(true);setNotice('');try{const r=await fetch(`${API}/api/tasks/${task.id}/todos/${todoId}`,{method:'DELETE',headers:authHeaders()});const d=await r.json();if(!r.ok)throw Error(apiError(d.detail,t('main_delete_todo_failed')));rememberTask(d)}catch(err){setNotice(err.message)}finally{setBusy(false)}}
  async function sendTodo(todoId){if(!task)return;setBusy(true);setNotice('');try{const r=await fetch(`${API}/api/tasks/${task.id}/todos/${todoId}/send`,{method:'POST',headers:authHeaders()});const d=await r.json();if(!r.ok)throw Error(apiError(d.detail,t('main_send_todo_failed')));rememberTask(d);setTab('summary')}catch(err){setNotice(err.message)}finally{setBusy(false)}}
  async function stopTask(){if(!task)return;const agent=agentLabelFor(task.agent_type);setBusy(true);setNotice('');try{const r=await fetch(`${API}/api/tasks/${task.id}/stop`,{method:'POST',headers:authHeaders()});const d=await r.json();if(!r.ok)throw Error(apiError(d.detail,tf('main_stop_agent_failed', agent)));rememberTask(d);setTab('summary');setNotice(d.codex_thread_id?tf('main_agent_stopped_fix_in_chat', agent):t('main_run_stopped_before_session'))}catch(err){setNotice(err.message)}finally{setBusy(false)}}
  async function loadBranches(projectPath=form.project_path,silent=false){const project=projectPath.trim();if(!project){setBranchData({current:'',dirty:false,branches:[]});return}setBranchesLoading(true);if(!silent)setNotice('');try{const r=await fetch(`${API}/api/branches?project_path=${encodeURIComponent(project)}`,{headers:authHeaders()});const d=await r.json();if(!r.ok)throw Error(apiError(d.detail,t('main_read_branches_failed')));setBranchData(d);if(isTaskBranch(d.current))setForm(current=>current.task_id?current:{...current,task_id:taskIdForBranch(d.current),confirm_dirty_worktree:false})}catch(err){if(!silent)setNotice(err.message)}finally{setBranchesLoading(false)}}
  async function switchBranch(){const task_id=taskIdForBranch(form.task_id);if(!task_id){setNotice(t('main_enter_or_pick_task_number'));return}setBusy(true);setNotice('');try{const r=await fetch(`${API}/api/branches/switch`,{method:'POST',headers:authHeaders({'Content-Type':'application/json'}),body:JSON.stringify({project_path:form.project_path,branch:taskBranchFor(task_id),base_branch:form.base_branch.trim()})});const d=await r.json();if(!r.ok)throw Error(apiError(d.detail,t('main_switch_branch_failed')));setBranchData(d);setForm(current=>({...current,task_id:taskIdForBranch(d.current)}));setNotice(d.message)}catch(err){setNotice(err.message)}finally{setBusy(false)}}
  async function refreshAgentStatus(){const selected=form.agent_type||'codex',agent=agentLabelFor(selected);setAgentStatusLoading(true);setAgentStatus(null);try{const r=await fetch(`${API}/api/agents/${selected}/status`);const d=await r.json();if(!r.ok)throw Error(apiError(d.detail,tf('main_read_status_failed', agent)));setAgentStatus(d)}catch(err){setNotice(err.message)}finally{setAgentStatusLoading(false)}}
  async function toggleWindowsNotifications(){if(typeof Notification==='undefined'){setNotice(t('main_windows_notifications_unsupported'));return}if(windowsNotifications){localStorage.removeItem('taskloom-windows-notifications');setWindowsNotifications(false);return}const permission=await Notification.requestPermission();if(permission==='granted'){localStorage.setItem('taskloom-windows-notifications','enabled');setWindowsNotifications(true)}else setNotice(t('main_windows_notifications_denied'))}
  function submitChatOnEnter(e){if(e.key!=='Enter'||e.shiftKey||e.nativeEvent.isComposing)return;e.preventDefault();e.currentTarget.form?.requestSubmit()}
  async function chooseSession(id){if(!id){setTask(null);localStorage.removeItem(activeSessionStorageKey);return}setSessionsPending(true);setBusy(true);setNotice('');try{const r=await fetch(`${API}/api/tasks/${id}`,{headers:authHeaders()});const d=await r.json();if(!r.ok)throw Error(apiError(d.detail,t('main_read_session_failed')));rememberTask(d)}catch(err){setNotice(err.message)}finally{setSessionsPending(false);setBusy(false)}}
  function newSession(){setTask(null);setChatMessage('');setTodoDraft('');setTab('changes');localStorage.removeItem(activeSessionStorageKey);setForm(current=>({...current,task_id:branchData.current.startsWith('tasks/')?taskIdForBranch(branchData.current):'',session_name:'',request:'',confirm_dirty_worktree:false}))}
  async function renameSession(){if(!task)return;const session_name=(await promptDialog(t('main_new_session_name_prompt'),task.session_name||task.task_id)||'').trim();if(!session_name)return;setBusy(true);setNotice('');try{const r=await fetch(`${API}/api/tasks/${task.id}`,{method:'PATCH',headers:authHeaders({'Content-Type':'application/json'}),body:JSON.stringify({session_name})});const d=await r.json();if(!r.ok)throw Error(apiError(d.detail,t('main_rename_session_failed')));rememberTask(d)}catch(err){setNotice(err.message)}finally{setBusy(false)}}
  async function deleteSession(){if(!task||!['passed','failed','blocked','stopped','done'].includes(task.status))return;const name=task.session_name||task.task_id;if(!await confirmDialog(tf('main_delete_session_confirm', name)))return;setBusy(true);setNotice('');try{const r=await fetch(`${API}/api/tasks/${task.id}`,{method:'DELETE',headers:authHeaders()});if(!r.ok){const d=await r.json();throw Error(apiError(d.detail,t('main_delete_session_failed')))}const remaining=sessions.filter(item=>item.id!==task.id),next=remaining[0]||null;setSessions(remaining);setTask(next);setChatMessage('');setTodoDraft('');setTab('changes');if(next)localStorage.setItem(activeSessionStorageKey,next.id);else localStorage.removeItem(activeSessionStorageKey);setNotice(t('main_session_deleted'))}catch(err){setNotice(err.message)}finally{setBusy(false)}}
  async function shareSession(teamId){if(!task)return;setBusy(true);setNotice('');try{const r=await fetch(`${API}/api/tasks/${task.id}/share`,{method:'PATCH',headers:authHeaders({'Content-Type':'application/json'}),body:JSON.stringify({team_id:teamId||null})});const d=await r.json();if(!r.ok)throw Error(apiError(d.detail,t('main_sharing_failed')));rememberTask(d);setNotice(d.shared_team_id?t('main_shared_with_team'):t('main_private'))}catch(err){setNotice(err.message)}finally{setBusy(false)}}
  async function copyMessage(content,key){try{if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(content);else{const textarea=document.createElement('textarea');textarea.value=content;textarea.style.cssText='position:fixed;opacity:0';document.body.append(textarea);textarea.select();if(!document.execCommand('copy'))throw Error('Copy failed');textarea.remove()}setCopiedMessage(key);window.setTimeout(()=>setCopiedMessage(current=>current===key?'':current),1600)}catch{setNotice(t('main_copy_message_failed'))}}
  function chooseProfile(name){setSelectedProfile(name);const profile=profiles.find(item=>item.name===name);if(profile){setBranchData({current:'',branches:[]});setForm(current=>({...current,task_id:'',project_path:profile.project_path,guide_paths:profile.guide_paths.join('\n'),base_branch:profile.base_branch||defaultBaseBranch(profile.project_path),test_command:profile.test_command||'',test_working_directory:profile.test_working_directory||'',test_setup_enabled:!!profile.test_setup_enabled,auto_commit:!!profile.auto_commit,auto_generate_commit_message:!!profile.auto_generate_commit_message,auto_push:!!profile.auto_push,auto_merge_request:!!profile.auto_merge_request,mcp_server_name:profile.mcp_server_name||'',mcp_failure_mode:profile.mcp_failure_mode||'warning',git_provider:profile.git_provider||'auto',agent_type:profile.agent_type||'codex'}));loadBranches(profile.project_path,true)}}
  async function saveProfile(){const name=(selectedProfile||await promptDialog(t('main_enter_profile_name_prompt'))||'').trim();if(!name)return;setBusy(true);setNotice('');try{const profile={name,project_path:form.project_path,guide_paths:form.guide_paths.split('\n').map(x=>x.trim()).filter(Boolean),base_branch:form.base_branch.trim(),test_command:form.test_command||null,test_working_directory:form.test_working_directory||null,test_setup_enabled:form.test_setup_enabled,auto_commit:form.auto_commit,auto_generate_commit_message:form.auto_generate_commit_message,auto_push:form.auto_push,auto_merge_request:form.auto_merge_request,mcp_server_name:form.mcp_server_name.trim()||null,mcp_failure_mode:form.mcp_failure_mode,git_provider:form.git_provider,agent_type:form.agent_type};const r=await fetch(`${API}/api/profiles/${encodeURIComponent(name)}`,{method:'PUT',headers:authHeaders({'Content-Type':'application/json'}),body:JSON.stringify(profile)});const d=await r.json();if(!r.ok)throw Error(apiError(d.detail,t('main_save_profile_failed')));setProfiles(current=>[...current.filter(item=>item.name!==name),d].sort((a,b)=>a.name.localeCompare(b.name)));setSelectedProfile(name);setNotice(t('main_profile_saved'))}catch(e){setNotice(e.message)}finally{setBusy(false)}}
  async function removeProfile(){if(!selectedProfile)return;setBusy(true);setNotice('');try{const r=await fetch(`${API}/api/profiles/${encodeURIComponent(selectedProfile)}`,{method:'DELETE',headers:authHeaders()});if(!r.ok){const d=await r.json();throw Error(apiError(d.detail,t('main_delete_profile_failed')))}setProfiles(current=>current.filter(item=>item.name!==selectedProfile));setSelectedProfile('');setNotice(t('main_profile_deleted'))}catch(e){setNotice(e.message)}finally{setBusy(false)}}
  const running=task&&!['passed','failed','blocked','stopped'].includes(task.status), passed=task?.status==='passed', agentTyping=task&&['queued','running'].includes(task.status), interruptedReply=task?.status==='stopped'&&task.live_response;
  const sessionUser=loadSession()?.user||{};
  const isTaskOwner=!!task&&(sessionUser.is_super_admin||task.owner_user_id===sessionUser.id);
  const sharedTeamName=teamOptions.find(item=>item.id===task?.shared_team_id)?.name;
  const reusingDirtyBranch=branchData.dirty&&branchData.current===taskBranchFor(form.task_id);
  const pendingTodoCount=sessions.reduce((count,item)=>count+(item.todos?.filter(todo=>todo.status==='pending').length||0),0);
  const changeOutput=agentTyping&&task.live_output?task.live_output:(task?.diff||t('main_waiting_for_changes'));
  const outputText=!task?'':tab==='changes'?changeOutput:tab==='tests'?(task.test_output||t('main_tests_not_run_yet')):tab==='test-setup'?(task.test_setup_output||t('main_test_setup_not_run')):(task.live_response||task.summary||task.logs.join('\n')||t('main_analyzing'));
  const agentRateLimits=Object.values(agentStatus?.rate_limits?.rateLimitsByLimitId||{}), visibleAgentRateLimits=agentRateLimits.length?agentRateLimits:[agentStatus?.rate_limits?.rateLimits].filter(Boolean), agentUsage=agentStatus?.usage?.dailyUsageBuckets||[], activeAgentModel=agentStatus?.models?.find(model=>model.isDefault)||agentStatus?.models?.[0], selectedAgentLabel=agentLabelFor(form.agent_type), taskAgentLabel=agentLabelFor(task?.agent_type);
  const number=value=>new Intl.NumberFormat(language==='fa'?'fa-IR':'en-US').format(value||0), resetAt=value=>value?new Date(value*1000).toLocaleString(language==='fa'?'fa-IR-u-nu-latn':'en-US',{dateStyle:'short',timeStyle:'short'}):'—';
  const gitProviderControl=<label className="git-provider">{t('main_git_hosting')}<select name="git_provider" value={form.git_provider} onChange={update}><option value="gitlab">GitLab</option><option value="github">GitHub</option><option value="auto">{t('auto_option')}</option></select></label>;
  const agentTypeControl=<label className="agent-type">{t('agent')}<select name="agent_type" value={form.agent_type} onChange={update} disabled={!!running} aria-describedby={`agent-type-help-${workspaceId}`}><option value="codex">Codex</option><option value="claude">Claude Code</option></select><small id={`agent-type-help-${workspaceId}`}>{t('main_session_constant_after_start')}</small></label>;
  return <div className="app" dir={direction}>
    <header><div className="brand"><span className="logo"><Sparkles size={20}/></span><div><b>Taskloom</b><small>{t('main_tagline')}</small></div></div><div className="header-status"><button className="todo-open" type="button" onClick={()=>setShowTodoModal(true)}>{t('upcoming_tasks')} {pendingTodoCount?`(${pendingTodoCount})`:''}</button><div className="online" title={t('main_active_sample')}><i/> {window.location.host||tf('main_local_named', selectedAgentLabel)}</div></div></header>
    <WorkspaceSidebar active={active} projectPath={task?.project_path||form.project_path} refreshKey={`${task?.status||''}:${task?.diff?.length||0}:${task?.changed_files?.join('|')||''}`}/>
    <main>
      <header className="page-hero">
        <div className="page-hero-main">
          <div className="page-hero-meta">
            <span className="page-hero-kicker">{t('main_tagline')}</span>
            <span className="page-hero-pill"><ClipboardList size={12} aria-hidden="true"/>{t('nav_task_stack')}</span>
          </div>
          <h1>{t('nav_task_stack')}</h1>
          <p>{t('tasks_hero_description')}</p>
        </div>
      </header>
      <GitTaskList api={API} projectPath={form.project_path} refreshKey={`${branchData.current}:${branchData.branches.length}`} onSelect={taskId=>setForm(current=>({...current,task_id:taskId}))}/>
      {/*<section className="intro"><div><span className="eyebrow"><Bot size={15}/></span><p></p></div><div className="orb"><Bot size={46}/></div></section>*/}
      <div className="grid">
        <form className="card form" onSubmit={start}><div className="provider-controls">{gitProviderControl}{agentTypeControl}</div>
          <div className="card-title"><span>{t('main_task_definition')}</span><em>01</em></div>
          {defaultsPending ? <Skeleton variant="form" count={5}/> : <>
          <div className="profile-picker">{profilesPending?<Skeleton variant="field"/>:<select aria-label={t('main_project_profile')} value={selectedProfile} onChange={e=>chooseProfile(e.target.value)}><option value="">{t('main_project_profile_ellipsis')}</option>{profiles.map(profile=><option key={profile.name} value={profile.name}>{profile.name}</option>)}</select>}<button type="button" onClick={saveProfile} disabled={busy||!form.project_path} title={t('main_save_profile')}><Save size={16}/><span>{selectedProfile?t('update'):t('save')}</span></button><button className="danger" type="button" onClick={removeProfile} disabled={busy||!selectedProfile} title={t('main_delete_profile')} aria-label={t('main_delete_profile')}><Trash2 size={16}/><span>{t('delete')}</span></button></div>
          <label>{t('main_project_path')} <small>{t('main_project_path_hint')}</small><input name="project_path" value={form.project_path} onChange={update} placeholder="C:\\work\\my-project" required/></label>
          <section className="branch-manager" aria-label={t('main_manage_branches')}><div className="branch-manager-title"><GitBranch size={16}/> {t('main_task_and_branch')} <button type="button" onClick={()=>loadBranches()} disabled={busy||branchesLoading||!form.project_path.trim()}>{branchesLoading?t('main_loading_dots'):t('update')}</button></div>{branchesLoading?<Skeleton variant="field"/>:<p>{t('main_active_branch_label')} <b dir="ltr">{branchData.current||'—'}</b></p>}<div className="branch-controls"><input aria-label={t('main_task_number_for_branch')} name="task_id" list={taskBranchesId} value={form.task_id} onChange={update} placeholder="podw-202"/><datalist id={taskBranchesId}>{branchData.branches.filter(branch=>branch.name.startsWith('tasks/')).map(branch=><option key={branch.name} value={taskIdForBranch(branch.name)} label={`${branch.name}${!branch.local&&branch.remote?' (origin)':''}`}/>)}</datalist><button type="button" onClick={switchBranch} disabled={busy||branchesLoading||!form.project_path.trim()||!form.task_id.trim()}>{busy?t('main_in_progress'):t('main_create_or_switch')}</button></div><small>{t('main_task_number_here_hint')} <b dir="ltr">podw-202</b> {t('git_tasks_col_branch')} <b dir="ltr">tasks/podw-202</b> {t('main_uncommitted_checkout_hint')}</small></section>
          {reusingDirtyBranch&&<label className="dirty-worktree-confirm"><input type="checkbox" name="confirm_dirty_worktree" checked={form.confirm_dirty_worktree} onChange={update}/><span>{t('main_uncommitted_ack')}</span></label>}
          <label>{t('main_guide_files_or_folders')} <small>{t('main_guide_paths_hint')}</small><textarea name="guide_paths" value={form.guide_paths} onChange={update} rows="2" placeholder={'AGENTS.md\nC:\\work\\docs'}/></label>
          <div className="row"><label>{t('main_mcp_project_knowledge')} <small>{t('optional')}</small><input name="mcp_server_name" value={form.mcp_server_name} onChange={update} placeholder="dws_project"/></label><label>{t('main_mcp_error_policy')}<select name="mcp_failure_mode" value={form.mcp_failure_mode} onChange={update}><option value="blocked">{t('main_stop_task')}</option><option value="warning">{t('main_continue_with_warning')}</option></select></label></div>
          <label>{t('session_name')} <small>{t('main_optional_example_placeholder')}</small><input name="session_name" value={form.session_name} onChange={update} placeholder="change color"/></label>
          <label>{t('base_branch')} <small>{t('main_branch_info_only')}</small><input name="base_branch" value={form.base_branch} onChange={update} placeholder="main" required/></label>
          <div className="row"><label>{t('test_command')} <small>{t('optional')}</small><input name="test_command" value={form.test_command} onChange={update} placeholder="pytest -q"/></label><label>{t('main_test_working_folder')} <small>{t('main_relative_to_project_root')}</small><input name="test_working_directory" value={form.test_working_directory} onChange={update} placeholder="backend"/></label></div>
          <details className="test-setup"><summary>{t('main_test_setup')}</summary><label className="test-setup-toggle"><input type="checkbox" name="test_setup_enabled" checked={form.test_setup_enabled} onChange={update}/><span>{t('main_auto_test_setup')}</span><small>{t('main_auto_test_setup_hint')}</small></label></details>
          <section className="auto-delivery" aria-label={t('main_auto_delivery')}><b>{t('main_auto_delivery_and_next_todo')}</b><label><input type="checkbox" checked={form.auto_commit} onChange={e=>setForm(current=>({...current,auto_commit:e.target.checked,auto_generate_commit_message:e.target.checked?current.auto_generate_commit_message:false,auto_push:e.target.checked?current.auto_push:false,auto_merge_request:e.target.checked?current.auto_merge_request:false}))}/><span>{t('main_auto_commit_after_tests')}</span></label><label><input type="checkbox" checked={form.auto_generate_commit_message} disabled={!form.auto_commit} onChange={e=>setForm(current=>({...current,auto_generate_commit_message:e.target.checked}))}/><span>{t('main_auto_commit_message')}</span></label><label><input type="checkbox" checked={form.auto_push} disabled={!form.auto_commit} onChange={e=>setForm(current=>({...current,auto_push:e.target.checked,auto_merge_request:e.target.checked?current.auto_merge_request:false}))}/><span>{t('main_push_afterwards')}</span></label><label><input type="checkbox" checked={form.auto_merge_request} disabled={!form.auto_push} onChange={e=>setForm(current=>({...current,auto_merge_request:e.target.checked}))}/><span>{t('main_create_mr_afterwards')}</span></label><small>{t('main_todo_queue_continue_condition')}</small></section>
          <label>{t('main_your_request')}<textarea className="request" name="request" value={form.request} onChange={update} required placeholder={t('main_request_placeholder')}/></label>
          <button className="primary" disabled={busy||running||(reusingDirtyBranch&&!form.confirm_dirty_worktree)}><Play size={17}/>{running?t('main_running'):t('main_start_task_run')}</button>{notice&&<div className="notice">{notice}</div>}
        </>}
        </form>
        <section className="card workspace"><div className="card-title"><span>{t('main_run_status')}</span><em>02</em></div>
          <div className="session-controls"><ConversationHistory active={active} task={task} sessions={sessions} busy={busy} onSelect={chooseSession}/><button className="new-session" type="button" onClick={newSession} disabled={busy}>{t('main_new_session')}</button>{task&&<button className="rename-session" type="button" onClick={renameSession} disabled={busy||!isTaskOwner} title={isTaskOwner?'':t('main_only_owner_can_manage')}>{t('main_rename')}</button>}{task&&<button className="delete-session" type="button" onClick={deleteSession} disabled={busy||running||!isTaskOwner} title={running?t('main_stop_session_first'):!isTaskOwner?t('main_only_owner_can_manage'):t('delete_session')} aria-label={t('delete_session')}><Trash2 size={14}/><span>{t('delete')}</span></button>}</div>
          {task&&isTaskOwner&&<div className="session-sharing"><label>{t('main_share_conversation')}<select aria-label={t('main_share_conversation')} value={task.shared_team_id||''} onChange={e=>shareSession(e.target.value)} disabled={busy||(!teamOptions.length&&!task.shared_team_id)} title={t('main_share_with_team')}><option value="">{t('main_private')}</option>{teamOptions.map(team=><option key={team.id} value={team.id}>{team.name}</option>)}{task.shared_team_id&&!teamOptions.some(team=>team.id===task.shared_team_id)&&<option value={task.shared_team_id}>{task.shared_team_id}</option>}</select></label></div>}
          {task&&!isTaskOwner&&task.shared_team_id&&<div className="session-sharing"><span>{t('main_shared_with_team')}{sharedTeamName?`: ${sharedTeamName}`:''}</span></div>}
          {sessionsPending?<Skeleton count={5}/>:!task?<div className="empty"><div><GitBranch size={36}/></div><h3>{t('main_no_run_started')}</h3><p>{t('main_enter_task_info_hint')}</p></div>:<>
            {task.error&&<div className="error"><span>{task.error}</span>{task.status==='failed'&&task.test_output&&<details className="test-error-details"><summary>{t('main_view_details')}</summary><p>{t('main_latest_test_output')}</p><pre aria-label={t('main_test_failure_output')}><DirectionalOutput text={task.test_output}/></pre></details>}</div>}
            <details className="execution-details"><summary>{t('main_run_details_and_changes')}</summary>
            <div className="status"><span className={`status-icon ${task.status}`}>{passed?<CheckCircle2/>:task.status==='stopped'?<Square/>:['failed','blocked'].includes(task.status)?<XCircle/>:<span className="spinner"/>}</span><div><b>{task.step}</b><small><GitBranch size={13}/> {task.branch}</small>{task.mcp_server_name&&<small className={`mcp-state ${task.mcp_status}`}>MCP {task.mcp_server_name}: {task.mcp_message||task.mcp_status}</small>}</div>{running&&task.codex_thread_id&&<button className="stop-run" type="button" onClick={stopTask} disabled={busy}><Square size={13}/> {t('main_stop')}</button>}<mark className={task.status}>{task.status}</mark></div>
            <div className="tabs"><button type="button" className={tab==='changes'?'active':''} onClick={()=>setTab('changes')}><FileCode2 size={15}/> {t('main_changes')} <b>{task.changed_files.length}</b></button><button type="button" className={tab==='tests'?'active':''} onClick={()=>setTab('tests')}><Terminal size={15}/> {t('main_tests')}</button><button type="button" className={tab==='test-setup'?'active':''} onClick={()=>setTab('test-setup')}><Terminal size={15}/> {t('main_test_setup')}</button><button type="button" className={tab==='summary'?'active':''} onClick={()=>setTab('summary')}><Bot size={15}/> {t('main_summary')}</button></div>
            {tab==='test-setup'&&<button type="button" className="run-test-setup" onClick={runTestSetup} disabled={busy||running}><Terminal size={15}/> {t('main_run_test_setup')}</button>}
            <pre ref={outputRef} className={agentTyping&&task.live_output?'live-console':''} aria-live={agentTyping?'polite':'off'}><DirectionalOutput text={outputText}/></pre>
            </details>
            {false}
            <section className="chat" aria-label={tf('main_chat_with_named', taskAgentLabel)}>
              <div className="chat-title"><MessageCircle size={16}/> {t('main_chat_with')} {taskAgentLabel} <small>{task.messages.length} {t('main_message')}</small></div>
              <div className="chat-history">{task.messages.map((message,index)=>{const key=`${task.id}-${index}`;return <article className={`chat-message ${message.role}`} key={key}><b>{message.role==='user'?t('you'):taskAgentLabel}</b><button className="chat-copy" type="button" onClick={()=>copyMessage(message.content,key)} aria-label={tf('main_copy_message_named', message.role==='user'?t('you'):taskAgentLabel)} title={t('main_copy_message')}>{copiedMessage===key?t('main_copied'):<Copy size={13}/>}</button><p dir="auto">{message.content}</p></article>})}{(agentTyping||interruptedReply)&&(task.live_response?<article className="chat-message assistant live-response" role="status" aria-live="polite"><b>{agentTyping?tf('main_agent_responding', taskAgentLabel):tf('main_agent_reply_stopped', taskAgentLabel)}</b><button className="chat-copy" type="button" onClick={()=>copyMessage(task.live_response,`live-${task.id}`)} aria-label={tf('main_copy_reply_named', taskAgentLabel)} title={tf('main_copy_reply_named', taskAgentLabel)}>{copiedMessage===`live-${task.id}`?t('main_copied'):<Copy size={13}/>}</button><p dir="auto">{task.live_response}</p>{agentTyping&&<span className="typing-dots" aria-hidden="true"><i/><i/><i/></span>}</article>:<div className="chat-typing" role="status" aria-live="polite"><b>{taskAgentLabel} {t('main_responding')}</b><span className="typing-dots" aria-hidden="true"><i/><i/><i/></span></div>)}</div>
              <form className="chat-composer" onSubmit={sendMessage}><textarea aria-label={tf('main_message_for_named', taskAgentLabel)} value={chatMessage} onChange={e=>setChatMessage(e.target.value)} onKeyDown={submitChatOnEnter} rows="3" placeholder={t('main_chat_placeholder')} disabled={!task.codex_thread_id||running||busy}/><button type="submit" disabled={!chatMessage.trim()||!task.codex_thread_id||running||busy}><Send size={16}/> {t('create_task_send')}</button></form>
              {!task.codex_thread_id&&<small className="chat-unavailable">{t('main_chat_after_first_run')} {taskAgentLabel} {t('main_chat_activates')}</small>}
            </section>
            <div className="delivery"><label>{t('main_commit_message')}<input value={task.commit_message||''} disabled={!passed||task.committed} onChange={e=>setTask({...task,commit_message:e.target.value})}/>{task.merge_request_url&&<a className="merge-request-link" href={task.merge_request_url} target="_blank" rel="noreferrer">{t('main_view_merge_request')}</a>}</label><div><button type="button" className="suggest-commit" aria-label={tf('main_generate_commit_message_with', taskAgentLabel)} disabled={!passed||task.committed||busy||!task.codex_thread_id} onClick={generateCommitMessage}><Sparkles size={14}/>{t('main_auto_generate')}</button><button type="button" disabled={!passed||task.committed||busy} onClick={()=>action('commit',{message:task.commit_message})}><GitCommit size={16}/>{t('main_commit')}</button>{commitRetry?.taskId===task.id&&<button type="button" className="retry-commit" disabled={!passed||task.committed||busy} onClick={retryCommit}><GitCommit size={14}/>{busy?t('main_retrying'):t('main_retry_with_git_add')}</button>}<button type="button" className="push" disabled={!task.committed||task.pushed||busy} onClick={()=>action('push')}><Upload size={16}/>{t('main_push')}</button><button type="button" className="merge-request" disabled={!task.pushed||!!task.merge_request_url||busy} onClick={()=>action('merge-request')}><GitPullRequest size={16}/>{task.merge_request_url?t('main_mr_created'):t('main_create_mr')}</button><button type="button" className="delete-session delivery-delete" onClick={deleteSession} disabled={busy||running||!isTaskOwner} title={running?t('main_stop_session_first'):!isTaskOwner?t('main_only_owner_can_manage'):t('delete_session')}><Trash2 size={15}/>{t('delete_session')}</button></div></div>
            {passed&&!task.git_integration?.merged_into_develop&&<div className="final-approval"><button type="button" className="push" disabled={busy||running} onClick={approveTask}><GitMerge size={16}/>{t('approve_and_merge')}</button><small>{t('main_merge_waits_for_approval')}</small></div>}
            <GitPanel taskId={task.task_id} repoPath={task.project_path} branch={task.branch} baseBranch={task.base_branch||'sandbox'} integration={task.git_integration}/>
            <details className="codex-cli" aria-label={`${selectedAgentLabel} CLI`}>
              <summary className="codex-cli-title"><Terminal size={16}/> {t('git_tasks_col_status')} {selectedAgentLabel} <small>{form.agent_type==='codex'?t('main_equivalent_to_status_model'):t('main_claude_code_login_status')}</small></summary>
              <button type="button" className="codex-status-refresh" onClick={refreshAgentStatus} disabled={agentStatusLoading}>{agentStatusLoading?t('main_loading_dots'):t('update')}</button>
              <button type="button" className={`windows-notifications ${windowsNotifications?'active':''}`} onClick={toggleWindowsNotifications} aria-pressed={windowsNotifications}><Bell size={14}/>{windowsNotifications?t('main_windows_notification_enabled'):t('main_enable_windows_notification')}</button>
              {agentStatusLoading&&!agentStatus?<Skeleton variant="cards" count={4}/>:!agentStatus?<p className="codex-status-empty">{agentStatusLoading?tf('main_connecting_to_named', selectedAgentLabel):tf('main_status_unavailable_named', selectedAgentLabel)}</p>:<><div className="codex-status-overview"><div><small>{t('main_account')}</small><b>{agentStatus.account?.planType||agentStatus.account?.type||'—'}</b></div><div><small>{activeAgentModel?t('default_model'):t('provider')}</small><b dir="ltr">{activeAgentModel?.displayName||activeAgentModel?.model||agentStatus.account?.apiProvider||'—'}</b></div>{form.agent_type==='codex'&&<><div><small>{t('main_usage_today')}</small><b>{tf('main_token_count', number(agentUsage.at(-1)?.tokens))}</b></div><div><small>{t('main_usage_last_7_days')}</small><b>{tf('main_token_count', number(agentUsage.slice(-7).reduce((sum,bucket)=>sum+(bucket.tokens||0),0)))}</b></div></>}</div><div className="codex-rate-limits">{visibleAgentRateLimits.map(limit=><article key={limit.limitId}><b>{limit.limitName||limit.limitId||selectedAgentLabel}</b>{limit.primary&&<span>{t('main_remaining')} {number(100-(limit.primary.usedPercent||0))}{t('main_percent_in_range')} {number(limit.primary.windowDurationMins)} {t('minute')} <small>{t('main_reset_at')} {resetAt(limit.primary.resetsAt)}</small></span>}{limit.secondary&&<span>{t('main_remaining')} {number(100-(limit.secondary.usedPercent||0))}{t('main_percent_in_range')} {number(limit.secondary.windowDurationMins)} {t('minute')} <small>{t('main_reset_at')} {resetAt(limit.secondary.resetsAt)}</small></span>}</article>)}</div>{agentStatus.models?.length>0&&<small className="codex-models">{t('main_available_models')} {agentStatus.models.map(model=>model.displayName||model.model).join(t('agent_suggest_separator'))}</small>}</>}
            </details>
          </>}
        </section>
      </div>
    </main>
    {showTodoModal&&<ModalShell label={t('upcoming_tasks')} onClose={()=>setShowTodoModal(false)}><div className="todo-modal" data-ui="M1"><UiTag id="M1" name="Todo"/><button className="todo-modal-close" type="button" onClick={()=>setShowTodoModal(false)} aria-label={t('agent_suggest_dismiss')}>×</button><TodoPanel task={task} sessions={sessions} todoDraft={todoDraft} setTodoDraft={setTodoDraft} todoTarget={todoTarget} setTodoTarget={setTodoTarget} todoScheduledFor={todoScheduledFor} setTodoScheduledFor={setTodoScheduledFor} addTodo={addTodo} sendTodo={sendTodo} removeTodo={removeTodo} busy={busy} running={running}/></div></ModalShell>}
  </div>
}

const compactMenuQuery='(max-width: 960px)';

function App(){
  const [workspaces,setWorkspaces]=useState(loadWorkspaces);
  const [activeWorkspace,setActiveWorkspace]=useState(()=>localStorage.getItem(workspaceStorageKey()+'-active')||loadWorkspaces()[0].id);
  const [view,setView]=useState(()=>{const saved=loadSession();return saved&&isTeamAdmin(saved)?'team-admin':'sdlc'});
  const [session,setSession]=useState(loadSession);
  const [scopeRevision,setScopeRevision]=useState(0);
  const sessionRequest=useRef(null);
  const [adminTab,setAdminTab]=useState(()=>isSuperAdmin(loadSession())?'new-team':'members');
  const [loginMode,setLoginMode]=useState('admin');
  const [theme,setTheme]=useState(()=>getInitialTheme(localStorage));
  const [menuCollapsed,setMenuCollapsed]=useState(()=>localStorage.getItem('taskloom-admin-menu-collapsed')==='true');
  const [drawerOpen,setDrawerOpen]=useState(false);
  const [compact,setCompact]=useState(()=>window.matchMedia(compactMenuQuery).matches);
  useEffect(()=>{
    const query=window.matchMedia(compactMenuQuery);
    function syncMenu(){
      setCompact(query.matches);
      setDrawerOpen(false);
    }
    syncMenu();
    query.addEventListener('change',syncMenu);
    return ()=>query.removeEventListener('change',syncMenu);
  },[]);
  const {t, language, direction} = useTranslation();
  useEffect(()=>{
    if(!session?.token)return;
    return connectLive(API,session.token,()=>{
      if(loadSession()?.token===session.token)clearSession();
      setSession(null);
    });
  },[session?.token]);
  function refreshSession(){
    if(sessionRequest.current?.token===session?.token && sessionRequest.current)return sessionRequest.current.promise;
    const pending={token:session?.token};
    pending.promise=readSession().finally(()=>{
      if(sessionRequest.current===pending)sessionRequest.current=null;
    });
    sessionRequest.current=pending;
    return pending.promise;
  }
  async function readSession(){
    const saved=loadSession();
    if(!saved?.token)return;
    const response=await fetch(API+'/api/auth/me',{headers:authHeaders()});
    if(loadSession()?.token!==saved.token)return;
    if(response.status===401){clearSession();setSession(null);return}
    if(!response.ok)throw Error('Session temporarily unavailable');
    const next={...saved,...await response.json(),token:saved.token};
    if(loadSession()?.token!==saved.token)return;
    const grants=value=>new Set([
      ...(value.team_admin_projects||[]).map(id=>'admin/'+id),
      ...Object.entries(value.team_projects||{}).flatMap(([team,ids])=>ids.map(id=>team+'/'+id)),
      ...(value.access||[]).flatMap(row=>row.permissions.map(permission=>
        JSON.stringify([row.team_id,row.project_id,row.stage_id,permission]))),
    ]);
    const allowed=grants(next);
    if([...grants(saved)].some(grant=>!allowed.has(grant)))setScopeRevision(v=>v+1);
    saveSession(next);
    setSession(next);
  }
  useLive('access projects', refreshSession, !!session?.token);
  useEffect(()=>{refreshSession().catch(()=>{})},[]);
  function completeLogin(next,loginType){saveSession(next);const tabs=loadWorkspaces();setWorkspaces(tabs);setActiveWorkspace(localStorage.getItem(workspaceStorageKey()+'-active')||tabs[0].id);setSession(next);const isSuper=isSuperAdmin(next);const target=isSuper?'super':loginType||(isTeamAdmin(next)?'admin':'member');setAdminTab(isSuper?'new-team':'members');setView(target==='member'?'sdlc':'team-admin')}
  function logout(){revokeSession(session);clearSession();setSession(null);setCommands(false);setView('sdlc');setLoginMode('admin')}
  useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem('taskloom-theme',theme)},[theme]);
  useEffect(()=>{localStorage.setItem(workspaceStorageKey(),JSON.stringify(workspaces.map(({id,title})=>({id,title}))));if(!workspaces.some(item=>item.id===activeWorkspace))setActiveWorkspace(workspaces[0].id)},[workspaces,activeWorkspace]);
  useEffect(()=>{localStorage.setItem(workspaceStorageKey()+'-active',activeWorkspace)},[activeWorkspace]);
  useEffect(()=>{localStorage.setItem('taskloom-admin-menu-collapsed',String(menuCollapsed))},[menuCollapsed]);
  useEffect(()=>{
    if(view==='tasks'){
      document.querySelector('.workspace-tab.active')?.scrollIntoView?.({block:'nearest',inline:'nearest'});
    }
  },[activeWorkspace,view]);
  function addWorkspace(){const next=newWorkspace(workspaces.length+1);setWorkspaces(current=>[...current,next]);setActiveWorkspace(next.id)}
  function closeWorkspace(id,e){e.stopPropagation();if(workspaces.length===1)return;const index=workspaces.findIndex(item=>item.id===id),remaining=workspaces.filter(item=>item.id!==id);setWorkspaces(remaining);localStorage.removeItem(`${workspaceStorageKey()}-${id}-state`);localStorage.removeItem(`${workspaceStorageKey()}-${id}-active-session`);if(activeWorkspace===id)setActiveWorkspace(remaining[Math.max(0,index-1)].id)}
  function updateIdentity(id,title,status){setWorkspaces(current=>current.map(item=>item.id===id&&(item.title!==title||item.status!==status)?{...item,title,status}:item))}
  const superAdmin=isSuperAdmin(session);
  const teamAdmin=isTeamAdmin(session)&&!superAdmin;
  const panelTabs=superAdmin?[['new-team',t('team_create_team'),Plus],['users',t('team_users'),UserRound],['projects',t('projects'),Folder]]:teamAdmin?[['members',t('team_members'),Users],['roles',t('team_roles_and_permissions'),KeyRound],['assignments',t('team_project_stage_scope'),Link2],['projects',t('team_team_projects'),Folder]]:[];
  const roleLabel=superAdmin?t('team_role_super_admin'):teamAdmin?t('team_role_team_admin'):t('team_role_regular_user');
  const RoleIcon=superAdmin?ShieldCheck:teamAdmin?Users:UserRound;
  const adminArea=superAdmin?t('team_area_system'):t('team_area_team');
  const workspaceArea=t('workspace_label');
  const activePanelTab=panelTabs.find(([tabId])=>tabId===adminTab);
  const viewTitles={overview:t('overview'),tasks:t('tasks'),'create-task':t('create_task'),roles:t('roles'),sdlc:t('sdlc_platform'),releases:t('release_management'),executions:t('exec_nav'),projects:t('projects'),settings:t('settings_nav')};
  const inAdminPanel=view==='team-admin';
  const breadcrumbArea=inAdminPanel?adminArea:(superAdmin?adminArea:workspaceArea);
  const breadcrumbPage=inAdminPanel?(activePanelTab?activePanelTab[1]:adminArea):(viewTitles[view]||t('sdlc_platform'));
  const sdlcMenu=superAdmin?[['roles',t('sdlc_roles_heading'),Users]]:[['overview',t('overview'),LayoutDashboard],['projects',t('projects'),Folder],['tasks',t('nav_task_stack'),ClipboardList],...(hasAnyPermission(session,'sdlc.view')?[['create-task',t('create_task'),MessageCircle]]:[]),...(teamAdmin?[['roles',t('sdlc_roles_heading'),Users]]:[]),['sdlc',t('sdlc_platform'),BarChart3],['executions',t('exec_nav'),Activity],...(hasAnyPermission(session,'release.manage')?[['releases',t('release_management'),Package]]:[])];
  useEffect(()=>{if(superAdmin)setAdminTab(current=>['new-team','users','projects'].includes(current)?current:'new-team');else if(teamAdmin)setAdminTab(current=>['members','roles','assignments','projects'].includes(current)?current:'members')},[session?.token,session?.user?.is_super_admin]);
  useEffect(()=>{
    if(superAdmin&&!['team-admin','roles','settings'].includes(view))setView('team-admin');
    if(!superAdmin && session && (
      (!teamAdmin && ['team-admin','roles'].includes(view)) ||
      (view==='releases' && !hasAnyPermission(session,'release.manage')) ||
      (view==='create-task' && !hasAnyPermission(session,'sdlc.view'))
    ))setView('sdlc');
  },[session,superAdmin,teamAdmin,view]);
  const scopeKey=JSON.stringify([session?.user?.id,superAdmin,teamAdmin,scopeRevision]);
  const userBadge=<MyProfile key={scopeKey} session={session}/>;
﻿  const [commands,setCommands]=useState(false);
  const [shortcutOpen,setShortcutOpen]=useState(false);
  const [focusProject,setFocusProject]=useState('');
  const [focusTask,setFocusTask]=useState('');
  // User-selectable accent colour (orange is the TaskLoom default).
  const [accentColor,setAccentColor]=useState(()=>localStorage.getItem('taskloom-accent-color')||'orange');
  useEffect(()=>{localStorage.setItem('taskloom-accent-color',accentColor)},[accentColor]);
  const [appearanceOpen,setAppearanceOpen]=useState(false);
  const ACCENTS=['orange','red','blue','green','purple'];

  // Global shortcuts: Ctrl/Cmd+B sidebar, Ctrl/Cmd+J theme, ? shortcut help.
  useEffect(()=>{
    function onKey(event){
      const mod=event.ctrlKey||event.metaKey;
      if(!session || event.isComposing)return;
      if(event.key==='?' && !event.target?.closest?.('input,textarea,select,[contenteditable=true]') && !document.querySelector('[role=dialog]')){
        event.preventDefault();setShortcutOpen(true);return
      }
      if(!mod)return;
      const key=event.key.toLowerCase();
      if(session && (event.code==='KeyK'||key==='k')){event.preventDefault();if(!document.querySelector('[role=dialog]')||commands)setCommands(!commands);return}
      if(key==='b'){event.preventDefault();setMenuCollapsed(value=>!value)}
      else if(key==='j'){event.preventDefault();setTheme(nextTheme(theme))}
      else if(key==='escape'){setFocusTask('')}
    }
    window.addEventListener('keydown',onKey);
    return ()=>window.removeEventListener('keydown',onKey);
  },[theme,session,commands]);

  // Notifications are stored per user in the database and served by /api/notifications.
  function openNotificationTask(notification){
    if(!notification?.taskId)return;
    if(!hasAnyPermission(session,'sdlc.view'))return;
    setFocusProject(notification.projectId||'');
    setFocusTask(notification.taskId);
    setView('sdlc');
  }

  const navGroups=useMemo(()=>{
    if(superAdmin){
      const items=panelTabs.map(([tabId,label,Icon])=>({id:`panel-${tabId}`,label,Icon,active:view==='team-admin'&&adminTab===tabId,onSelect:()=>{setDrawerOpen(false);setAdminTab(tabId);setView('team-admin')}}));
      items.push({id:'settings',label:t('settings_nav'),Icon:Settings,active:view==='settings',onSelect:()=>{setDrawerOpen(false);setView('settings')}});
      return [{id:'administration',label:adminArea,items}];
    }
    const byId=Object.fromEntries(sdlcMenu.map(([id,label,Icon])=>[id,{id,label,Icon}]));
    const pick=ids=>ids.filter(id=>byId[id]).map(id=>byId[id]);
    const groups=[
      {id:'workspace',label:t('nav_group_workspace'),items:pick(['overview','projects','tasks','create-task'])},
      {id:'engineering',label:t('nav_group_engineering'),items:pick(['sdlc','executions','releases'])},
    ];
    const adminItems=panelTabs.map(([tabId,label,Icon])=>({id:`panel-${tabId}`,label,Icon,active:view==='team-admin'&&adminTab===tabId,onSelect:()=>{setDrawerOpen(false);setAdminTab(tabId);setView('team-admin')}}));
    adminItems.push({id:'settings',label:t('settings_nav'),Icon:Settings,active:view==='settings',onSelect:()=>{setDrawerOpen(false);setView('settings')}});
    groups.push({id:'administration',label:t('nav_group_administration'),items:adminItems,special:true});
    return groups.map(group=>({...group,items:group.items.map(item=>item.onSelect?item:{...item,active:view===item.id,onSelect:()=>{setDrawerOpen(false);if(item.id!=='sdlc')setFocusProject('');setView(item.id)}})}));
  },[superAdmin,panelTabs,sdlcMenu,view,adminTab,adminArea,t]);

  const navigation= <>
      <div className="admin-menu-header"><span className="admin-menu-mark"><Bot size={19}/></span><div className="admin-menu-name"><strong>Taskloom</strong><small className="admin-menu-role"><RoleIcon size={11} aria-hidden="true"/>{roleLabel}</small></div>{compact
          ? <Dialog.Close className="admin-menu-toggle" aria-label={t('close_menu')}><X size={21}/></Dialog.Close>
          : <button type="button" className="admin-menu-toggle" onClick={()=>setMenuCollapsed(value=>!value)} aria-label={menuCollapsed?t('shell_expand'):t('shell_collapse')} aria-expanded={!menuCollapsed} title={menuCollapsed?t('shell_expand'):t('shell_collapse')}><Menu size={20}/></button>}</div>
      <nav className="admin-menu-nav" aria-label={t('dashboard_sections')}>
        {navGroups.map((group,groupIndex)=><div key={group.id} className="tl-nav-group" data-group={group.id}>
          {!menuCollapsed&&<span className="tl-section-label">{group.label}</span>}
          {group.items.map(item=>{
            const Icon=item.Icon;
            const active=item.active;
            return <button key={item.id} type="button" className={`admin-menu-item ${active?'active':''}`} aria-current={active?'page':undefined} title={item.label} onClick={item.onSelect}>
              <Icon size={17} aria-hidden="true"/><span>{item.label}</span>
            </button>;
          })}
        </div>)}
      </nav>
      {compact&&<div className="menu-preferences">{userBadge}</div>}
    </>;


  if(!session)return <Theme accentColor={accentColor} grayColor="sage" radius="large" appearance={theme} panelBackground="solid"><DirectionProvider dir={direction}><DialogHost/><div className="login-gate-page" dir={direction}><AdminLoginModal mode={loginMode} gate onSuccess={completeLogin} onSwitchMode={setLoginMode}/></div></DirectionProvider></Theme>;
  return <Theme accentColor={accentColor} grayColor="sage" radius="large" appearance={theme} panelBackground="solid"><DirectionProvider dir={direction}><DialogHost/><ToastProvider><div className={`taskloom-browser ${!compact&&menuCollapsed?'admin-menu-collapsed':''}`} dir={direction}>
    <header className="app-topbar">
      {compact&&<Dialog.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
        <Dialog.Trigger className="admin-menu-toggle" aria-label={t('shell_open_menu')}><Menu size={21}/></Dialog.Trigger>
        <Dialog.Overlay className="menu-backdrop"/>
        <Dialog.Content className="admin-menu mobile-menu" dir={direction} aria-describedby={undefined}>
          <Dialog.Title className="sr-only">{t('main_menu')}</Dialog.Title>
          {navigation}
        </Dialog.Content>
      </Dialog.Root>}
      <div className="app-topbar-title">
        <nav className="app-breadcrumb" aria-label={t('nav_breadcrumb')}><span className="app-breadcrumb-area">{breadcrumbArea}</span><ChevronLeft size={14} className="app-breadcrumb-sep" aria-hidden="true"/><strong className="app-breadcrumb-page" aria-current="page">{breadcrumbPage}</strong></nav>
      </div>
      <div className="app-topbar-actions">
        <button className="tl-command-trigger" aria-label={t('cmd_search')} title={t('cmd_search')} onClick={()=>setCommands(true)}><Search size={16}/><kbd dir="ltr">Ctrl K</kbd></button>
        <div className="tl-popover-wrap">
          <button type="button" className="tl-icon-btn" aria-label={t('appearance_title')} aria-expanded={appearanceOpen} title={t('appearance_title')} onClick={()=>setAppearanceOpen(v=>!v)}>
            <Palette size={16}/>
          </button>
          {appearanceOpen&&<><div className="tl-popover-backdrop" onClick={()=>setAppearanceOpen(false)}/><div className="tl-popover tl-appearance" role="dialog" aria-label={t('appearance_title')}>
            <div className="tl-popover-head"><span>{t('appearance_title')}</span><button type="button" className="tl-icon-btn" onClick={()=>setAppearanceOpen(false)} aria-label={t('dialog_cancel_button')}><X size={14}/></button></div>
            <div className="tl-appearance-body">
              <div className="tl-appearance-row">
                <span>{t('settings_theme')}</span>
                <button type="button" className="tl-btn" onClick={()=>setTheme(nextTheme(theme))}>{theme==='dark'?<Sun size={14}/>:<Moon size={14}/>}{theme==='dark'?t('light'):t('dark')}</button>
              </div>
              <div className="tl-appearance-row tl-appearance-accent">
                <span>{t('appearance_accent')}</span>
                <div className="tl-accent-swatches">
                  {ACCENTS.map(color=><button key={color} type="button"
                    className={`tl-accent-swatch ${accentColor===color?'active':''}`}
                    style={{background:`var(--${color}-9)`}}
                    onClick={()=>setAccentColor(color)}
                    title={t(`theme_${color}`)} aria-label={t(`theme_${color}`)} aria-pressed={accentColor===color}/>)}
                </div>
              </div>
            </div>
          </div></>}
        </div>
        <LanguageSelector className="language-selector"/>
        <NotificationsBell onOpenTask={openNotificationTask}/>
        {!compact&&userBadge}
        <button type="button" className="topbar-logout-btn" onClick={logout} title={t('team_logout')} aria-label={t('team_logout')}><LogOut size={15}/><span>{t('team_logout')}</span></button>
      </div>
    </header>
    {!compact&&<aside className="admin-menu" aria-label={t('main_menu')}>{navigation}</aside>}
    {view!=='tasks'&&<div className="dashboard-pane" key={scopeKey}>{view==='create-task'?<CreateTaskPage onCreated={()=>setView('sdlc')}/>:view==='sdlc'?<SDLCDashboard session={session} refreshSession={refreshSession} initialProject={focusProject} initialTab={focusProject?'tasks':''} focusTask={focusTask} onFocusTaskDone={()=>setFocusTask('')}/>:view==='executions'?<ExecutionsPage/>:view==='projects'?<ProjectsPage onOpen={id => { setFocusProject(id || ''); setView('sdlc'); }}/>:view==='releases'?<ReleaseManagement/>:view==='roles'?<SdlcRoles t={t} canManage={superAdmin}/>:view==='settings'?<SettingsPage theme={theme} accentColor={accentColor} onAccent={setAccentColor} onToggleTheme={()=>setTheme(nextTheme(theme))} onLanguage={code=>{if(code!==language){localStorage.setItem('taskloom.language',code);location.reload();}}}/>:view==='team-admin'?<TeamAdminPanel session={session} tab={adminTab} onTabChange={setAdminTab}/>:<DashboardOverview onNavigate={setView} canChat={hasAnyPermission(session,'sdlc.view')} onTask={hasAnyPermission(session,'sdlc.view')?openNotificationTask:undefined}/>}</div>}
    <div className="tasks-shell" hidden={view!=='tasks'}>
      <nav className="workspace-tabbar" aria-label={t('main_work_tabs')}>{workspaces.map(item=><button type="button" key={item.id} className={`workspace-tab ${activeWorkspace===item.id?'active':''}`} onClick={()=>setActiveWorkspace(item.id)} aria-selected={activeWorkspace===item.id}><i className={item.status||'draft'}/><span>{item.title}</span>{workspaces.length>1&&<X className="workspace-tab-close" size={14} onClick={e=>closeWorkspace(item.id,e)} aria-label={tf('main_close_named', item.title)}/>}</button>)}<button type="button" className="workspace-tab-add" onClick={addWorkspace} title={t('main_new_task')} aria-label={t('main_new_task')}><Plus size={15}/></button></nav>
      {workspaces.map(item=><div className="workspace-pane" key={item.id} hidden={activeWorkspace!==item.id}><TaskWorkspace workspaceId={item.id} active={view==='tasks'&&activeWorkspace===item.id} onIdentityChange={(title,status)=>updateIdentity(item.id,title,status)}/></div>)}
    </div>
    {commands&&<CommandPalette key={scopeKey} groups={navGroups} t={t} searchData={!superAdmin&&hasAnyPermission(session,'sdlc.view')}
      onClose={()=>setCommands(false)} onTask={openNotificationTask} onProject={id=>{setFocusTask('');setFocusProject(id);setView('sdlc')}}/>}
    <ShortcutHelp open={shortcutOpen} onClose={()=>setShortcutOpen(false)}/>
  </div></ToastProvider></DirectionProvider></Theme>;
}

createRoot(document.getElementById('root')).render(
  <TranslationProvider>
    <App/>
  </TranslationProvider>
);
