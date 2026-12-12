import { parseReply, scrubIds } from './reply-text';

describe('parseReply', () => {
  it('reads topics, nested bullets and fact references', () => {
    const blocks = parseReply(
      'The site is on a busy road.\n\n**Access**\n- Main road 124 m away [1][2]\n  - Ring road **2.1 km** [3]\n\n## Nearby\n- Hyde Park mall',
    );
    expect(blocks.map((b) => b.kind)).toEqual(['p', 'h', 'ul', 'h', 'ul']);
    const list = blocks[2] as Extract<(typeof blocks)[number], { kind: 'ul' }>;
    expect(list.items[0].parts).toEqual([
      { text: 'Main road 124 m away ' },
      { ref: 1 },
      { ref: 2 },
    ]);
    expect(list.items[0].children[0].parts).toEqual([
      { text: 'Ring road ' },
      { text: '2.1 km', bold: true },
      { text: ' ' },
      { ref: 3 },
    ]);
    expect(blocks[3]).toEqual({ kind: 'h', parts: [{ text: 'Nearby' }] });
  });
});

describe('scrubIds', () => {
  it('takes internal ids out of the text', () => {
    expect(scrubIds('Young families live here (P126, P128). See F3 too.')).toBe(
      'Young families live here. See too.',
    );
  });
});
