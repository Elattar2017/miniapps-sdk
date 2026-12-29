/**
 * FileUploadComponent Test Suite
 */

import React from 'react';
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { FileUploadComponent } from '../../../src/schema/components/FileUploadComponent';
import { COMPONENT_SPECS } from '../../../src/schema/ComponentSpecs';
import type { RenderContext, SchemaNode } from '../../../src/types';

jest.mock('react-native');

function makeContext(overrides?: Partial<RenderContext>): RenderContext {
  return {
    tenantId: 'test-tenant',
    moduleId: 'test-module',
    screenId: 'test-screen',
    data: {},
    state: {},
    user: { id: 'user-1' },
    designTokens: {
      colors: {
        primary: '#0066CC',
        background: '#FFFFFF',
        surface: '#F9FAFB',
        text: '#111827',
        border: '#E5E7EB',
      },
      typography: { fontFamily: 'System', baseFontSize: 14 },
      spacing: { unit: 4 },
      borderRadius: { default: 8 },
    },
    onAction: jest.fn(),
    onStateChange: jest.fn(),
    ...overrides,
  };
}

function makeNode(overrides?: Partial<SchemaNode>): SchemaNode {
  return {
    type: 'file_upload',
    id: 'file1',
    label: 'Upload Document',
    onPress: { action: 'file_select' as any, payload: { accept: '*/*' } },
    ...overrides,
  };
}

describe('FileUploadComponent', () => {
  // ---------------------------------------------------------------------------
  // Rendering tests
  // ---------------------------------------------------------------------------

  describe('rendering', () => {
    it('renders without crashing', () => {
      const node = makeNode();
      const ctx = makeContext();
      let tree: ReactTestRenderer;
      act(() => {
        tree = create(React.createElement(FileUploadComponent, { node, context: ctx }));
      });
      expect(tree!.toJSON()).toBeTruthy();
    });

    it('renders default label "Select File" when no label', () => {
      const node = makeNode({ label: undefined });
      const ctx = makeContext();
      let tree: ReactTestRenderer;
      act(() => {
        tree = create(React.createElement(FileUploadComponent, { node, context: ctx }));
      });
      const labels = tree!.root.findAll((el: any) => el.children?.includes('Select File'));
      expect(labels.length).toBeGreaterThan(0);
    });

    it('renders custom label from node.label', () => {
      const node = makeNode({ label: 'Upload Document' });
      const ctx = makeContext();
      let tree: ReactTestRenderer;
      act(() => {
        tree = create(React.createElement(FileUploadComponent, { node, context: ctx }));
      });
      const labels = tree!.root.findAll((el: any) => el.children?.includes('Upload Document'));
      expect(labels.length).toBeGreaterThan(0);
    });

    it('renders with dashed border style', () => {
      const node = makeNode();
      const ctx = makeContext();
      let tree: ReactTestRenderer;
      act(() => {
        tree = create(React.createElement(FileUploadComponent, { node, context: ctx }));
      });
      const dashed = tree!.root.findAll((el: any) => el.props.style?.borderStyle === 'dashed');
      expect(dashed.length).toBeGreaterThan(0);
    });

    it('renders with primary color border when not disabled', () => {
      const node = makeNode();
      const ctx = makeContext();
      let tree: ReactTestRenderer;
      act(() => {
        tree = create(React.createElement(FileUploadComponent, { node, context: ctx }));
      });
      const primaryBorder = tree!.root.findAll(
        (el: any) => el.props.style?.borderColor === '#0066CC',
      );
      expect(primaryBorder.length).toBeGreaterThan(0);
    });
  });

  // ---------------------------------------------------------------------------
  // COMPONENT_SPECS registration (Fix 4)
  // ---------------------------------------------------------------------------

  describe('COMPONENT_SPECS registration', () => {
    it('should be registered in COMPONENT_SPECS as file_upload', () => {
      expect(COMPONENT_SPECS).toHaveProperty('file_upload');
      expect(COMPONENT_SPECS.file_upload.type).toBe('file_upload');
      expect(COMPONENT_SPECS.file_upload.category).toBe('input');
    });

    it('registers the upload component exactly once', () => {
      expect(Object.values(COMPONENT_SPECS).filter(spec => spec.type === 'file_upload')).toHaveLength(1);
    });
  });

  // ---------------------------------------------------------------------------
  // Disabled state tests
  // ---------------------------------------------------------------------------

  describe('disabled state', () => {
    it('renders with opacity 0.5 when disabled', () => {
      const node = makeNode({ disabled: 'true' });
      const ctx = makeContext();
      let tree: ReactTestRenderer;
      act(() => {
        tree = create(React.createElement(FileUploadComponent, { node, context: ctx }));
      });
      const opaque = tree!.root.findAll((el: any) => el.props.style?.opacity === 0.5);
      expect(opaque.length).toBeGreaterThan(0);
    });

    it('disabled button has disabled=true', () => {
      const node = makeNode({ disabled: 'true' });
      const ctx = makeContext();
      let tree: ReactTestRenderer;
      act(() => {
        tree = create(React.createElement(FileUploadComponent, { node, context: ctx }));
      });
      const disabledEls = tree!.root.findAll((el: any) => el.props.disabled === true);
      expect(disabledEls.length).toBeGreaterThan(0);
    });

    it('does not call onAction when disabled and pressed', () => {
      const onAction = jest.fn();
      const node = makeNode({ disabled: 'true' });
      const ctx = makeContext({ onAction });
      let tree: ReactTestRenderer;
      act(() => {
        tree = create(React.createElement(FileUploadComponent, { node, context: ctx }));
      });

      const touchables = tree!.root.findAll((el: any) => typeof el.props.onPress === 'function');
      expect(touchables.length).toBeGreaterThan(0);

      act(() => {
        touchables[0].props.onPress();
      });
      expect(onAction).not.toHaveBeenCalled();
    });
  });

  // ---------------------------------------------------------------------------
  // File info display tests
  // ---------------------------------------------------------------------------

  describe('file info display', () => {
    it('does not show file info when no file in state', () => {
      const node = makeNode();
      const ctx = makeContext({ state: {} });
      let tree: ReactTestRenderer;
      act(() => {
        tree = create(React.createElement(FileUploadComponent, { node, context: ctx }));
      });
      // No file name should appear
      const fileNames = tree!.root.findAll((el: any) => el.children?.includes('report.pdf'));
      expect(fileNames.length).toBe(0);
    });

    it('disables unsupported hosts and ignores legacy metadata and press actions',()=>{
      const ctx=makeContext({state:{file1:{name:'secret.pdf',uri:'file:///secret'}}});
      let tree!:ReactTestRenderer;
      act(()=>{tree=create(<FileUploadComponent node={makeNode()} context={ctx}/>);});
      const button=tree.root.findAll(el=>el.props.accessibilityRole==='button')[0];
      expect(button.props.disabled).toBe(true);
      act(()=>button.props.onPress());
      expect(ctx.onAction).not.toHaveBeenCalled();
      expect(JSON.stringify(tree.toJSON())).not.toContain('secret');
    });

    it('retries the same file, emits a single safe completion, and removes the ID',async()=>{
      const release=jest.fn();
      const upload=jest.fn().mockRejectedValueOnce(Error('file:///private')).mockResolvedValue('att_ok');
      const pick=jest.fn().mockResolvedValue({size:22,type:'image/png',upload,release});
      const ctx=makeContext({attachmentHandler:{pick}});
      const node=makeNode({bind:'$state.proof',onChange:{action:'go_back'},onError:{action:'go_back'}});
      let tree!:ReactTestRenderer;
      const render=()=> <FileUploadComponent node={node} context={ctx}/>;
      act(()=>{tree=create(render());});
      const press=(name:string)=>tree.root.findAll(el=>el.props.accessibilityLabel===name)[0].props.onPress();
      await act(async()=>{await press('Upload Document')});
      expect(ctx.onAction).toHaveBeenCalledWith(expect.objectContaining({payload:{value:'upload_failed'}}));
      await act(async()=>{await press('Retry')});
      expect(pick).toHaveBeenCalledTimes(1);
      expect(upload).toHaveBeenCalledTimes(2);
      expect(release).toHaveBeenCalledTimes(1);
      expect(ctx.onStateChange).toHaveBeenLastCalledWith('proof','att_ok');
      expect(ctx.onAction).toHaveBeenCalledTimes(2);
      expect(ctx.onAction).toHaveBeenLastCalledWith(expect.objectContaining({payload:{value:'att_ok'}}));
      ctx.state={proof:'att_ok'};
      act(()=>tree.update(render()));
      act(()=>press('Remove'));
      expect(ctx.onStateChange).toHaveBeenLastCalledWith('proof','');
    });

    it('aborts an active transfer and ignores late progress and completion',async()=>{
      let finish!:(id:string)=>void;
      const upload=jest.fn(()=>new Promise<string>(resolve=>{finish=resolve}));
      const release=jest.fn();
      const ctx=makeContext({attachmentHandler:{pick:async()=>({size:1,type:'image/png',upload,release})}});
      const node=makeNode({onChange:{action:'go_back'}});
      let tree!:ReactTestRenderer;
      act(()=>{tree=create(<FileUploadComponent node={node} context={ctx}/>);});
      const button=()=>tree.root.findAll(el=>el.props.accessibilityRole==='button')[0];
      await act(async()=>{void button().props.onPress();await Promise.resolve()});
      const request=(upload.mock.calls as any)[0][0];
      act(()=>request.onProgress(0.4));
      expect(JSON.stringify(tree.toJSON())).toContain('40%');
      act(()=>button().props.onPress());
      expect(request.signal.aborted).toBe(true);
      await act(async()=>{request.onProgress(1);finish('att_late')});
      expect(ctx.onAction).not.toHaveBeenCalled();
      expect(release).toHaveBeenCalledTimes(1);
      expect(ctx.onStateChange).toHaveBeenLastCalledWith('file1','');
    });

    it.each([[6,'application/pdf','invalid_size'],[1,'text/html','invalid_type'],[1,'image/png','invalid_id']] as const)
    ('rejects unsafe results for %s bytes of %s',async(size,type,code)=>{
      const upload=jest.fn().mockResolvedValue('file:///private');
      const ctx=makeContext({attachmentHandler:{pick:async()=>({size,type,upload})}});
      const node=makeNode({maxSize:5,onError:{action:'go_back'}});
      let tree!:ReactTestRenderer;
      act(()=>{tree=create(<FileUploadComponent node={node} context={ctx}/>);});
      await act(async()=>{await tree.root.findAll(el=>el.props.accessibilityRole==='button')[0].props.onPress()});
      expect(ctx.onAction).toHaveBeenCalledWith(expect.objectContaining({payload:{value:code}}));
      expect(ctx.onStateChange).toHaveBeenCalledTimes(1);
      expect(ctx.onStateChange).toHaveBeenCalledWith('file1',null);
      expect(upload).toHaveBeenCalledTimes(code==='invalid_id'?1:0);
    });
  });

  // ---------------------------------------------------------------------------
  // Accessibility tests
  // ---------------------------------------------------------------------------

  describe('accessibility', () => {
    it('sets accessibilityRole to button', () => {
      const node = makeNode();
      const ctx = makeContext();
      let tree: ReactTestRenderer;
      act(() => {
        tree = create(React.createElement(FileUploadComponent, { node, context: ctx }));
      });
      const buttons = tree!.root.findAll(
        (el: any) => el.props.accessibilityRole === 'button',
      );
      expect(buttons.length).toBeGreaterThan(0);
    });

    it('sets accessibilityLabel to label text', () => {
      const node = makeNode({ label: 'Upload Document' });
      const ctx = makeContext();
      let tree: ReactTestRenderer;
      act(() => {
        tree = create(React.createElement(FileUploadComponent, { node, context: ctx }));
      });
      const labeled = tree!.root.findAll(
        (el: any) => el.props.accessibilityLabel === 'Upload Document',
      );
      expect(labeled.length).toBeGreaterThan(0);
    });

    it('container has accessibilityLabel with "File upload:" prefix', () => {
      const node = makeNode({ label: 'Upload Document' });
      const ctx = makeContext();
      let tree: ReactTestRenderer;
      act(() => {
        tree = create(React.createElement(FileUploadComponent, { node, context: ctx }));
      });
      const container = tree!.root.findAll(
        (el: any) => el.props.accessibilityLabel === 'File upload: Upload Document',
      );
      expect(container.length).toBeGreaterThan(0);
    });
  });
});
