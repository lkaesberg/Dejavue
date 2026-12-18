import { describe, expect, it } from 'vitest';
import { type SeoThread, threadMetaDescription, threadStructuredData } from './threadSeo';

const OP = '111111111111111111';
const HELPER = '222222222222222222';
const OTHER = '333333333333333333';

const base: SeoThread = {
  kind: 'forum',
  title: 'How do I rotate my API key?',
  questionBody: 'Anyone know how to rotate the key without downtime? cc <@222222222222222222>',
  opUserId: OP,
  acceptedAnswerText: 'Create a second key, deploy it, then revoke the old one.',
  acceptedAnswerMessageId: 'm2',
  acceptedAnswerAuthorId: HELPER,
  createdAt: '2026-11-01T10:00:00Z',
  solvedAt: '2026-11-01T12:00:00Z',
  transcript: [
    {
      id: 'm1',
      authorId: OP,
      content: 'Anyone know how to rotate the key?',
      createdAt: '2026-11-01T10:00:00Z',
    },
    {
      id: 'm2',
      authorId: HELPER,
      content: 'Create a second key, deploy it, then revoke the old one.',
      createdAt: '2026-11-01T11:00:00Z',
      reactions: 3,
    },
    { id: 'm3', authorId: OP, content: 'thanks!', createdAt: '2026-11-01T11:30:00Z' },
    {
      id: 'm4',
      authorId: OTHER,
      content: 'Also check the docs page on key scopes.',
      createdAt: '2026-11-01T11:40:00Z',
    },
  ],
};

const aliases = new Map([
  [OP, 'Original poster'],
  [HELPER, 'Helper 1'],
  [OTHER, 'Helper 2'],
]);
const aliasOf = (id: string) => aliases.get(id) ?? 'Member';
const clean = (s: string) => s.replace(/<@!?(\d+)>/g, (_, id: string) => `@${aliasOf(id)}`);

const build = (thread: SeoThread) =>
  threadStructuredData({
    thread,
    pageUrl: 'https://acme.dejavue.app/c/help/rotate-1',
    homeUrl: 'https://acme.dejavue.app/',
    homeName: 'Acme Help Center',
    channel: { name: 'help', url: 'https://acme.dejavue.app/c/help' },
    aliasOf,
    clean,
  });

// biome-ignore lint/suspicious/noExplicitAny: walking untyped JSON-LD in assertions
const graph = (ld: Record<string, unknown>) => ld['@graph'] as any[];

describe('threadStructuredData', () => {
  it('marks up a forum post as a QAPage with the accepted and suggested answers', () => {
    const [qa, crumbs] = graph(build(base));
    expect(qa['@type']).toBe('QAPage');
    const q = qa.mainEntity;
    expect(q.name).toBe(base.title);
    expect(q.author).toEqual({ '@type': 'Person', name: 'Original poster' });
    expect(q.acceptedAnswer.author.name).toBe('Helper 1');
    expect(q.acceptedAnswer.upvoteCount).toBe(3);
    expect(q.acceptedAnswer.url).toBe('https://acme.dejavue.app/c/help/rotate-1#answer');
    // The asker's "thanks!" is not an answer; the other helper's reply is.
    expect(q.suggestedAnswer).toHaveLength(1);
    expect(q.suggestedAnswer[0].url).toBe('https://acme.dejavue.app/c/help/rotate-1#m-m4');
    expect(q.answerCount).toBe(2);
    expect(crumbs.itemListElement.map((c: { name: string }) => c.name)).toEqual([
      'Acme Help Center',
      'help',
      base.title,
    ]);
  });

  it('never prints Discord ids or names, only aliases', () => {
    const json = JSON.stringify(build(base));
    for (const id of [OP, HELPER, OTHER]) expect(json).not.toContain(id);
    expect(json).toContain('@Helper 1');
  });

  it('does not invent an accepted answer when none was recorded', () => {
    const q = graph(build({ ...base, acceptedAnswerText: null, acceptedAnswerMessageId: null }))[0]
      .mainEntity;
    expect(q.acceptedAnswer).toBeUndefined();
    // The helper's reply is now a suggested answer instead.
    expect(q.suggestedAnswer.map((a: { author: { name: string } }) => a.author.name)).toEqual([
      'Helper 1',
      'Helper 2',
    ]);
  });

  it('marks a question without replies as unanswered rather than answering it with itself', () => {
    const q = graph(
      build({
        ...base,
        acceptedAnswerText: null,
        acceptedAnswerMessageId: null,
        transcript: [base.transcript![0]!],
      }),
    )[0].mainEntity;
    expect(q.answerCount).toBe(0);
    expect(q.acceptedAnswer).toBeUndefined();
    expect(q.suggestedAnswer).toBeUndefined();
  });

  it('marks up a tracked-channel conversation as a discussion, not a Q&A', () => {
    const post = graph(build({ ...base, kind: 'channel' }))[0];
    expect(post['@type']).toBe('DiscussionForumPosting');
    expect(post.comment).toHaveLength(3);
  });
});

describe('threadMetaDescription', () => {
  it('adds the answer when the question is short', () => {
    expect(threadMetaDescription('How do I rotate my API key?', 'Create a second key.')).toBe(
      'How do I rotate my API key? Answer: Create a second key.',
    );
  });

  it('keeps a long question on its own and cuts at a word boundary', () => {
    const q = 'word '.repeat(60);
    const d = threadMetaDescription(q, 'answer');
    expect(d.length).toBeLessThanOrEqual(160);
    expect(d.endsWith('…')).toBe(true);
    expect(d).not.toContain('Answer:');
  });
});
