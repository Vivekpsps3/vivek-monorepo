import { frameBindingClientId, frameBindingPayload, frameBindingPlain, frameSourceBinding } from './frame-binding';

describe('frame bindings', () => {
  const note = { id: 4, frame_id: 'living-frame', source_kind: 'note' as const, source_id: '12:34' };

  it('keeps a photo or note reference and rejects cached content', () => {
    expect(frameBindingClientId('living-frame')).toBe('framebind_living-frame');
    expect(frameBindingClientId('Living')).toBeNull();
    expect(frameBindingPlain(note)).toEqual({ ...note, source_day: '' });
    expect(frameSourceBinding(note, 2)?.frameId).toBe('living-frame');
    expect(frameBindingPlain({ ...note, title: 'Harbor morning', excerpt: 'secret' })).toBeNull();
    expect(frameBindingPlain({ ...note, thumbnail: 'blob' })).toBeNull();
    expect(frameBindingPlain({ ...note, source_day: '2024-03-10' })).toBeNull();
    expect(frameBindingPlain({
      id: 5, frame_id: 'bedroom-frame', source_kind: 'photo', source_id: 'asset-a', source_day: '2024-02-31',
    })).toBeNull();
    expect(frameBindingPayload({
      frameId: 'bedroom-frame', sourceKind: 'photo', sourceId: 'asset-a', sourceDay: '2024-03-10',
    })).toEqual({
      frame_id: 'bedroom-frame', source_kind: 'photo', source_id: 'asset-a', source_day: '2024-03-10',
    });
    expect(frameBindingPayload({ frameId: 'living-frame', sourceKind: 'note', sourceId: '12:34', sourceDay: '2024-03-10' })).toBeNull();
  });
});
