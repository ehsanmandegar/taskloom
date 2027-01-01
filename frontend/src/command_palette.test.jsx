import React from 'react';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {CommandPalette} from './command_palette.jsx';
import {authJson} from './auth.js';

vi.mock('./auth.js',()=>({authJson:vi.fn()}));
afterEach(()=>{cleanup();vi.clearAllMocks()});

function setup(searchData) {
  const onTask=vi.fn(), onClose=vi.fn(), onSelect=vi.fn();
  const groups=[{label:'Workspace',items:['Overview','Projects'].map(label=>({id:label,label,Icon:()=>null,onSelect}))}];
  render(<CommandPalette groups={groups} searchData={searchData} t={key=>key} onClose={onClose} onTask={onTask}/>);
  return {input:screen.getByRole('combobox'),onTask,onClose,onSelect};
}

it('limits navigation to the supplied destinations and skips data requests without permission',async()=>{
  const {input,onSelect,onClose}=setup(false);
  expect(screen.getAllByRole('option')).toHaveLength(2);
  fireEvent.change(input,{target:{value:'Projects'}});
  await new Promise(resolve=>setTimeout(resolve,240));
  expect(authJson).not.toHaveBeenCalled();
  fireEvent.keyDown(input,{key:'Enter'});
  expect(onSelect).toHaveBeenCalledOnce();
  expect(onClose).toHaveBeenCalledOnce();
});

it('navigates project and task results with arrow keys and Enter',async()=>{
  authJson.mockResolvedValueOnce([{id:'p',name:'Atlas'}]).mockResolvedValueOnce([{title:'Atlas review',base_task:{task_id:'T1'},project_config_id:'p'}]);
  const {input,onTask}=setup(true);
  fireEvent.change(input,{target:{value:'atlas'}});
  await screen.findByText('Atlas review');
  fireEvent.keyDown(input,{key:'ArrowDown'});
  fireEvent.keyDown(input,{key:'Enter'});
  expect(onTask).toHaveBeenCalledWith({taskId:'T1',projectId:'p'});
});
